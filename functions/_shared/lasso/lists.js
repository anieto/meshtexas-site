// Lasso's board list, release list and firmware relay, shared by the Pages
// Function (functions/api/lasso/[[path]].js) and the hourly refresh Worker
// (workers/lasso-refresh). Adapted from zfouts/flasher.lhtx.org src/worker.js
// (MIT): the lists are stored in KV by the hourly refresh, so visitors never
// wait on, or get rate-limited by, GitHub, and a failed refresh keeps the
// previous copy. If the store is empty a request fetches on demand.

import { routeApi, summarizeReleases, upstreamAssetUrl, bootloaderAssetUrl, FIRMWARE_REPO } from "./upstream/releases.js";
import { FLASHER_CONFIG_URL, reduceFlasherConfig } from "./upstream/boards.js";
import PINNED_BOOTLOADER_FILES from "./upstream/pinned-bootloaders.js";
import {
  enabledSources, sourceById, sourceListKey, sourceReleasesApi, summarizeSourceReleases,
  sourceAssetUrl, isValidSourceTag, isValidSourceAsset,
} from "./upstream/sources.js";

const FIRMWARE_TTL = 86400 * 7; // a tagged asset never changes
// Other projects sometimes rebuild a tag in place. Their cache key includes
// the SHA-256 the page expects, and the copy is kept for an hour, not a week.
const SOURCE_FIRMWARE_TTL = 3600;
const LIST_EDGE_TTL = 60;
const REFRESH_AFTER = 3 * 3600 * 1000; // older than this: refresh in the background
const MAX_ASSET_BYTES = 16 * 1024 * 1024;
const USER_AGENT = "meshtexas.org Lasso (firmware wizard)";
// 12, not upstream's 30: four versions of each firmware type is plenty, and
// GitHub's answer is several MB of JSON, which a Pages Function cannot parse
// inside its CPU limit. Parsing only ever happens in a refresh.
const RELEASES_API = `https://api.github.com/repos/${FIRMWARE_REPO}/releases?per_page=12`;

const COMMON_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

class UpstreamError extends Error {
  constructor(message, upstream) {
    super(message);
    this.upstream = upstream;
  }
}

export const LISTS = {
  boards: { upstream: FLASHER_CONFIG_URL, load: loadBoards },
  releases: { upstream: RELEASES_API, load: loadReleases },
  // One release list per other firmware project (upstream/sources.js),
  // stored as "releases:<id>" and refreshed with the rest.
  ...Object.fromEntries(enabledSources().map((s) => [
    sourceListKey(s),
    { upstream: sourceReleasesApi(s), load: (token) => loadSourceReleases(s, token) },
  ])),
};

function problem(status, message, extra = {}) {
  return new Response(JSON.stringify({ error: message, ...extra }), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...COMMON_HEADERS },
  });
}

