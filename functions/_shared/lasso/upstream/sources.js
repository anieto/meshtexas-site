/**
 * Firmware Lasso can install besides stock MeshCore.
 *
 * Stock MeshCore keeps its own path (flasher.meshcore.io's board list plus
 * meshcore-dev/MeshCore releases). Each entry here is another project that
 * publishes MeshCore-compatible builds as GitHub releases. It says which repo,
 * which release tags and which asset per board and role Lasso will fetch, and
 * nothing else: the site's relay refuses any repo, tag or file name that is
 * not described here, so this list is also its allowlist.
 *
 * Pure and dependency-free: the page imports it, and the site copies it next
 * to its relay (functions/_shared/lasso/upstream/sources.js).
 *
 * Board keys are Lasso board ids (public/boards.json). Role keys are the ones
 * in src/boards.js ROLES. File kinds follow the board list:
 *   nrf52  flash         the DFU .zip
 *   esp32  flash-wipe    full image at 0x0 (fresh install)
 *          flash-update  app-only image at 0x10000 (update)
 */

export const OFFICIAL_SOURCE = 'meshcore';

/** Asset names Lasso will ever fetch, from any source. */
const ASSET_RE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,150}\.(bin|zip)$/;

/** Builds the per-role file patterns for one board, so entries stay short. */
const nrfCompanion = (prefix, project) => ({
  companionBle: { flash: `^${prefix}_companion_radio_ble_${project}_.*\\.zip$` },
  companionUsb: { flash: `^${prefix}_companion_radio_usb_${project}_.*\\.zip$` },
});

export const SOURCES = [
  {
    id: 'mishmesh',
    name: 'mishmesh',
    author: 'burakcan',
    repo: 'burakcan/MeshCore-mishmesh',
    license: 'MIT',
    summary: 'Puts messaging, contacts and settings on the radio itself, so the phone is optional. Built on MeshCore.',
    // "mishmesh-v1.7.0"
    tag: /^mishmesh-v(\d+\.\d+\.\d+)$/,
    prereleases: false,
    // "…_mm-v1.7.0_mc-v1.18.0-1809e67.zip" → the MeshCore it is built on
    baseVersion: /_mc-(v\d+\.\d+\.\d+)/,
    boards: {
      'gat-iot-gat562-30s': nrfCompanion('GAT562_30S_Mesh_Kit', 'mishmesh'),
      'seeed-studio-wio-tracker-l1-pro': nrfCompanion('WioTrackerL1', 'mishmesh'),
      'seeed-studio-wio-tracker-l1-eink': nrfCompanion('WioTrackerL1Eink', 'mishmesh'),
    },
  },
];

export function sourceById(id) {
  return SOURCES.find((s) => s.id === id) ?? null;
}

/** The sources with a build for this board and role, in list order. */
export function sourcesFor(boardId, roleKey) {
  return SOURCES.filter((s) => s.boards[boardId]?.[roleKey]);
}

/** The file patterns a source uses for a board and role, or null. */
export function sourceFiles(source, boardId, roleKey) {
  return source?.boards?.[boardId]?.[roleKey] ?? null;
}

export function isValidSourceTag(source, tag) {
  return !!source && source.tag.test(String(tag));
}

/**
 * True when the name is one this source could publish for some board and
 * role: the relay serves only names that a pattern in the source matches.
 */
export function isValidSourceAsset(source, name) {
  const n = String(name);
  if (!source || !ASSET_RE.test(n) || n.includes('..')) return false;
  for (const roles of Object.values(source.boards)) {
    for (const files of Object.values(roles)) {
      if (Object.values(files).some((p) => new RegExp(p).test(n))) return true;
    }
  }
  return false;
}

/** The github.com URL the bytes come from. Throws for anything not allowed. */
export function sourceAssetUrl(source, tag, asset) {
  if (!isValidSourceTag(source, tag) || !isValidSourceAsset(source, asset)) {
    throw new Error(`not a ${source?.name ?? 'known'} release asset`);
  }
  return `https://github.com/${source.repo}/releases/download/${tag}/${asset}`;
}

export function sourceReleasesApi(source, perPage = 12) {
  return `https://api.github.com/repos/${source.repo}/releases?per_page=${perPage}`;
}

/** The list key the relay stores a source's releases under. */
export const sourceListKey = (source) => `releases:${source.id}`;

function digestHex(digest) {
  const m = /^sha256:([0-9a-f]{64})$/i.exec(String(digest ?? ''));
  return m ? m[1].toLowerCase() : null;
}

/**
 * Reduces GitHub's releases payload for one source to what the page needs,
 * in the same shape as the MeshCore list, plus the source id and the MeshCore
 * version the build is based on. Drafts, tags the source does not describe,
 * and prereleases (unless the source allows them) are dropped. Newest first.
 */
export function summarizeSourceReleases(source, apiReleases) {
  const out = [];
  for (const r of Array.isArray(apiReleases) ? apiReleases : []) {
    const m = source.tag.exec(String(r?.tag_name ?? ''));
    if (!m || r.draft || (r.prerelease && !source.prereleases)) continue;
    const assets = (r.assets ?? [])
      .filter((a) => isValidSourceAsset(source, a?.name))
      .map((a) => ({
        name: a.name,
        size: a.size ?? null,
        sha256: digestHex(a.digest),
        upstream: sourceAssetUrl(source, r.tag_name, a.name),
      }));
    if (!assets.length) continue;
    const base = source.baseVersion
      ? assets.map((a) => source.baseVersion.exec(a.name)?.[1]).find(Boolean) ?? null
      : null;
    out.push({
      source: source.id,
      tag: r.tag_name,
      version: `v${m[1]}`,
      baseVersion: base,
      prerelease: !!r.prerelease,
      publishedAt: r.published_at ?? null,
      url: r.html_url ?? `https://github.com/${source.repo}/releases/tag/${r.tag_name}`,
      notes: String(r.body ?? '').trim().slice(0, 4000),
      assets,
    });
  }
  return out.sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}
