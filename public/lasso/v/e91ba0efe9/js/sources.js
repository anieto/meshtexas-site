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
 * Pure: the page imports it, and the site copies it (and version.js, its only
 * import) next to its relay (functions/_shared/lasso/upstream/sources.js).
 *
 * Board keys are Lasso board ids (public/boards.json). Role keys are the ones
 * in src/boards.js ROLES. File kinds follow the board list:
 *   nrf52  flash         the DFU .zip
 *   esp32  flash-wipe    full image at 0x0 (fresh install)
 *          flash-update  app-only image at 0x10000 (update)
 */

import { powerSavingBase } from './version.js';

export const OFFICIAL_SOURCE = 'meshcore';

/** Asset names Lasso will ever fetch, from any source. */
const ASSET_RE = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,150}\.(bin|zip)$/;

/** Builds the per-role file patterns for one board, so entries stay short. */
const nrfCompanion = (prefix, project) => ({
  companionBle: { flash: `^${prefix}_companion_radio_ble_${project}_.*\\.zip$` },
  companionUsb: { flash: `^${prefix}_companion_radio_usb_${project}_.*\\.zip$` },
});

/** agessaman's names: "<env>_<role>_observer_mqtt-v1.19.0.3-70078b0[-merged].bin". */
const OBSERVER_ROLE = { repeater: 'repeater', roomServer: 'room_server' };
const observerBoard = (prefix, roles = ['repeater', 'roomServer']) => Object.fromEntries(roles.map((role) => [role, {
  'flash-wipe': `^${prefix}_${OBSERVER_ROLE[role]}_observer_mqtt-v[\\d.]+-[0-9a-f]+-merged\\.bin$`,
  'flash-update': `^${prefix}_${OBSERVER_ROLE[role]}_observer_mqtt-v[\\d.]+-[0-9a-f]+\\.bin$`,
}]));

/**
 * Mesh America's builds of PowerSaving: "<env>_<role>-PowerSaving19.1227" then
 * ".zip" (nRF52), "-freshInstall-merged.bin" or "-upgrade.bin" (ESP32).
 */
const POWERSAVING_ROLE = {
  companionBle: 'companion_radio_ble', companionUsb: 'companion_radio_usb', repeater: 'repeater', roomServer: 'room_server',
};
const powerSavingBoard = (prefix, type, roles = Object.keys(POWERSAVING_ROLE)) => Object.fromEntries(roles.map((role) => {
  const name = `^${prefix}_${POWERSAVING_ROLE[role]}-PowerSaving\\d+\\.\\d+`;
  return [role, type === 'nrf52'
    ? { flash: `${name}\\.zip$` }
    : { 'flash-wipe': `${name}-freshInstall-merged\\.bin$`, 'flash-update': `${name}-upgrade\\.bin$` }];
}));