// GitHub counts anonymous requests per IP address, and Cloudflare's are shared.
// The hourly job passes a read-only token so it gets its own limit.
function githubHeaders(token) {
  return {
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": USER_AGENT,
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

/** Fetches a list from its upstream and stores it. Throws UpstreamError. */
export async function refresh(kind, store, githubToken) {
  const body = await LISTS[kind].load(githubToken);
  const text = JSON.stringify(body);
  if (store) await store.put(kind, text, { metadata: { fetchedAt: body.fetchedAt } });
  return { text, fetchedAt: body.fetchedAt };
}

/** Cron entry point: refresh both lists; one failing does not stop the other. */
export async function refreshAll(store, githubToken) {
  const kinds = Object.keys(LISTS);
  const outcomes = await Promise.allSettled(kinds.map((kind) => refresh(kind, store, githubToken)));
  outcomes.forEach((o, i) => {
    if (o.status === "rejected") console.error(`refresh ${kinds[i]} failed: ${o.reason?.message}`);
  });
  return outcomes;
}

// The stored copy is passed through as text, never parsed: a visitor's
// request does no JSON work at all.
async function serveList(kind, store, waitUntil) {
  let stored = null;
  if (store) {
    const { value, metadata } = await store.getWithMetadata(kind, "text");
    if (value) stored = { text: value, fetchedAt: metadata?.fetchedAt ?? "" };
  }
  if (!stored) {
    try {
      stored = await refresh(kind, store);
    } catch (err) {
      return problem(502, err.message, { upstream: err.upstream ?? LISTS[kind].upstream });
    }
  } else if (!stored.fetchedAt || Date.now() - Date.parse(stored.fetchedAt) > REFRESH_AFTER) {
    waitUntil(refresh(kind, store).catch((err) => console.error(`refresh ${kind} failed: ${err.message}`)));
  }
  return new Response(stored.text, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${LIST_EDGE_TTL}`,
      "x-upstream-url": LISTS[kind].upstream,
      "x-fetched-at": stored.fetchedAt,
      ...COMMON_HEADERS,
    },
  });
}

async function loadBoards() {
  const upstream = await fetch(FLASHER_CONFIG_URL, { headers: { "user-agent": USER_AGENT } });
  if (!upstream.ok) {
    throw new UpstreamError(`flasher.meshcore.io answered HTTP ${upstream.status} for its board list.`, FLASHER_CONFIG_URL);
  }
  const fetchedAt = new Date().toISOString();
  return {
    ...reduceFlasherConfig(await upstream.json(), {
      url: FLASHER_CONFIG_URL,
      fetchedAt,
      lastModified: upstream.headers.get("last-modified") ?? "",
      etag: upstream.headers.get("etag") ?? "",
    }, { pinnedFiles: PINNED_BOOTLOADER_FILES }),
    fetchedAt,
  };
}

async function fetchGithubReleases(url, label, token) {
  const upstream = await fetch(url, { headers: githubHeaders(token) });
  if (!upstream.ok) {
    let why = "";
    if (upstream.headers.get("x-ratelimit-remaining") === "0") why = " GitHub's rate limit is used up.";
    throw new UpstreamError(`GitHub answered HTTP ${upstream.status} for the ${label} releases list.${why}`, url);
  }
  return upstream.json();
}

async function loadSourceReleases(source, token) {
  const url = sourceReleasesApi(source);
  return {
    source: url,
    project: { id: source.id, name: source.name, repo: source.repo },
    fetchedAt: new Date().toISOString(),
    releases: summarizeSourceReleases(source, await fetchGithubReleases(url, source.name, token)),
  };
}

async function loadReleases(token) {
  const upstream = await fetch(RELEASES_API, { headers: githubHeaders(token) });
  if (!upstream.ok) {
    let why = "";
    if (upstream.headers.get("x-ratelimit-remaining") === "0") {
      const reset = Number(upstream.headers.get("x-ratelimit-reset")) * 1000;
      why = reset
        ? ` GitHub's rate limit is used up until ${new Date(reset).toISOString().slice(11, 16)} UTC.`
        : " GitHub's rate limit is used up.";
    }
    throw new UpstreamError(`GitHub answered HTTP ${upstream.status} for the releases list.${why}`, RELEASES_API);
  }
  return {
    source: RELEASES_API,
    fetchedAt: new Date().toISOString(),
    releases: summarizeReleases(await upstream.json()),
  };
}

async function withEdgeCache(request, waitUntil, produce) {
  const cache = caches.default;
  const key = new Request(new URL(request.url).toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await produce();
  if (response.ok) waitUntil(cache.put(key, response.clone()));
  return response;
}

async function fetchFirmware({ kind, tag, asset, project }) {
  const source = kind === "bootloader" ? bootloaderAssetUrl(tag, asset)
    : kind === "source-firmware" ? sourceAssetUrl(project, tag, asset)
    : upstreamAssetUrl(tag, asset);
  const ttl = kind === "source-firmware" ? `public, max-age=${SOURCE_FIRMWARE_TTL}` : `public, max-age=${FIRMWARE_TTL}, immutable`;
  const upstream = await fetch(source, { redirect: "follow", headers: { "user-agent": USER_AGENT } });
  if (!upstream.ok) {
    return problem(upstream.status === 404 ? 404 : 502, `GitHub answered HTTP ${upstream.status} for ${asset}.`, { upstream: source });
  }
  const length = Number(upstream.headers.get("content-length") ?? 0);
  if (length > MAX_ASSET_BYTES) {
    return problem(502, `${asset} is ${length} bytes, larger than any MeshCore image.`, { upstream: source });
  }
  const headers = {
    "content-type": "application/octet-stream",
    "cache-control": ttl,
    "x-upstream-url": source,
    "x-upstream-final-url": upstream.url,
    ...COMMON_HEADERS,
  };
  if (length) headers["content-length"] = String(length);
  return new Response(upstream.body, { headers });
}

/**
 * Answers /api/lasso/{boards,releases,firmware/<tag>/<asset>,bootloader/<tag>/<asset>}. The upstream
 * router expects /api/..., so the /lasso segment is dropped before routing.
 */
export async function handleLassoApi(request, store, waitUntil) {
  if (request.method !== "GET" && request.method !== "HEAD") return problem(405, "Only GET is supported here.");
  const path = new URL(request.url).pathname.replace(/^\/api\/lasso\//, "/api/");
  const route = routeSourceApi(path) ?? routeApi(path);
  if (route === null) return problem(404, "Not a Lasso route.");
  if (route.kind in LISTS) return serveList(route.kind, store, waitUntil);
  if (route.kind === "firmware" || route.kind === "bootloader" || route.kind === "source-firmware") {
    return withEdgeCache(request, waitUntil, () => fetchFirmware(route));
  }
  return problem(404, "Not a firmware route. Only MeshCore release assets, listed firmware projects and OTAFIX bootloaders are served.");
}

/**
 * Routes for other firmware projects, checked before the MeshCore routes:
 *   /api/releases/<id>                         that project's release list
 *   /api/source-firmware/<id>/<tag>/<asset>    one of its release assets
 * Anything naming an unknown project, a tag it doesn't use or a file it
 * doesn't publish is refused. Returns null for every other path.
 */
export function routeSourceApi(path) {
  const list = /^\/api\/releases\/([^/]+)$/.exec(path);
  if (list) {
    const project = sourceById(decodeURIComponent(list[1]));
    return project ? { kind: sourceListKey(project) } : { kind: "invalid" };
  }
  const fw = /^\/api\/source-firmware\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(path);
  if (fw) {
    const project = sourceById(decodeURIComponent(fw[1]));
    const tag = decodeURIComponent(fw[2]);
    const asset = decodeURIComponent(fw[3]);
    if (project && isValidSourceTag(project, tag) && isValidSourceAsset(project, asset)) {
      return { kind: "source-firmware", project, tag, asset };
    }
    return { kind: "invalid" };
  }
  return null;
}