/** Cairn's names: "MeshCore-<Board>-Cairn<N>-<date>-<variant>-(full|update).bin". */
const CAIRN_VARIANT = { companionBle: 'ble', companionUsb: 'usb', repeater: 'repeater' };
const cairnBoard = (board, roles) => Object.fromEntries(roles.map((role) => [role, {
  'flash-wipe': `^MeshCore-${board}-Cairn\\d+-\\d{4}-\\d\\d-\\d\\d-${CAIRN_VARIANT[role]}-full\\.bin$`,
  'flash-update': `^MeshCore-${board}-Cairn\\d+-\\d{4}-\\d\\d-\\d\\d-${CAIRN_VARIANT[role]}-update\\.bin$`,
}]));
const BLE_USB = ['companionBle', 'companionUsb'];
const BLE_USB_REPEATER = ['companionBle', 'companionUsb', 'repeater'];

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
  {
    id: 'observer',
    name: 'MQTT Observer',
    author: 'agessaman',
    repo: 'agessaman/MeshCore',
    license: 'MIT',
    summary: 'A repeater or room server that also reports what it hears to network maps over Wi-Fi. This is what MeshTexas observers run.',
    // One fixed tag, rebuilt in place; GitHub marks it a prerelease. Several
    // versions can sit in it at once, so the version comes from the file names.
    tag: /^observer-mqtt-latest$/,
    prereleases: true,
    assetVersion: /_observer_mqtt-(v\d+(?:\.\d+)+)-[0-9a-f]+/,
    baseFromVersion: true, // v1.19.0.3 is built on MeshCore v1.19.0
    // After flashing, the settings step also asks for Wi-Fi and the broker.
    setup: 'observer',
    boards: {
      'elecrow-thinknode-m7': observerBoard('ThinkNode_M7'),
      'heltec-heltec-wireless-paper': observerBoard('Heltec_Wireless_Paper'),
      'heltec-v2': observerBoard('Heltec_v2'),
      'heltec-v3': observerBoard('Heltec_v3'),
      'heltec-v4': observerBoard('heltec_v4'),
      'heltec-vision-master-e213': observerBoard('Heltec_E213'),
      'heltec-vision-master-e290': observerBoard('Heltec_E290'),
      'heltec-wireless-tracker': observerBoard('Heltec_Wireless_Tracker'),
      'heltec-wireless-tracker-v2': observerBoard('heltec_tracker_v2'),
      'heltec-wsl3': observerBoard('Heltec_WSL3'),
      'lilygo-t-beam-sx1262': observerBoard('Tbeam_SX1262'),
      'lilygo-t-beam-1w': observerBoard('LilyGo_TBeam_1W'),
      'lilygo-t-beam-supreme-sx1262': observerBoard('T_Beam_S3_Supreme_SX1262'),
      'lilygo-t3-s3-sx126x': observerBoard('LilyGo_T3S3_sx1262'),
      'lilygo-t3-s3-sx127x': observerBoard('LilyGo_T3S3_sx1276'),
      'rak-wisblock-3112': observerBoard('RAK_3112', ['repeater']),
      'seeed-studio-xiao-s3-wio': observerBoard('Xiao_S3_WIO'),
      'uniteng-station-g2': observerBoard('Station_G2'),
      'uniteng-bq-voyage-station-g3': observerBoard('Station_G3_ESP32'),
    },
  },
  {
    id: 'powersaving',
    name: 'PowerSaving',
    author: 'IoTThinks, built by Mesh America',
    repo: 'Mesh-America/powersaving-builds',
    license: 'MIT',
    summary: 'MeshCore changed to use less power, for solar repeaters and battery companions.',
    // "PowerSaving19-20261227-789cd95"; the files say "PowerSaving19.1227".
    tag: /^PowerSaving(\d+)-\d{8}-[0-9a-f]{7,40}$/,
    prereleases: false,
    assetVersion: /-PowerSaving(\d+\.\d+)(?=[.-])/,
    baseFor: (version) => powerSavingBase(`PowerSaving${version}`),
    // About 250 files a release: three releases is already over 1 MB of JSON.
    perPage: 3,
    boards: {
      'heltec-mesh-node-t096': powerSavingBoard('Heltec_t096', 'nrf52'),
      'heltec-v3': powerSavingBoard('Heltec_v3', 'esp32'),
      'rak-wisblock-wismesh-rak-4631': powerSavingBoard('RAK_4631', 'nrf52', ['companionBle', 'repeater', 'roomServer']),
    },
  },
  {
    id: 'cairn',
    // Off until cvhviz agrees: an entry that isn't enabled is never offered,
    // listed or relayed. Only the ESP32 boards; nRF52 ones ship .uf2 only.
    enabled: false,
    name: 'Cairn',
    author: 'cvhviz',
    repo: 'cvhviz/CAIRN',
    license: 'see the project',
    summary: 'A redesigned on-device interface, with touch screens where the board has one. Works with the official MeshCore apps.',
    tag: /^cairn-v(\d+)$/,
    prereleases: false,
    boards: {
      'heltec-v2': cairnBoard('HeltecV2', BLE_USB_REPEATER),
      'heltec-v3': cairnBoard('HeltecV3', BLE_USB_REPEATER),
      'heltec-v4': cairnBoard('HeltecV4', BLE_USB_REPEATER),
      'heltec-wireless-tracker': cairnBoard('HeltecTracker', BLE_USB_REPEATER),
      'heltec-wireless-tracker-v2': cairnBoard('HeltecTrackerV2', BLE_USB_REPEATER),
      'lilygo-t3-s3-sx126x': cairnBoard('T3S3SX1262', BLE_USB),
      'lilygo-t3-s3-sx127x': cairnBoard('T3S3SX1276', BLE_USB),
      'lilygo-t-beam-1w': cairnBoard('TBeam1W', BLE_USB),
      'lilygo-t-beam-sx1262': cairnBoard('TBeamSX1262', ['companionBle']),
      'lilygo-t-beam-supreme-sx1262': cairnBoard('TBeamSupreme', ['companionBle']),
      'lilygo-lora32-v2.1-1.6': cairnBoard('TLoraV2116', BLE_USB),
      'uniteng-station-g2': cairnBoard('StationG2', BLE_USB),
      'seeed-studio-xiao-s3-wio': cairnBoard('XiaoS3Wio', BLE_USB),
      'seeed-studio-xiao-c3': cairnBoard('XiaoC3', BLE_USB),
      'elecrow-thinknode-m2': cairnBoard('ThinkNodeM2', BLE_USB),
      'elecrow-thinknode-m5': cairnBoard('ThinkNodeM5', ['companionBle']),
    },
  },
];

/** Every entry, enabled or not: for tests and for preparing new ones. */
export const ALL_SOURCES = SOURCES;

/** The entries Lasso offers, lists and relays. */
export const enabledSources = () => SOURCES.filter((s) => s.enabled !== false);

/** An enabled source by id, or null: a disabled one is as good as absent. */
export function sourceById(id) {
  return enabledSources().find((s) => s.id === id) ?? null;
}

/** The enabled sources with a build for this board and role, in list order. */
export function sourcesFor(boardId, roleKey) {
  return enabledSources().filter((s) => s.boards[boardId]?.[roleKey]);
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

export function sourceReleasesApi(source, perPage = source.perPage ?? 12) {
  return `https://api.github.com/repos/${source.repo}/releases?per_page=${perPage}`;
}

/** The list key the relay stores a source's releases under. */
export const sourceListKey = (source) => `releases:${source.id}`;

function digestHex(digest) {
  const m = /^sha256:([0-9a-f]{64})$/i.exec(String(digest ?? ''));
  return m ? m[1].toLowerCase() : null;
}

/** Compares "v1.19.0.3"-style versions, newest first. */
function compareVersionsDesc(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (d) return d;
  }
  return 0;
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
        updatedAt: a.updated_at ?? null,
        upstream: sourceAssetUrl(source, r.tag_name, a.name),
      }));
    if (!assets.length) continue;
    const common = {
      source: source.id,
      tag: r.tag_name,
      prerelease: !!r.prerelease,
      publishedAt: r.published_at ?? null,
      url: r.html_url ?? `https://github.com/${source.repo}/releases/tag/${r.tag_name}`,
      notes: String(r.body ?? '').trim().slice(0, 4000),
    };
    if (source.assetVersion) {
      // One entry per version found in the file names, newest first.
      const byVersion = new Map();
      for (const a of assets) {
        const v = source.assetVersion.exec(a.name)?.[1];
        if (!v) continue;
        if (!byVersion.has(v)) byVersion.set(v, []);
        byVersion.get(v).push(a);
      }
      for (const v of [...byVersion.keys()].sort(compareVersionsDesc)) {
        // A tag rebuilt in place keeps its old release date; the files say
        // when this version was really published.
        const dates = byVersion.get(v).map((a) => a.updatedAt).filter(Boolean).sort();
        out.push({
          ...common,
          publishedAt: dates.at(-1) ?? common.publishedAt,
          id: `${r.tag_name}@${v}`,
          version: v,
          baseVersion: source.baseFor?.(v) ?? (source.baseFromVersion ? v.split('.').slice(0, 3).join('.') : null),
          assets: byVersion.get(v),
        });
      }
      continue;
    }
    const base = source.baseVersion
      ? assets.map((a) => source.baseVersion.exec(a.name)?.[1]).find(Boolean) ?? null
      : null;
    out.push({ ...common, id: r.tag_name, version: `v${m[1]}`, baseVersion: base, assets });
  }
  // Stable for entries of one tag (already newest first), else by date.
  return out
    .map((r, i) => ({ r, i }))
    .sort((a, b) => String(b.r.publishedAt).localeCompare(String(a.r.publishedAt)) || a.i - b.i)
    .map(({ r }) => r);
}
