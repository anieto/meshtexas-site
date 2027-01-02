/**
 * Wizard controller.
 *
 * Steps 1–3 flash: choose a board and role, review exactly which file will
 * be written and where it comes from, verify its hash, flash it.
 * Steps 4–5 configure: connect, then name the node, decide about GPS and press
 * the button. Everything else is fixed by PROFILE, so there is nothing else to
 * ask. Naming and configuring are one step because they are one decision.
 */

import { loadProfile } from './profile.js';
import { REGION_KEY } from './paths.js';
import { MeshPort } from './port.js';
import { BleTransport } from './ble.js';
import { CompanionClient } from './companion.js';
import { RepeaterClient, regionLines, adminPasswordProblem, ownerInfoLine, ownerInfoBytes, ownerInfoProblem, OWNER_INFO_MAX_BYTES } from './repeater.js';
import { loadScopeData, scopesForCounty, needsAllowFlood } from './scopes.js';
import { planCompanion, planRepeater, runPlan, validateNodeName, pathHashBytes } from './configure.js';
import { explainNoAnswer } from './diagnose.js';
import { versionFromReply } from './version.js';
import { detectBoard, describeDetection, boardsForName } from './detect-board.js';
import { commandsFor, fillFor, matchCommand, missingValue, searchCommands } from './commands.js';
import { QUICK, commandWarning, commandProblem, expectsNoReply, replyTimeout, redact, printable } from './console.js';
import { createDirectoryPicker } from './directory-ui.js';
import { createLocationPicker } from './location-ui.js';
import { locationCommands } from './location.js';
import { detect } from './capability.js';
import { factoryReset, resetConfirmed, resetLosses } from './reset.js';
import {
  STEP, SLUG, STEP_BY_SLUG, SLUG_BY_STEP, PATHS, impliedPath, reachable, nearestReachable, downloadIsCurrent,
} from './steps.js';
import { backupText, backupFilename, parseBackup, restoreProblem, sameIdentity, kindLabel, settingsSummary } from './backup.js';
import {
  loadBoards, loadReleases, loadSourceReleases, releasesForRole, pickAsset, downloadFirmware, formatBytes,
  loadBootloaders, bootloaderOptions,
} from './firmware.js';
import { OFFICIAL_SOURCE, sourceById, sourcesFor, sourceReleasesApi } from './sources.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

// One orange ring marks the button to press next. It moves as the step
// changes: Enter DFU mode → Install OTAFIX → Flash → Continue, and so on.
function markNext(sel) {
  $$('.is-next').forEach((el) => el.classList.remove('is-next'));
  const el = sel && $(sel);
  if (el && !el.hidden) el.classList.add('is-next');
}

/**
 * Where the ring sits when a step is first shown (or shown again with
 * back/forward). Later moves inside a step call markNext() directly.
 * Steps with two equal choices (the start screen, USB vs Bluetooth on the
 * "already runs MeshCore" path) get no ring: there's no single right answer.
 */
function defaultNext(step) {
  switch (step) {
    case STEP.radio: return '#btn-review';
    case STEP.firmware:
      return downloadIsCurrent(state) && state.download?.verdict?.ok ? '#btn-flash-go' : '#btn-download';
    case STEP.flash: {
      if (!$('#flash-done').hidden) return '#btn-flash-continue';
      const card = $('#otafix-card');
      return card && !card.hidden && card.open ? '#btn-otafix-dfu' : '#btn-flash';
    }
    case STEP.connect:
      if (state.path !== 'install' || !state.roleKey) return null;
      return state.roleKey === 'companionBle' ? '#btn-ble' : '#btn-serial';
    case STEP.configure:
      if (!$('#progress-retry').hidden) return '#progress-retry';
      return wipePending() ? '#btn-reset' : '#btn-apply';
    case STEP.backup:
      return $('#backup-only-after').hidden ? '#btn-backup-only' : '#btn-backup-finish';
    case STEP.restore:
      return restoreNext();
    default: return null;
  }
}

const state = {
  step: 1,
  busy: 0,          // > 0 while something writes to the radio
  wipedFromKey: '', // public key before a wipe, to check the wipe took
  // flashing
  catalogue: null,   // boards.json
  releases: [],      // from /api/releases
  releasesSource: '',
  releasesNote: '',
  sourceId: OFFICIAL_SOURCE, // which firmware project (public/js/sources.js)
  sourceReleases: {},        // id -> { releases, fetchedAt } or { error }
  sourceLoading: new Set(),
  board: null,
  roleKey: '',
  fresh: true,
  install: '',
  release: null,
  asset: null,
  download: null,    // { bytes, sha256, verdict, upstream }
  flashedPort: null, // SerialPort reused for the connect step on ESP32
  bootloaders: null, // bootloaders.json: OTAFIX packages pinned to GitHub assets
  otafix: null,      // bootloaderOptions() for the selected board, or null
  // configuring
  transport: null,  // MeshPort | BleTransport
  kind: null,       // 'companion' | 'repeater'
  client: null,
  device: {},
  selfInfo: {},
  role: '',
  configured: false,
  cap: null,
  path: '',         // 'install' | 'existing', from the start screen
  wipe: false,      // the clean-wipe path: erase the radio as part of setup
  wiped: false,     // the erase has happened (ESP32 fresh flash or factory reset)
  resetting: false, // a factory reset is running; its disconnect is expected
  rebooting: false, // the configure run sent its final reboot
  backedUp: false,  // the backup-only path saved its file
  restoreFile: null, // parseBackup() of the chosen file
  restored: false,  // the restore went through
  runningStep: '',  // label of the configure step in progress, for disconnect messages
};

// --- start over -------------------------------------------------------------

/**
 * "Start over" sits above the step bar on every step but the first. It's
 * off while something is writing to the radio: stopping a flash, bootloader
 * update, configure run or wipe partway can leave the radio half set up.
 */
function renderStartOver() {
  const row = $('#start-over');
  if (!row) return;
  row.hidden = state.step === STEP.start;
  const btn = $('#btn-start-over');
  btn.disabled = state.busy > 0;
  btn.title = state.busy > 0 ? 'Wait for this to finish first' : 'Clear everything and go back to the first question';
}

function whileBusy(fn) {
  return async (...args) => {
    state.busy++;
    renderStartOver();
    try { return await fn(...args); } finally { state.busy--; renderStartOver(); }
  };
}

// --- navigation -----------------------------------------------------------

/** Renders a step. Call goto() instead; this is what the URL triggers. */
function render(step) {
  state.step = step;
  $$('.step').forEach((el) => { el.hidden = Number(el.dataset.step) !== step; });
  // The rail shows only this path's steps (CSS numbers the visible ones),
  // and nothing on the start screen, where no path is chosen yet.
  const rail = $('.rail');
  if (rail) rail.hidden = step === STEP.start;
  const onPath = PATHS[state.path] ?? PATHS.install;
  const dfu = $('#connect-dfu-note');
  if (dfu) dfu.hidden = state.path === 'install';
  const restoreNote = $('#connect-restore-note');
  if (restoreNote) restoreNote.hidden = state.path !== 'restore';
  const installLi = $('.rail li[data-step="3"]');
  if (installLi) installLi.textContent = state.wipe ? 'Wipe and install' : 'Install';
  // The clean-wipe path explains why it asks for a board; the normal intro's
  // "skip straight to connecting" would quietly leave the wipe path.
  renderStartOver();
  const intro = $('#radio-intro');
  const wipeIntro = $('#radio-intro-wipe');
  if (intro) intro.hidden = state.wipe;
  if (wipeIntro) wipeIntro.hidden = !state.wipe;
  $$('.rail li').forEach((el) => {
    const n = Number(el.dataset.step);
    el.hidden = !onPath.includes(n);
    el.classList.toggle('is-current', n === step);
    el.classList.toggle('is-done', n < step);
    el.setAttribute('aria-current', n === step ? 'step' : 'false');
  });
  markNext(defaultNext(step));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Moves to a step by changing the URL, so every move lands in history and
 * back/forward walk the wizard. The hashchange handler does the rendering.
 */
function goto(step) {
  const slug = SLUG_BY_STEP[step];
  if (location.hash === `#/${slug}`) { render(step); return; }
  location.hash = `#/${slug}`;
}

/** Replaces the current entry instead of adding one, for corrections. */
function gotoReplacing(step) {
  const url = `${location.pathname}${location.search}#/${SLUG_BY_STEP[step]}`;
  history.replaceState(null, '', url);
  render(step);
}

function onRoute() {
  const slug = location.hash.replace(/^#\/?/, '');
  const asked = STEP_BY_SLUG[slug];
  if (asked === undefined) { gotoReplacing(STEP.start); return; }
  if (asked === STEP.start) { state.path = ''; hangUp(); const w = $('#connect-after-reset'); if (w) w.hidden = true; }
  else if (!state.path) state.path = impliedPath(asked);
  const allowed = nearestReachable(state, asked);
  if (allowed !== asked) { gotoReplacing(allowed); return; }
  render(allowed);
}

/**
 * Shows a failure in a box. Accepts a plain string, or an object with
 * `message`, `hints` (things to try) and `detail` (what was observed, for
 * anyone reporting the problem).
 */
function showProblem(box, problem) {
  box.replaceChildren();
  const { message, hints = [], detail = '' } = typeof problem === 'string' ? { message: problem } : problem;

  const p = document.createElement('p');
  p.append(document.createElement('strong'));
  p.firstChild.textContent = message;
  box.append(p);

  if (hints.length) {
    const ul = document.createElement('ul');
    for (const hint of hints) {
      const li = document.createElement('li');
      li.textContent = hint;
      ul.append(li);
    }
    box.append(ul);
  }
  if (detail) {
    const small = document.createElement('p');
    small.className = 'muted detail';
    small.textContent = detail;
    box.append(small);
  }
  box.hidden = false;
}

const fail = (problem) => showProblem($('#connect-error'), problem);

/** Fills a <dl> from [term, value] pairs; a value may be a Node. */
function renderKv(dl, rows) {
  dl.replaceChildren();
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    if (v instanceof Node) dd.append(v); else dd.textContent = v;
    dl.append(dt, dd);
  }
}

function link(href, text = href) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = text;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}

/** "2026-09-10 14:17 UTC" from an ISO timestamp. */
function stamp(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.toISOString().replace('T', ' ').slice(0, 16)} UTC`;
}

function mono(text) {
  const code = document.createElement('code');
  code.className = 'hash';
  code.textContent = text;
  return code;
}

// --- step 1: choose radio ---------------------------------------------------

/**
 * Filters the board list by substring, so "T1" narrows to the T114 rather
 * than making someone scroll 56 options. Keeps the current selection if it
 * still matches, and says how many are showing.
 */
function applyBoardFilter() {
  const q = $('#board-filter').value.trim().toLowerCase();
  const select = $('#board');
  let shown = 0;
  let total = 0;
  for (const opt of select.options) {
    if (!opt.value) continue;                    // the "choose a board" prompt
    total += 1;
    const hit = !q || opt.textContent.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q);
    opt.hidden = !hit;
    if (hit) shown += 1;
  }
  const count = $('#board-filter-count');
  if (!q) count.textContent = `${total} boards. Type to search, or pick from the list below.`;
  else if (shown === 0) count.textContent = `Nothing matches "${$('#board-filter').value.trim()}".`;
  else count.textContent = shown === 1 ? '1 board matches. Click it or press Enter.' : `${shown} boards match. Click one, or press Enter for the first.`;
  // Typing only narrows the choices; picking is a click, Enter, or the
  // dropdown, so the board never changes behind someone's back.
  renderBoardMatches(q);
}

const MAX_MATCHES = 8;

/** The clickable matches under the search box; the select stays the source of truth. */
function renderBoardMatches(q) {
  const list = $('#board-matches');
  if (!list) return;
  const select = $('#board');
  const hits = q ? [...select.options].filter((o) => o.value && !o.hidden) : [];
  list.replaceChildren(...hits.slice(0, MAX_MATCHES).map((opt) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.board = opt.value;
    const maker = opt.parentElement?.label;
    button.append(Object.assign(document.createElement('strong'), { textContent: opt.textContent }));
    if (maker && !opt.textContent.toLowerCase().startsWith(maker.toLowerCase())) {
      button.append(' ', Object.assign(document.createElement('span'), { className: 'muted', textContent: maker }));
    }
    if (opt.value === select.value) button.setAttribute('aria-current', 'true');
    li.append(button);
    return li;
  }));
  if (hits.length > MAX_MATCHES) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = `${hits.length - MAX_MATCHES} more in the list below.`;
    list.append(li);
  }
  list.hidden = hits.length === 0;
}

function pickBoard(id) {
  const select = $('#board');
  if (!id || select.value === id) { renderBoardMatches($('#board-filter').value.trim().toLowerCase()); return; }
  select.value = id;
  onRadioChoiceChanged();
  renderBoardMatches($('#board-filter').value.trim().toLowerCase());
}

function renderBoards() {
  const select = $('#board');
  select.replaceChildren();
  const byMaker = new Map();
  for (const b of state.catalogue.boards) {
    if (!byMaker.has(b.maker)) byMaker.set(b.maker, []);
    byMaker.get(b.maker).push(b);
  }
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Choose a board…';
  select.append(placeholder);
  for (const [maker, boards] of [...byMaker].sort((a, b) => a[0].localeCompare(b[0]))) {
    const group = document.createElement('optgroup');
    group.label = maker;
    for (const b of boards) {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = b.name;
      group.append(opt);
    }
    select.append(group);
  }
  $('#boards-provenance').replaceChildren(...boardsProvenance());
}

/** Where the board list came from, as inline nodes for the hint and the review screen. */
function boardsProvenance() {
  const { source, live, liveError } = state.catalogue;
  if (live) {
    const when = source.lastModified ? `, last changed ${new Date(source.lastModified).toISOString().slice(0, 10)}` : '';
    return ['fetched from ', link(source.url), ` ${stamp(source.fetchedAt)} (refreshed hourly)${when}`];
  }
  return [
    `live fetch failed (${liveError}); using the fallback snapshot `,
    link(`https://github.com/${source.repo}/blob/${source.commit}/config.json`, `${source.commit.slice(0, 7)} from ${source.syncedAt}`),
  ];
}

function selectedRole() {
  return document.querySelector('input[name="role"]:checked')?.value ?? '';
}

function onRadioChoiceChanged() {
  // Any change here invalidates a review: the asset was picked for the old
  // choice, and so were the bytes already downloaded and verified against it.
  // Leaving them in place would let history navigation reach the flash step
  // and write the previous board's firmware to the one now selected.
  state.asset = null;
  state.download = null;
  $('#btn-flash-go').disabled = true;

  state.board = state.catalogue?.boards.find((b) => b.id === $('#board').value) ?? null;
  const roles = state.board?.roles ?? {};

  // Only roles this board has firmware for.
  for (const input of $$('input[name="role"]')) {
    const available = !!roles[input.value];
    input.disabled = !available;
    input.closest('.role-option').classList.toggle('is-unavailable', !available);
    if (!available && input.checked) input.checked = false;
  }
  state.roleKey = selectedRole();
  updateBleNotes();

  const isEsp = state.board?.type === 'esp32';
  // The clean-wipe path always erases, so there is no install choice to make.
  $('#install-set').hidden = !state.board || !isEsp || state.wipe;
  $('#install-nrf-note').hidden = !state.board || isEsp || state.wipe;
  state.fresh = isEsp ? (state.wipe || document.querySelector('input[name="install"]:checked')?.value !== 'update') : true;
  const wipeNote = $('#wipe-note');
  if (wipeNote) {
    wipeNote.hidden = !state.wipe || !state.board;
    wipeNote.textContent = isEsp
      ? 'Clean wipe: Lasso erases the whole radio before installing MeshCore.'
      : "Clean wipe: this board can't be erased while installing, so Lasso wipes it as soon as it connects, before applying any settings.";
  }

  renderSources();
  renderVersions();
  renderOfficialCard();
  // Reviewing needs no hardware, only a board, a role and a version. Web Serial
  // is checked at the flash step, where it is actually used.
  $('#btn-review').disabled = !(state.board && state.roleKey && state.release);
}

/**
 * Offers other firmware projects (public/js/sources.js) when one has a build
 * for the chosen board and role. Stock MeshCore stays the default, and the
 * choice is hidden entirely when there is nothing else to pick.
 */
function renderSources() {
  const alts = state.board && state.roleKey ? sourcesFor(state.board.id, state.roleKey) : [];
  if (!alts.some((s) => s.id === state.sourceId)) state.sourceId = OFFICIAL_SOURCE;
  const set = $('#source-set');
  const box = $('#source-options');
  if (!set || !box) return;
  set.hidden = !alts.length;
  box.replaceChildren();
  if (!alts.length) return;
  const options = [
    { id: OFFICIAL_SOURCE, name: 'MeshCore', note: 'The official firmware. Pick this unless you want one of the others.' },
    ...alts.map((s) => ({ id: s.id, name: s.name, note: s.summary, source: s })),
  ];
  for (const o of options) {
    const label = document.createElement('label');
    label.className = 'role-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'source';
    input.value = o.id;
    input.checked = o.id === state.sourceId;
    const text = document.createElement('span');
    const strong = document.createElement('strong');
    strong.textContent = o.name;
    const small = document.createElement('small');
    small.append(o.note);
    if (o.source) {
      small.append(' By ');
      small.append(link(`https://github.com/${o.source.repo}`, o.source.author));
      small.append(`, ${o.source.license} license. Not made by MeshCore or MeshTexas.`);
    }
    text.append(strong, ' ', small);
    label.append(input, ' ', text);
    box.append(label);
  }
  if (state.sourceId !== OFFICIAL_SOURCE) ensureSourceReleases(state.sourceId);
}

/** Fetches a source's release list once; re-renders when it arrives. */
async function ensureSourceReleases(id) {
  if (state.sourceReleases[id] || state.sourceLoading.has(id)) return;
  state.sourceLoading.add(id);
  try {
    state.sourceReleases[id] = await loadSourceReleases(id);
  } catch (err) {
    state.sourceReleases[id] = { error: err.message };
  } finally {
    state.sourceLoading.delete(id);
  }
  if (state.sourceId === id) {
    renderVersions();
    $('#btn-review').disabled = !(state.board && state.roleKey && state.release);
  }
}

/** The releases the version list offers for the current firmware choice. */
function currentReleases() {
  const source = sourceById(state.sourceId);
  if (!source) return releasesForRole(state.releases, state.catalogue?.roles ?? {}, state.roleKey);
  // Only releases that carry a build for this board: projects add boards over time.
  return (state.sourceReleases[source.id]?.releases ?? [])
    .filter((r) => pickAsset(state.board, state.roleKey, r, { fresh: state.fresh, source }));
}

/** "MeshCore v1.19.0" or "mishmesh v1.7.0 (MeshCore v1.18.0)". */
function releaseTitle(release) {
  const source = sourceById(release?.source);
  if (!source) return `MeshCore ${release?.version ?? ''}`;
  return `${source.name} ${release.version}${release.baseVersion ? ` (MeshCore ${release.baseVersion})` : ''}`;
}

function renderVersions() {
  const select = $('#version');
  select.replaceChildren();
  const source = sourceById(state.sourceId);
  const list = currentReleases();
  for (const r of list) {
    const opt = document.createElement('option');
    opt.value = r.id ?? r.tag;
    const name = source ? releaseTitle(r) : r.version;
    opt.textContent = `${name}${r === list[0] ? ' (latest)' : ''} · ${(r.publishedAt ?? '').slice(0, 10)}`;
    select.append(opt);
  }
  select.disabled = list.length === 0;
  state.release = list.find((r) => (r.id ?? r.tag) === select.value) ?? list[0] ?? null;

  let hint;
  if (!state.roleKey) hint = 'Pick a role to see versions.';
  else if (source) {
    const got = state.sourceReleases[source.id];
    if (!got) hint = `Loading ${source.name} releases from GitHub…`;
    else if (got.error) hint = `Could not load the ${source.name} releases: ${got.error}`;
    else {
      hint = list.length
        ? `${list.length} releases of ${source.name} on GitHub (${source.repo}).`
        : `No ${source.name} releases found for this board.`;
      if (got.fetchedAt) hint += ` List fetched from GitHub ${stamp(got.fetchedAt)}; it refreshes hourly.`;
    }
  } else {
    hint = (list.length ? `${list.length} releases of this firmware on GitHub.` : 'No releases found for this role.')
      + (state.releasesNote ? ` ${state.releasesNote}` : '');
  }
  $('#version-hint').textContent = hint;
}

/** flasher.meshcore.io routes as /<board-slug>/<role-slug>/, using the same slug rule as boards.json ids. */
function officialFlasherUrl() {
  const roleSlug = {
    companionUsb: 'companion-usb',
    companionBle: 'companion-bluetooth',
    repeater: 'repeater',
    roomServer: 'room-server',
  }[state.roleKey];
  let url = 'https://flasher.meshcore.io/';
  if (state.board) url += `${state.board.id}/`;
  if (state.board && roleSlug) url += `${roleSlug}/`;
  return url;
}

function renderOfficialCard() {
  $('#official-link').href = officialFlasherUrl();
  renderKv($('#official-settings'), [
    ['Frequency', `${PROFILE.radio.freqMHz} MHz`],
    ['Bandwidth', `${PROFILE.radio.bwKHz} kHz`],
    ['Spreading factor', String(PROFILE.radio.sf)],
    ['Coding rate', String(PROFILE.radio.cr)],
    ['Transmit power', `${PROFILE.txPowerDbm} dBm`],
    ['Path hash mode', `${PROFILE.pathHashMode} (${pathHashBytes(PROFILE.pathHashMode)}-byte)`],
    ['Flood advert interval', `${PROFILE.floodAdvertHours} hours (repeaters)`],
    ['Zero-hop advert interval', `${PROFILE.zeroHopAdvertMinutes} minutes (repeaters)`],
  ]);
  $('#official-cli').textContent = [
    `set radio ${PROFILE.radio.freqMHz},${PROFILE.radio.bwKHz},${PROFILE.radio.sf},${PROFILE.radio.cr}`,
    `set tx ${PROFILE.txPowerDbm}`,
    `set path.hash.mode ${PROFILE.pathHashMode}`,
    `set flood.advert.interval ${PROFILE.floodAdvertHours}`,
    `set advert.interval ${PROFILE.zeroHopAdvertMinutes}`,
    'reboot',
  ].join('\n');
}

// --- step 2: review ---------------------------------------------------------

function roleTitle(roleKey) {
  return state.catalogue?.roles?.[roleKey]?.title ?? roleKey;
}

/**
 * One table, filled in as we learn things, instead of a "what we will fetch"
 * list and a near-identical "what we got" list. The four rows here are what
 * decides whether to flash; everything about relays, hosts and where the hash
 * was published is provenance and folds away.
 */
function renderReviewTable() {
  const { asset, release, download } = state;

  let integrity;
  if (!download) {
    integrity = 'Not checked yet. Press the button below.';
  } else {
    const status = download.verdict.status;
    const verdict = document.createElement('strong');
    verdict.className = `verdict is-${status}`;
    verdict.textContent = {
      match: 'Verified: the bytes match the hash GitHub published.',
      mismatch: 'MISMATCH. These bytes will not be flashed.',
      unverifiable: 'Cannot verify: GitHub published no hash for this file.',
    }[status];
    integrity = verdict;
  }

  renderKv($('#review-file'), [
    ['File', (() => { const f = document.createDocumentFragment();
      f.append(mono(asset.name), ` · ${formatBytes(asset.size)}`); return f; })()],
    ['Version', (() => { const f = document.createDocumentFragment();
      f.append(release.publishedAt ? `${releaseTitle(release)}, published ${release.publishedAt.slice(0, 10)} · ` : `${releaseTitle(release)} · `);
      f.append(link(release.url, 'release page')); return f; })()],
    ['Install', state.install],
    ['Integrity', integrity],
  ]);

  const boardList = document.createElement('span');
  boardList.append(...boardsProvenance());
  renderKv($('#provenance'), [
    ['Downloaded from', link(asset.upstream)],
    ['Via', document.createRange().createContextualFragment(
      `this site's relay at <code class="hash">${asset.proxy}</code>, because github.com refuses direct browser downloads. It passes the bytes through unchanged.`,
    )],
    ...(download?.finalUrl ? [['Served by', new URL(download.finalUrl).host]] : []),
    ['Published SHA-256', asset.sha256 ? mono(asset.sha256) : 'not published by GitHub for this file'],
    ...(download ? [['Computed SHA-256', mono(download.sha256)]] : []),
    ['Hash published at', link(sourceById(release.source) ? sourceReleasesApi(sourceById(release.source)) : state.releasesSource, 'GitHub releases API')],
    ['Board list', boardList],
  ]);
}

function review() {
  state.asset = pickAsset(state.board, state.roleKey, state.release, { fresh: state.fresh, source: sourceById(state.release?.source) });
  state.download = null;
  if (!state.asset) {
    showProblem($('#catalogue-error'), `${state.release.version} has no ${roleTitle(state.roleKey)} image for ${state.board.name}. Try another version.`);
    return;
  }
  $('#catalogue-error').hidden = true;

  const { asset, board, release } = state;
  $('#review-role').textContent = roleTitle(state.roleKey);
  $('#review-board').textContent = board.name;
  $('#review-version').textContent = releaseTitle(release);

  state.install = board.type === 'esp32'
    ? (state.fresh ? 'Fresh install: full image at address 0x0, erasing the whole flash first' : 'Update: app image at address 0x10000, flash not erased')
    : 'nRF52 DFU package: the bootloader replaces the app region only';
  renderReviewTable();

  renderNotes(release.notes);

  $('#verify-error').hidden = true;
  $('#download-progress').hidden = true;
  $('#download-status').textContent = '';
  $('#btn-download').disabled = false;
  $('#btn-flash-go').disabled = true;
  $('#download-intro').hidden = false;
  markNext('#btn-download');
  goto(STEP.firmware);
}

async function downloadAndVerify() {
  const { asset } = state;
  $('#btn-download').disabled = true;
  $('#verify-error').hidden = true;
  const bar = $('#download-progress');
  bar.hidden = false;
  bar.value = 0;
  $('#download-status').textContent = 'Downloading…';

  try {
    const result = await downloadFirmware(asset, (received, total) => {
      bar.value = total ? Math.round((received / total) * 100) : 0;
      $('#download-status').textContent = `Downloading… ${formatBytes(received)}${total ? ` of ${formatBytes(total)}` : ''}`;
    });
    $('#download-status').textContent = 'Hashing…';
    // Tie the bytes to the choice they were fetched for; `reachable()` refuses
    // the flash step once the selection moves on (see steps.js).
    state.download = { ...result, asset };

    renderReviewTable();
    $('#download-status').textContent = '';

    if (result.verdict.ok) {
      $('#btn-flash-go').disabled = false;
      $('#download-intro').hidden = true; // "nothing downloaded yet" is no longer true
      markNext('#btn-flash-go');
    } else {
      showProblem($('#verify-error'), {
        message: result.verdict.reason,
        hints: ['Try the download again. If it fails the same way twice, report it with the two hashes above.'],
      });
      $('#btn-flash-go').disabled = true;
      $('#btn-download').disabled = false;
    }
  } catch (err) {
    $('#download-status').textContent = '';
    showProblem($('#verify-error'), { message: err.message });
    $('#btn-download').disabled = false;
  } finally {
    bar.hidden = true;
  }
}

// --- step 3: flash ----------------------------------------------------------

/**
 * Release notes are plain text from GitHub. Linkify bare URLs so the blog
 * link people are pointed at is actually clickable, escaping everything
 * else, since this is upstream text.
 */
function renderNotes(notes) {
  const pre = $('#review-notes');
  pre.replaceChildren();
  const text = notes || 'No notes on this release.';
  const re = /https?:\/\/[^\s<>()\[\]"']+[^\s<>()\[\]"'.,;:]/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) pre.append(text.slice(last, m.index));
    const a = document.createElement('a');
    a.href = m[0];
    a.textContent = m[0];
    a.target = '_blank';
    a.rel = 'noopener';
    pre.append(a);
    last = m.index + m[0].length;
  }
  if (last < text.length) pre.append(text.slice(last));
}

function showFlashStep() {
  const isEsp = state.board.type === 'esp32';
  $('#flash-howto-esp32').hidden = !isEsp;
  $('#flash-howto-nrf52').hidden = isEsp;
  $('#btn-dfu').hidden = isEsp;
  $('#btn-flash').disabled = false;
  $('#flash-progress').hidden = true;
  $('#flash-log').hidden = true;
  $('#flash-log').textContent = '';
  $('#flash-error').hidden = true;
  $('#flash-done').hidden = true;
  $('#flash-status').textContent = '';
  renderOtafix();
  renderPreBackup();
  markNext($('#otafix-card').open && !$('#otafix-card').hidden ? '#btn-otafix-dfu' : '#btn-flash');
  goto(STEP.flash);
}

// --- optional: OTAFIX bootloader (nRF52) ---------------------------------------

const OTAFIX_LEVEL = {
  needed: 'Needed for Bluetooth updates on this board',
  recommended: 'Recommended for this board',
  available: 'Available for this board',
};

function renderOtafix() {
  const card = $('#otafix-card');
  if (!card) return;
  state.otafix = bootloaderOptions(state.board, state.bootloaders);
  card.hidden = !state.otafix;
  if (!state.otafix) return;
  const { level, options } = state.otafix;
  card.open = level === 'needed';
  $('#otafix-level').textContent = OTAFIX_LEVEL[level] ?? OTAFIX_LEVEL.available;
  $('#otafix-level').dataset.level = level;
  // A new board starts the card fresh: buttons back on, no done message.
  for (const id of ['#btn-otafix', '#btn-otafix-dfu', '#btn-dfu']) $(id).disabled = false;

  const many = options.length > 1;
  $('#otafix-variant-field').hidden = !many;
  $('#otafix-variants').replaceChildren(...(many ? options.map((o, i) => {
    const label = document.createElement('label');
    label.className = 'role-option';
    const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'otafix-variant', value: String(i) });
    input.addEventListener('change', renderOtafixFile);
    const text = document.createElement('span');
    text.append(Object.assign(document.createElement('strong'), { textContent: /sense/i.test(o.variant) ? 'Sense version' : 'Standard version' }), ' ', mono(o.name));
    label.append(input, ' ', text);
    return label;
  }) : []));

  $('#otafix-status').textContent = '';
  $('#otafix-error').hidden = true;
  $('#otafix-done').hidden = true;
  $('#otafix-progress').hidden = true;
  $('#btn-otafix').disabled = false;
  renderOtafixFile();
}

/** The chosen package: the only one, or the picked variant (none picked yet: null). */
function otafixChoice() {
  const { options } = state.otafix ?? {};
  if (!options?.length) return null;
  if (options.length === 1) return options[0];
  const picked = document.querySelector('input[name="otafix-variant"]:checked');
  return picked ? options[Number(picked.value)] : null;
}

function renderOtafixFile() {
  const o = otafixChoice();
  const out = $('#otafix-file');
  out.replaceChildren();
  if (!o) {
    out.textContent = 'Pick the version above first.';
    return;
  }
  out.append('File: ', mono(o.name), ` · ${formatBytes(o.size)}, ${o.version}, from `, link(o.upstream, 'oltaco\'s GitHub release'), '. Checked against SHA-256 ', mono(`${o.sha256.slice(0, 12)}…`), ' before anything is written.');
}

async function installOtafix() {
  const o = otafixChoice();
  const fail = (message, hints) => showProblem($('#otafix-error'), hints ? { message, hints } : message);
  $('#otafix-error').hidden = true;
  $('#otafix-done').hidden = true;
  if (!o) { fail('Pick which version of the board you have first.'); return; }

  const bar = $('#otafix-progress');
  const status = $('#otafix-status');
  $('#btn-otafix').disabled = true;
  $('#btn-otafix-dfu').disabled = true;
  try {
    bar.hidden = false;
    bar.value = 0;
    status.textContent = 'Downloading…';
    const dl = await downloadFirmware(o, (received, total) => { bar.value = total ? Math.round((received / total) * 100) : 0; });
    if (!dl.verdict.ok) {
      fail(dl.verdict.status === 'mismatch'
        ? 'The bootloader file received does not match its published SHA-256. Nothing was written to the radio.'
        : dl.verdict.reason, ['Try again. If it fails the same way twice, let us know on Discord.']);
      return;
    }

    status.textContent = 'Verified. Pick the radio\'s port (it should be in DFU mode).';
    let port;
    try {
      port = await pickFlashPort();
    } catch (err) {
      if (err.name !== 'NotFoundError') fail(err.message);
      status.textContent = '';
      return;
    }

    bar.value = 0;
    status.textContent = 'Writing… don\'t unplug the radio.';
    const { flashNrf52 } = await import('./flash.js');
    await flashNrf52({
      port,
      zipBytes: dl.bytes,
      onProgress: (pct) => { bar.value = pct; },
      onStatus: (text) => {
        status.textContent = /activating/i.test(text)
          ? 'Activating the new bootloader. Don\'t unplug the radio…'
          : `Writing… ${bar.value}%. Don't unplug the radio.`;
      },
    });
    bar.value = 100;
    status.textContent = '';
    $('#otafix-done').hidden = false;
    markNext('#btn-flash');
  } catch (err) {
    status.textContent = '';
    fail(err.message, [
      'Make sure the radio is in DFU mode (double-tap reset) and pick the port that appeared after it rebooted.',
      'If it stopped while writing, before "Activating", the old bootloader is still in place: put the radio in DFU mode again and retry.',
    ]);
  } finally {
    bar.hidden = true;
    // After a successful update only Flash makes sense: MeshCore isn't
    // running, so both Enter DFU mode buttons can't reach the radio, and
    // the bootloader is already in place.
    const done = !$('#otafix-done').hidden;
    $('#btn-otafix').disabled = done;
    $('#btn-otafix-dfu').disabled = done;
    $('#btn-dfu').disabled = done;
  }
}

// The OTAFIX card has its own copy of the button, so each part of the step
// reports in its own place and says what to press next.
const DFU_TARGETS = {
  flash: { button: '#btn-dfu', error: '#flash-error', status: '#flash-status', next: 'Flash' },
  otafix: { button: '#btn-otafix-dfu', error: '#otafix-error', status: '#otafix-status', next: 'Install OTAFIX bootloader' },
};

async function enterDfu(which = 'flash') {
  const t = DFU_TARGETS[which];
  $(t.error).hidden = true;
  let port;
  try {
    port = await pickFlashPort();
  } catch (err) {
    if (err.name !== 'NotFoundError') showProblem($(t.error), err.message);
    return;
  }
  $(t.button).disabled = true;
  $(t.status).textContent = 'Rebooting into DFU…';
  try {
    const { enterDfuMode } = await import('./flash.js');
    await enterDfuMode(port);
    $(t.status).textContent = `DFU mode requested. Now press ${t.next} and pick the new port.`;
    markNext(which === 'otafix' ? '#btn-otafix' : '#btn-flash');
  } catch (err) {
    showProblem($(t.error), {
      message: `Could not put the radio into DFU mode: ${err.message}`,
      hints: [
        `Press its reset button twice quickly instead, then press ${t.next}.`,
        'This button only works while MeshCore is running. Right after a bootloader update, or on a radio with other firmware, use the reset button.',
      ],
    });
  } finally {
    $(t.button).disabled = false;
  }
}

async function flash() {
  if (!downloadIsCurrent(state)) {
    showProblem($('#flash-error'), 'This firmware has not been verified for the board you have selected. Go back and download it again.');
    return;
  }
  $('#flash-error').hidden = true;
  let port;
  try {
    port = await pickFlashPort();
  } catch (err) {
    if (err.name !== 'NotFoundError') showProblem($('#flash-error'), err.message);
    return;
  }

  const bar = $('#flash-progress');
  const log = $('#flash-log');
  $('#btn-flash').disabled = true;
  $('#btn-dfu').disabled = true;
  bar.hidden = false;
  bar.value = 0;
  $('#flash-status').textContent = 'Connecting…';
  const onProgress = (written, total) => {
    bar.value = total ? Math.round((written / total) * 100) : 0;
    $('#flash-status').textContent = `Writing… ${bar.value}%`;
  };

  try {
    const { flashEsp32, flashNrf52 } = await import('./flash.js');
    if (state.board.type === 'esp32') {
      log.hidden = false;
      const { chip } = await flashEsp32({
        port,
        bytes: state.download.bytes,
        address: state.asset.address,
        eraseAll: state.fresh,
        onProgress,
        onLog: (line) => { log.textContent += line; log.scrollTop = log.scrollHeight; },
      });
      $('#flash-status').textContent = `Done (${chip}).`;
      state.flashedPort = port;
      if (state.fresh) state.wiped = true; // the whole flash was erased first
    } else {
      await flashNrf52({ port, zipBytes: state.download.bytes, onProgress });
      $('#flash-status').textContent = 'Done.';
      state.flashedPort = null; // it re-enumerates after DFU
    }
    bar.value = 100;
    const ble = state.roleKey === 'companionBle';
    $('#flash-next-usb').hidden = ble;
    $('#flash-next-ble').hidden = !ble || noBleHere();
    $('#flash-next-ble-handoff').hidden = !ble || !noBleHere();
    $('#flash-done').hidden = false;
    markNext('#btn-flash-continue');
  } catch (err) {
    showProblem($('#flash-error'), {
      message: err.message,
      hints: state.board.type === 'esp32'
        ? ['Unplug the radio, hold BOOT while plugging it back in, and press Flash again.', 'Make sure nothing else has the port open.']
        : ['Make sure the radio is in DFU mode (double-tap reset) and pick the port that appeared after it rebooted.'],
    });
    $('#btn-flash').disabled = false;
    $('#btn-dfu').disabled = false;
    $('#flash-status').textContent = '';
  }
}

// --- step 4: connecting -----------------------------------------------------

/**
 * A radio speaks either the companion binary protocol or the repeater text
 * CLI, never both, and nothing announces which. Probe for companion first
 * because it answers in a single frame, then fall back to the CLI.
 */
async function detectOverSerial(port) {
  // Boards with a USB-UART bridge reset when the port opens; let the boot
  // log finish before probing, or the probes land on a bootloader.
  await port.settle();

  const companion = new CompanionClient({
    sendPayload: (bytes) => port.sendFrame(bytes),
    takeFrame: () => port.takeFrame(),
    clearFrames: () => port.clearFrames(),
  });

  // Two attempts: ESP32-S3 native-USB boards reset when the port opens and
  // may still be booting when the first probe lands.
  let device = null;
  for (let attempt = 0; attempt < 2 && !device; attempt++) {
    try {
      device = await companion.deviceQuery({ timeout: 1500 });
    } catch {
      // Not (yet) answering as a companion.
    }
  }
  if (device) {
    // Past the probe, failures are real and should be shown, not masked by
    // a doomed CLI attempt on companion firmware.
    const selfInfo = await companion.appStart();
    return { kind: 'companion', client: companion, device, selfInfo };
  }

  const repeater = new RepeaterClient(port);
  try {
    // The probe bytes are sitting in the repeater's line buffer; flush them.
    await repeater.flushLine();
    const role = await repeater.getRole({ timeout: 3000 });
    const version = await repeater.getVersion();
    // Both are optional niceties: the current name pre-fills the form (so a
    // run doesn't rename the node by accident) and the board names the radio.
    const name = await repeater.getName();
    const manufacturer = await repeater.getBoard();
    const publicKey = await repeater.getPublicKey(); // to confirm a wipe really happened
    // agessaman's MQTT Observer firmware answers this; stock MeshCore says "??".
    const observerIata = await repeater.getObserverIata();
    const ownerInfo = await repeater.getOwnerInfo(); // null: firmware older than 1.12
    return {
      kind: 'repeater',
      client: repeater,
      role,
      ownerInfo,
      observer: observerIata !== null,
      observerIata: observerIata && observerIata !== 'not set' ? observerIata : '',
      device: { firmwareVersion: versionFromReply(version), manufacturer },
      selfInfo: { ...(name ? { name } : {}), ...(publicKey ? { publicKey } : {}) },
    };
  } catch {
    const problem = explainNoAnswer({
      rxBytes: port.rxBytes,
      excerpt: port.rxExcerpt(),
      usbId: port.usbId(),
    });
    throw Object.assign(new Error(problem.message), { problem });
  }
}

/*
 * MeshCore prints a banner like "Firmware: v1.19.0 ... Repeater ID: 0C06..."
 * when it starts. Seeing one means the right firmware is there and simply
 * hasn't started answering yet, which is normal on the first boot after a
 * fresh install (it formats its storage first).
 */
const BOOT_BANNER = /Firmware:\s*v\d|Repeater ID:|Room ID:|SPIFFS/i;

/** detectOverSerial(), retried a couple of times while the radio is still booting. */
async function detectWhileBooting(port, onWait = () => {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await detectOverSerial(port);
    } catch (err) {
      if (attempt >= 2 || !BOOT_BANNER.test(port.rxExcerpt(400))) throw err;
      onWait();
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

async function connectSerial() {
  $('#connect-error').hidden = true;
  let port;
  const reusing = Boolean(state.flashedPort);
  try {
    // A radio flashed a moment ago over this same port needs no picker.
    port = reusing ? new MeshPort(state.flashedPort) : await MeshPort.request();
  } catch (err) {
    // NotFoundError means no port was chosen. Usually that is someone closing
    // the picker, but it is the same error when the picker never opened, and
    // saying nothing there leaves them staring at a button that did nothing.
    if (err.name === 'NotFoundError') {
      fail({
        message: 'No radio was picked.',
        hints: [
          'If a window listing devices appeared, choose the radio in it and press Connect.',
          'If no window appeared at all, the browser blocked it. Check the address bar for a blocked-popup or permission icon, and make sure this tab is the active one.',
          'Firefox and Safari cannot show that window at all. Use Chrome, Edge or Opera on a desktop.',
        ],
        detail: `browser: ${navigator.userAgent}`,
      });
    } else {
      fail(err.message);
    }
    return;
  }

  setBusy(true, 'Talking to the radio…');
  try {
    await port.open();
    const found = await detectWhileBooting(port, () => setBusy(true, 'The radio is still starting up. A first boot after a fresh install takes a little longer…'));
    port.onDisconnect = handleDisconnect;
    adopt(port, found);
  } catch (err) {
    await port.close().catch(() => {});
    const hadReused = reusing;
    state.flashedPort = null; // next attempt goes through the picker
    const problem = err.problem ?? { message: err.message };
    if (hadReused) {
      const p2 = typeof problem === 'string' ? { message: problem } : problem;
      p2.hints = [...(p2.hints ?? []), 'That used the port from flashing without asking again. Press Connect over USB once more and pick the radio yourself.'];
      fail(p2);
    } else {
      fail(problem);
    }
  } finally {
    setBusy(false);
  }
}

async function connectBle() {
  if ($('#ble-pin-hint') && state.cap?.canBle) $('#ble-pin-hint').hidden = false;
  $('#connect-error').hidden = true;
  let transport;
  try {
    transport = await BleTransport.request();
  } catch (err) {
    const why = BleTransport.explainRequestError(err, { ...state.cap, ua: navigator.userAgent });
    if (why) fail(why);
    return;
  }

  setBusy(true, 'Pairing…');
  try {
    await transport.open();
    const client = new CompanionClient(transport);
    const device = await client.deviceQuery({ timeout: 4000 });
    const selfInfo = await client.appStart();
    transport.onDisconnect = handleDisconnect;
    adopt(transport, { kind: 'companion', client, device, selfInfo });
  } catch (err) {
    await transport.close().catch(() => {});
    fail(
      /did not respond/.test(err.message)
        ? "Paired, but the radio didn't answer. Bluetooth needs companion firmware. Repeaters and room servers have to be set up over USB."
        : err.message,
    );
  } finally {
    setBusy(false);
  }
}

function adopt(transport, found) {
  Object.assign(state, {
    configured: false, // a new connection starts a new run
    rebooting: false,
    transport,
    kind: found.kind,
    client: found.client,
    device: found.device ?? {},
    selfInfo: found.selfInfo ?? {},
    role: found.role ?? '',
    observer: !!found.observer,
    observerIata: found.observerIata ?? '',
    ownerInfo: found.ownerInfo ?? null,
  });

  // Right after a wipe, a radio with its old key wasn't really wiped (the
  // reboot never happened). Say so and put the wipe back on the to-do list,
  // instead of quietly re-applying the old name.
  let wipeFailed = false;
  if (state.wipedFromKey && state.selfInfo.publicKey) {
    wipeFailed = state.selfInfo.publicKey.toLowerCase() === state.wipedFromKey;
    if (wipeFailed) { state.wiped = false; state.selfInfo = { ...state.selfInfo, name: '' }; }
  }
  state.wipedFromKey = '';

  renderDevice();
  renderSettingsInto($('#settings-list'), state.kind);
  renderRegionField(state.kind);
  picker?.show(state.kind === 'companion');
  const backup = $('#backup-field');
  if (backup) backup.hidden = false;
  if ($('#backup-status')) $('#backup-status').textContent = '';
  const gpsField = $('#gps-field');
  if (gpsField) gpsField.hidden = state.kind !== 'companion';
  const modeField = $('#locmode-field');
  if (modeField) {
    modeField.hidden = state.kind !== 'repeater';
    const keep = modeField.querySelector('input[value="keep"]');
    if (keep) keep.checked = true;
  }
  locationPicker?.reset();
  renderLocationField();
  const pwField = $('#password-field');
  if (pwField) {
    pwField.hidden = state.kind !== 'repeater';
    $('#admin-password').value = '';
    $('#password-error').hidden = true;
  }
  renderObserverField();
  renderOwnerField();

  const input = $('#node-name');
  input.value = state.selfInfo.name || ''; // never a name left over from an earlier radio
  refreshCommands();
  renderReset();
  if (wipeFailed) {
    const field = $('#reset-field');
    if (field) field.open = true;
    showProblem($('#reset-error'), {
      message: "The wipe didn't finish: this radio still has its old identity and settings.",
      hints: ['Unplug the radio, plug it back in, connect again, and wipe it once more.'],
    });
  }
  const after = $('#connect-after-reset');
  if (after) after.hidden = true;
  if (state.path === 'backup') { renderBackupStep(); goto(STEP.backup); return; }
  if (state.path === 'restore') { renderRestoreStep(); goto(STEP.restore); return; }
  if (state.path === 'console') { openConsole(); return; }
  goto(STEP.configure);
  input.focus();
}

// --- factory reset ------------------------------------------------------------

/** True while the clean-wipe path still owes the radio its wipe. */
function wipePending() { return state.wipe && !state.wiped; }

/**
 * The factory-reset panel. Normally a closed "Start over" section at the
 * bottom of the configure step; on the clean-wipe path, before the wipe has
 * happened, it opens at the top and the configure button waits for it.
 */
function renderReset() {
  const field = $('#reset-field');
  if (!field) return;
  field.hidden = !state.client;
  const list = $('#reset-losses');
  list.replaceChildren(...resetLosses(state.kind).map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  $('#reset-backup-hint').hidden = false;
  $('#reset-confirm').value = '';
  $('#btn-reset').disabled = true;
  $('#reset-error').hidden = true;
  const pending = wipePending();
  $('#reset-pending-note').hidden = !pending;
  $('#btn-apply').disabled = pending;
  $('#apply-wait-note').hidden = !pending;
  if (state.step === STEP.configure) markNext(pending ? '#btn-reset' : '#btn-apply');
  if (pending) {
    field.open = true;
    $('#h-configure').after(field);
  } else {
    field.open = false;
    $('#reset-home').after(field);
  }
}

async function doReset() {
  if (!resetConfirmed($('#reset-confirm').value) || !state.client) return;
  $('#btn-reset').disabled = true;
  $('#reset-error').hidden = true;
  $('#reset-status').textContent = 'Wiping… keep the radio plugged in.';
  state.resetting = true;
  const keyBefore = (state.selfInfo.publicKey ?? '').toLowerCase();
  try {
    await factoryReset(state.client);
  } catch (err) {
    state.resetting = false;
    $('#reset-status').textContent = '';
    showProblem($('#reset-error'), { message: err.message, hints: ['Nothing was wiped. Check the radio is still connected and try again.'] });
    $('#btn-reset').disabled = false;
    return;
  }
  // The radio is rebooting into a blank state. Wait for it to drop off USB
  // (or a few seconds, for boards whose USB chip stays up) before letting go:
  // closing at once can lose the reboot command, and then the radio keeps
  // running on the old name and key it still has in memory.
  const transport = state.transport;
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 4000);
    if (transport) transport.onDisconnect = () => { clearTimeout(timer); resolve(); };
  });
  if (transport) transport.onDisconnect = () => {};
  await transport?.close?.().catch(() => {});
  Object.assign(state, { transport: null, client: null, flashedPort: null, wiped: true, resetting: false, wipedFromKey: keyBefore });
  $('#reset-status').textContent = '';
  $('#node-name').value = '';
  const after = $('#connect-after-reset');
  if (after) after.hidden = false;
  goto(STEP.connect);
}

function handleDisconnect() {
  if (state.step === STEP.done || state.configured) return; // finished; our own hang-up or reboot
  if (state.step === STEP.backup && state.backedUp) { state.transport = state.client = null; return; } // unplugged after saving
  if (state.step === STEP.console) { consoleDropped(); return; } // a reboot typed by hand lands here
  if (state.step === STEP.restore && state.restored) { state.transport = state.client = null; return; } // the restore's own reboot
  // Picking a board, downloading or flashing: an old link going away (the radio
  // rebooting into DFU) is expected and must not pull the page back to Connect.
  if ([STEP.start, STEP.radio, STEP.firmware, STEP.flash].includes(state.step)) { state.transport = state.client = null; return; }
  if (state.resetting) return;          // a factory reset drops the link on purpose
  if (state.rebooting) return;          // the configure run's own final reboot
  const during = state.step === STEP.configure && state.runningStep;
  state.transport = state.client = null;
  fail(during
    ? `The radio disconnected during "${state.runningStep}". Anything before that step was saved. Plug it back in, reconnect and press Configure again; steps already done are harmless to repeat.`
    : 'The radio disconnected. Plug it back in and start again.');
  goto(STEP.connect);
}

/**
 * A Companion BLE build has no USB interface compiled in, so offering
 * "Connect over USB" first on a radio we just flashed with it is a dead end.
 * Lead with the one that can work.
 */
function preferConnection() {
  updateBleNotes();
  const cap = state.cap;
  const note = $('#connect-preferred');
  if (cap && !(cap.canSerial && cap.canBle)) { if (note) note.hidden = true; return; }
  const wantsBle = state.roleKey === 'companionBle';
  const serial = $('#btn-serial');
  const ble = $('#btn-ble');
  if (!serial || !ble) return;
  serial.classList.toggle('primary', !wantsBle);
  ble.classList.toggle('primary', wantsBle);
  if (!note) return;
  // Only after this run flashed something; otherwise the role is a guess.
  if (!state.roleKey || state.path !== 'install') { note.hidden = true; return; }
  note.hidden = false;
  note.textContent = wantsBle
    ? 'You flashed Companion Bluetooth firmware, which has no USB interface. Use Bluetooth.'
    : 'You flashed firmware that talks over USB. Use the cable.';
  if (wantsBle) ble.parentNode.insertBefore(ble, serial);
  else serial.parentNode.insertBefore(serial, ble);
}

function renderDevice() {
  const { device, kind, role } = state;
  $('#device-role').textContent = kind === 'companion'
    ? 'Companion'
    : (role ? role.replace(/^\w/, (c) => c.toUpperCase()) : 'Repeater');
  $('#device-model').textContent = device.manufacturer || 'MeshCore radio';
  $('#device-firmware').textContent = device.firmwareVersion ? `firmware ${device.firmwareVersion}` : '';
}

// --- rendering ------------------------------------------------------------

/** The settings rows for a firmware kind ('companion' | 'repeater'), derived from PROFILE. */
function settingsRows(kind) {
  const rows = [
    ['Region preset', `${PROFILE.label}: ${PROFILE.summary}`],
    ['Transmit power', `${PROFILE.txPowerDbm} dBm`],
    ['Path hashes', `${pathHashBytes(PROFILE.pathHashMode)}-byte (path.hash.mode ${PROFILE.pathHashMode})`],
  ];
  if (kind === 'repeater') {
    rows.push(['Advert to whole mesh', `every ${PROFILE.floodAdvertHours} hours`]);
    rows.push(['Advert to neighbors', `every ${PROFILE.zeroHopAdvertMinutes} minutes`]);
  } else {
    rows.push(['Adverts', 'sent on demand; companions have no timer']);
  }
  rows.push(['Clock', 'synced from this computer']);
  return rows;
}

function renderSettingsInto(dl, kind) {
  renderKv(dl, settingsRows(kind));
}

/**
 * The commands the configure step will send, so the screen and the radio
 * cannot disagree. Repeaters take CLI lines; companions take binary frames,
 * which are described rather than quoted because there is no text to paste.
 */
/**
 * The regions the plan will set: the county's chain when the scope picker is
 * in use, the config's fixed list when its box is ticked, otherwise none.
 */
function selectedRegions() {
  if (scopeData) {
    const fips = $('#scope-county').value;
    return fips ? scopesForCounty(scopeData, fips).carried : [];
  }
  return $('#regions-enabled').checked ? PROFILE.regions : [];
}

/** The region lines the plan will send, or nothing when none are picked. */
function regionCommands(regions) {
  if (!regions.length) return [];
  return regionLines(regions, { legacy: needsAllowFlood(state.device?.firmwareVersion) });
}

/** True when this run should set Wi-Fi, region code and broker. */
function observerWanted() {
  return state.kind === 'repeater' && state.observer && !!PROFILE?.observer && !!$('#observer-enabled')?.checked;
}

/**
 * The Observer section: only for a repeater or room server that answered
 * like the MQTT Observer firmware, and only when the config names a broker.
 * The region defaults to what the radio already reports, else the region
 * picked elsewhere on the site.
 */
function renderObserverField() {
  const field = $('#observer-field');
  if (!field) return;
  const show = state.kind === 'repeater' && state.observer && !!PROFILE?.observer;
  field.hidden = !show;
  if (!show) return;
  const select = $('#observer-region');
  select.replaceChildren(new Option('Pick your region', ''));
  for (const r of PROFILE.observer.regions) select.append(new Option(`${r.code} · ${r.name}`, r.code));
  let preferred = state.observerIata;
  if (!preferred) { try { preferred = localStorage.getItem(REGION_KEY) ?? ''; } catch { preferred = ''; } }
  if (PROFILE.observer.regions.some((r) => r.code === preferred)) select.value = preferred;
  const guide = $('#observer-guide');
  if (guide && PROFILE.observer.guide) { guide.href = PROFILE.observer.guide; guide.hidden = false; }
  $('#observer-ssid').value = '';
  $('#observer-password').value = '';
  $('#observer-error').hidden = true;
  $('#observer-enabled').checked = true;
  $('#observer-inputs').hidden = false;
}

/** What the page would send, without the password. */
function observerPreview() {
  if (!observerWanted()) return [];
  const ssid = $('#observer-ssid').value;
  const slot = document.querySelector('input[name="observer-slot"]:checked')?.value ?? 'free';
  return [
    ...(ssid ? [`set wifi.ssid ${ssid}`] : []),
    ...(ssid && $('#observer-password').value ? ['set wifi.pwd <your Wi-Fi password>'] : []),
    `set mqtt.iata ${$('#observer-region').value || '<your region>'}`,
    `set mqtt${slot === 'free' ? '<first free slot>' : slot}.preset ${PROFILE.observer.preset}`,
  ];
}

/** Inputs for observerSteps(), or { problem } to show instead of applying. */
function observerInputs() {
  if (!observerWanted()) return { observer: null };
  const ssid = $('#observer-ssid').value;
  const password = $('#observer-password').value;
  const iata = $('#observer-region').value;
  const bytes = (t) => new TextEncoder().encode(t).length;
  if (!iata) return { problem: 'Pick the region this observer reports under.', focus: '#observer-region' };
  if (ssid && (bytes(ssid) > 31 || /[\r\n]/.test(ssid))) return { problem: 'The Wi-Fi network name can be at most 31 characters.', focus: '#observer-ssid' };
  if (password && !ssid) return { problem: 'Type the Wi-Fi network name too, or clear the password.', focus: '#observer-ssid' };
  if (password && bytes(password) > 63) return { problem: 'The Wi-Fi password can be at most 63 characters.', focus: '#observer-password' };
  const slotMode = document.querySelector('input[name="observer-slot"]:checked')?.value ?? 'free';
  return { observer: { ssid, password, iata, currentIata: state.observerIata, preset: PROFILE.observer.preset, slotMode, networkName: PROFILE.network.name } };
}

/** Owner info: repeaters and room servers on firmware 1.12+, starting from what the radio has. */
function renderOwnerField() {
  const field = $('#owner-field');
  if (!field) return;
  field.hidden = !(state.kind === 'repeater' && state.ownerInfo !== null);
  $('#owner-info').value = state.ownerInfo ?? '';
  $('#owner-error').hidden = true;
  renderOwnerCount();
}

function renderOwnerCount() {
  const n = ownerInfoBytes($('#owner-info').value);
  const count = $('#owner-count');
  count.textContent = `${n} of ${OWNER_INFO_MAX_BYTES} characters`;
  count.classList.toggle('error-text', n > OWNER_INFO_MAX_BYTES);
}

/** The owner info to send: only when it changed and isn't empty. */
function ownerInfoToSend() {
  if (state.kind !== 'repeater' || state.ownerInfo === null || !$('#owner-info')) return '';
  const now = ownerInfoLine($('#owner-info').value);
  return now && now !== ownerInfoLine(state.ownerInfo) ? now : '';
}

/** A suggestion fills an empty box, or adds a line to what's there. */
function addOwnerSuggestion(template) {
  const box = $('#owner-info');
  const text = template.replace(/\|/g, '\n');
  box.value = box.value.trim() ? `${box.value.trim()}\n${text}` : text;
  box.focus();
  renderOwnerCount();
  refreshCommands();
}

function renderConfigureCommands(kind, name, gps, regions) {
  const pre = $('#configure-commands');
  const label = name || '<your node name>';
  if (kind === 'repeater') {
    pre.textContent = [
      `set name ${label}`,
      ...($('#admin-password')?.value ? ['password <the new admin password>'] : []),
      ...(ownerInfoToSend() ? [`set owner.info ${ownerInfoToSend()}`] : []),
      `set radio ${PROFILE.radio.freqMHz},${PROFILE.radio.bwKHz},${PROFILE.radio.sf},${PROFILE.radio.cr}`,
      `set tx ${PROFILE.txPowerDbm}`,
      `set path.hash.mode ${PROFILE.pathHashMode}`,
      `set flood.advert.interval ${PROFILE.floodAdvertHours}`,
      `set advert.interval ${PROFILE.zeroHopAdvertMinutes}`,
      ...locationPreview(locationMode(), locationPicker?.value()),
      ...regionCommands(regions),
      ...observerPreview(),
      'set time <this computer\u2019s clock>',
      'reboot',
    ].join('\n');
  } else {
    pre.textContent = [
      `name          ${label}`,
      `radio         ${PROFILE.radio.freqMHz} MHz, BW ${PROFILE.radio.bwKHz}, SF ${PROFILE.radio.sf}, CR ${PROFILE.radio.cr}`,
      `tx power      ${PROFILE.txPowerDbm} dBm`,
      `path.hash     mode ${PROFILE.pathHashMode} (${pathHashBytes(PROFILE.pathHashMode)}-byte)`,
      `gps           ${gps ? 'on, and adverts carry position' : 'left off'}`,
      ...(picker?.previewLines() ?? []),
      'clock         synced from this computer',
    ].join('\n');
  }
}

function renderRegions() {
  // Nothing to compare against when the network runs one set of settings.
  const wrap = $('#region-others')?.closest('details');
  if (wrap) wrap.hidden = !PROFILE.otherRegions?.length;
  $('#region-others').innerHTML = (PROFILE.otherRegions ?? [])
    .map((r) => `<li><span>${escapeHtml(r.label)}</span> <span class="muted">${escapeHtml(r.summary)}</span></li>`)
    .join('');
}

const ICONS = { pending: '○', running: '◐', done: '●', skipped: '◌', failed: '✕' };

/**
 * The region opt-in, shown only where it can do anything: a repeater or room
 * server, on a config that defines regions. Off by default -- regions change
 * how far traffic travels, which is a decision for whoever runs the node.
 */
function renderRegionField(kind) {
  const field = $('#regions-field');
  if (!field) return;
  const scopeField = $('#scope-field');
  if (scopeField) {
    scopeField.hidden = !(kind === 'repeater' && scopeData);
    if (scopeField.hidden) $('#scope-county').value = '';
  }
  const offer = kind === 'repeater' && !scopeData && PROFILE.regions.length > 0;
  field.hidden = !offer;
  if (!offer) { $('#regions-enabled').checked = false; return; }
  $('#regions-hint').textContent =
    `Scopes how far this repeater forwards traffic: ${PROFILE.regions.map((r) => r.name).join(' \u00b7 ')}. `
    + 'A repeater passes on scoped traffic only for names it carries exactly, so it gets the whole list. '
    + 'This adds regions; anything already on the radio is left alone and named in the result. '
    + 'Firmware without region support skips it.';
}

/** Keeps the quoted commands in step with what the form currently says. */
function refreshCommands() {
  if (!state.kind) return;
  renderConfigureCommands(state.kind, $('#node-name').value.trim(), $('#gps-enabled').checked, selectedRegions());
}

/**
 * Hides what this browser cannot do and says why in its place, so nobody
 * clicks a control that was never going to work.
 */
/**
 * True when Bluetooth can't work from here: the browser has no Web Bluetooth,
 * or it reports no usable adapter (none fitted, or switched off).
 */
function noBleHere() {
  return !!state.cap && (!state.cap.canBle || state.bleAdapter === false);
}

/**
 * A Bluetooth companion can be flashed over USB but only configured over
 * Bluetooth. When this computer can't do Bluetooth, say how to finish from a
 * phone instead of leaving a USB button that can't work. Also explain the
 * pairing PIN wherever the Bluetooth button is offered.
 */
function updateBleNotes() {
  const cap = state.cap;
  if (!cap) return;
  const stuck = state.roleKey === 'companionBle' && noBleHere();
  const why = !cap.canBle ? "This browser can't connect over Bluetooth." : "This computer's Bluetooth is off or missing.";
  document.querySelectorAll('.ble-handoff-why').forEach((el) => { el.textContent = why; });
  $('#role-ble-handoff').hidden = !stuck;
  $('#connect-ble-handoff').hidden = !stuck;
  // The USB button is a dead end for Bluetooth firmware; with no Bluetooth
  // either, the note above is the only useful thing on the step.
  $('#btn-serial').hidden = !cap.canSerial || stuck;
  // Only for Bluetooth firmware; with no role known yet (the "already runs
  // MeshCore" and backup paths) it appears once Bluetooth is pressed.
  $('#ble-pin-hint').hidden = !cap.canBle || stuck || state.roleKey !== 'companionBle';
}

function applyCapability(cap) {
  // Every lookup is guarded. This runs against whatever HTML the browser has
  // cached, which is not always the HTML this file shipped with, and a missing
  // element must not be allowed to throw: everything after this point,
  // including the click handlers, would never be wired up.
  const say = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  const hide = (id, value) => { const el = $(id); if (el) el.hidden = value; };

  // Top of page: only shout when nothing at all can be reached.
  hide('#unsupported', cap.level !== 'none');
  say('#unsupported-reason', cap.reason);
  say('#unsupported-advice', cap.advice);
  hide('#browser-note', cap.level === 'none');

  // The banner at the top of the page is always on screen, so when it is
  // showing there is no point repeating it inside each step.
  const banner = cap.level === 'none';

  // Flashing needs Web Serial.
  hide('#btn-flash', !cap.canFlash);
  hide('#btn-dfu', !cap.canFlash);
  hide('#detect-field', !cap.canSerial && !cap.canBle);
  hide('#btn-detect', !cap.canSerial);
  hide('#btn-detect-ble', cap.canSerial || !cap.canBle);
  hide('#btn-otafix-dfu', !cap.canFlash);
  hide('#btn-otafix', !cap.canFlash);
  hide('#flash-unsupported', cap.canFlash || banner);
  say('#flash-unsupported-reason', cap.reason);
  say('#flash-unsupported-advice', cap.advice);

  // Connecting needs one transport or the other. Remove the ones that cannot
  // work so the step offers only real options, or none with an explanation.
  hide('#btn-serial', !cap.canSerial);
  hide('#btn-ble', !cap.canBle);
  const noTransport = !cap.canSerial && !cap.canBle;
  hide('#connect-unsupported', !noTransport || banner);
  say('#connect-unsupported-reason', cap.reason);
  say('#connect-unsupported-advice', cap.advice);
  hide('#connect-partial', noTransport || cap.level === 'full');
  say('#connect-partial-text', cap.advice);
}

function renderProgress(results) {
  state.runningStep = results.find((r) => r.status === 'running')?.label ?? '';
  $('#progress-list').innerHTML = results
    .map((r) => `
      <li class="is-${r.status}">
        <span class="progress-icon" aria-hidden="true">${ICONS[r.status]}</span>
        <span>
          <span class="progress-label">${escapeHtml(r.label)}</span>
          ${r.detail ? `<span class="progress-detail">${escapeHtml(r.detail)}</span>` : ''}
        </span>
      </li>`)
    .join('');
}

// --- applying -------------------------------------------------------------

async function apply() {
  const name = $('#node-name').value.trim();
  const problem = validateNodeName(name);
  if (problem) {
    $('#name-error').textContent = problem;
    $('#name-error').hidden = false;
    $('#node-name').focus();
    return;
  }
  $('#name-error').hidden = true;

  // The password goes into this run's plan and nowhere else (not into
  // inputs, results or the done step). The box is cleared once the run ends,
  // so a retry after a failure still has it.
  const pwInput = $('#admin-password');
  const adminPassword = state.kind === 'repeater' && pwInput ? pwInput.value : '';
  if (adminPassword) {
    const problem = adminPasswordProblem(adminPassword);
    if (problem) {
      $('#password-error').textContent = problem;
      $('#password-error').hidden = false;
      pwInput.focus();
      return;
    }
  }
  if (pwInput) $('#password-error').hidden = true;

  const ownerInfo = ownerInfoToSend();
  const ownerProblem = ownerInfo ? ownerInfoProblem(ownerInfo) : '';
  if ($('#owner-error')) {
    $('#owner-error').textContent = ownerProblem;
    $('#owner-error').hidden = !ownerProblem;
  }
  if (ownerProblem) { $('#owner-info').focus(); return; }

  const mode = locationMode();
  const location = mode === 'map' ? locationPicker?.value() ?? null : null;
  if (mode === 'map' && !location) {
    const err = $('#location-error');
    err.textContent = 'Pick a spot on the map first, or choose another option under "Location in adverts".';
    err.hidden = false;
    $('#location-field').scrollIntoView({ block: 'center', behavior: 'smooth' });
    return;
  }

  const obs = observerInputs();
  if (obs.problem) {
    const err = $('#observer-error');
    err.textContent = obs.problem;
    err.hidden = false;
    $(obs.focus)?.focus();
    return;
  }
  if ($('#observer-error')) $('#observer-error').hidden = true;

  const inputs = { name, gps: state.kind === 'companion' && $('#gps-enabled').checked, device: state.device, observer: !!obs.observer };
  $('#progress-error').hidden = true;
  $('#progress-retry').hidden = true;
  $('#progress-list').hidden = false;
  $('#btn-apply').disabled = true;
  $('#progress-list').scrollIntoView({ block: 'nearest', behavior: 'smooth' });

  const channels = state.kind === 'companion' && picker ? await picker.channelsWithSecrets() : [];
  const rooms = state.kind === 'companion' && picker ? picker.rooms() : [];
  inputs.rooms = rooms;

  const steps = state.kind === 'companion'
    ? planCompanion(state.client, { ...inputs, selfInfo: state.selfInfo, profile: PROFILE, channels, rooms })
    : planRepeater(state.client, { ...inputs, profile: PROFILE, regions: selectedRegions(), adminPassword, ownerInfo, locationMode: mode ?? 'keep', location, observer: obs.observer, onReboot: () => { state.rebooting = true; } });

  try {
    finish(await runPlan(steps, renderProgress), inputs);
  } catch (err) {
    $('#progress-error').textContent = err.message;
    $('#progress-error').hidden = false;
    $('#progress-retry').hidden = false;
    $('#btn-apply').disabled = false;
    markNext('#progress-retry');
  }
}

function finish(results, inputs) {
  const skipped = results.filter((r) => r.status === 'skipped' && r.detail);

  $('#done-name').textContent = inputs.name;
  $('#done-settings').textContent = PROFILE.summary;
  $('#done-hash').textContent = `${pathHashBytes(PROFILE.pathHashMode)}-byte`;
  $('#done-notes').innerHTML = skipped
    .map((r) => `<li>${escapeHtml(r.label)}: ${escapeHtml(r.detail)}</li>`)
    .join('');
  $('#done-notes-wrap').hidden = skipped.length === 0;
  $('#done-repeater-note').hidden = state.kind !== 'repeater';
  const roomList = $('#done-rooms');
  if (roomList) {
    const rooms = inputs.rooms ?? [];
    roomList.replaceChildren(...rooms.map((m) => {
      const li = document.createElement('li');
      li.append(Object.assign(document.createElement('strong'), { textContent: m.name }), ': ');
      if (m.guestPassword) {
        li.append('guest password ', Object.assign(document.createElement('code'), { textContent: m.guestPassword }));
      } else {
        li.append('open, no password needed');
      }
      return li;
    }));
    $('#done-rooms-wrap').hidden = rooms.length === 0;
  }

  const pwInput = $('#admin-password');
  if (pwInput) pwInput.value = '';
  const wifiPw = $('#observer-password');
  if (wifiPw) wifiPw.value = '';
  const obsNote = $('#done-observer-note');
  if (obsNote) obsNote.hidden = !inputs.observer;

  state.configured = true;
  goto(STEP.done);
  // Release the port so the MeshCore app can connect to the radio next.
  // goto() renders on the next hashchange, so the step is not "done" yet
  // when Bluetooth reports this hang-up; silence the handler first.
  if (state.transport) state.transport.onDisconnect = () => {};
  state.transport?.close().catch(() => {});
}

/** The settings worth noting in a companion's backup, from SELF_INFO. */
function companionSettings(info) {
  const rows = [];
  if (info.radioFreqKHz) rows.push(['Radio (MHz,BW,SF,CR)', `${info.radioFreqKHz / 1000},${info.radioBw / 1000},${info.radioSf},${info.radioCr}`]);
  if (info.txPower !== undefined) rows.push(['Transmit power (dBm)', String(info.txPower)]);
  if (info.advLat || info.advLon) rows.push(['Location', `${info.advLat}, ${info.advLon}`]);
  return rows;
}

/**
 * Reads the radio's private key and saves the backup file. Nothing is
 * written to the radio. Works for both kinds: repeaters over the CLI,
 * companions with the export command.
 */
async function saveIdentityBackup({ client, kind, role = '', name = '', device = {}, selfInfo = {} }) {
  const privateKey = kind === 'companion' ? await client.exportPrivateKey() : await client.getPrivateKey();
  const settings = kind === 'companion' ? companionSettings(selfInfo) : await client.getSettingsSnapshot();
  const text = backupText({ kind, role, name, privateKey, publicKey: selfInfo.publicKey ?? '', device, settings });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = backupFilename(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return a.download;
}

/** The backup on Apply settings, before anything is changed. */
async function backupKey() {
  const status = $('#backup-status');
  status.textContent = 'Reading the key…';
  try {
    const file = await saveIdentityBackup({
      client: state.client, kind: state.kind, role: state.role, device: state.device, selfInfo: state.selfInfo,
      name: $('#node-name').value.trim() || state.selfInfo.name || '',
    });
    status.textContent = `Saved ${file} to your downloads. Keep it somewhere private.`;
  } catch (err) {
    status.textContent = `Could not read the key: ${err.message}`;
  }
}

// --- the backup-only path ----------------------------------------------------

function renderBackupStep() {
  state.backedUp = false;
  const what = state.kind === 'companion' ? 'Companion' : (state.role ? state.role.replace(/^\w/, (c) => c.toUpperCase()) : 'Repeater');
  $('#backup-device').textContent = [state.selfInfo.name || '(no name)', what, state.device.manufacturer, state.device.firmwareVersion && `firmware ${state.device.firmwareVersion}`].filter(Boolean).join(' · ');
  $('#backup-only-status').textContent = '';
  $('#backup-only-after').hidden = true;
  $('#btn-backup-only').disabled = false;
}

async function backupOnly() {
  const status = $('#backup-only-status');
  const btn = $('#btn-backup-only');
  btn.disabled = true;
  status.textContent = 'Reading the key…';
  try {
    const file = await saveIdentityBackup({ client: state.client, kind: state.kind, role: state.role, name: state.selfInfo.name, device: state.device, selfInfo: state.selfInfo });
    state.backedUp = true;
    status.textContent = `Saved ${file} to your downloads. Keep it somewhere private.`;
    $('#backup-only-after').hidden = false;
    markNext('#btn-backup-finish');
  } catch (err) {
    status.textContent = `Could not read the key: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

/** Closes any open connection to the radio, without treating it as an unplug. */
async function hangUp() {
  const t = state.transport;
  state.transport = state.client = null;
  if (!t) return;
  t.onDisconnect = () => {};
  await t.close().catch(() => {});
}

/**
 * The port picker for flashing and DFU. A connection left open from a backup,
 * restore or setup would make the flasher fail with "port is already open",
 * so it is closed first.
 */
async function pickFlashPort() {
  await hangUp();
  return navigator.serial.requestPort({ filters: [] });
}

/** Hangs up cleanly so the MeshCore app (or a flasher) can have the radio. */
function backupFinish() {
  hangUp();
  goto(STEP.start);
}

/** From the backup page into the normal setup, on the same connection. */
function backupThenSetup() {
  state.path = 'existing';
  goto(STEP.configure);
  $('#node-name').focus();
}

// --- detecting the board ------------------------------------------------------------

/** Shows what was found. A match is offered as a button, never picked for anyone. */
function showDetection(found) {
  const boards = found.ids.map((id) => state.catalogue?.boards.find((b) => b.id === id)).filter(Boolean);
  $('#detect-status').textContent = describeDetection(found, boards.map((b) => b.name));
  const list = $('#detect-matches');
  list.replaceChildren(...boards.map((b) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.board = b.id;
    button.append(Object.assign(document.createElement('strong'), { textContent: `Use ${b.name}` }));
    li.append(button);
    return li;
  }));
  list.hidden = !boards.length;
  // A Bluetooth companion is silent over USB but can still be asked.
  $('#btn-detect-ble').hidden = !state.cap?.canBle || Boolean(found.firmware);
}

function onDetectPick(e) {
  const button = e.target.closest('button[data-board]');
  if (!button) return;
  $('#board-filter').value = '';
  applyBoardFilter();
  pickBoard(button.dataset.board);
  $('#detect-matches').hidden = true;
  $('#btn-detect-ble').hidden = true;
  $('#detect-status').textContent = `${state.board?.name ?? 'Board'} is picked. Next, choose what it will be.`;
  $('#role-set').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

async function detectOverUsb() {
  const status = $('#detect-status');
  const btn = $('#btn-detect');
  $('#detect-matches').hidden = true;
  await hangUp();
  let port;
  try {
    port = await MeshPort.request();
  } catch (err) {
    status.textContent = err.name === 'NotFoundError' ? 'No radio was picked.' : err.message;
    return;
  }
  btn.disabled = true;
  status.textContent = 'Talking to the radio…';
  try {
    await port.open();
    showDetection(await detectBoard(port, { onStatus: (text) => { status.textContent = text; } }));
  } catch (err) {
    status.textContent = `Could not open the radio: ${err.message} Close anything else using it, then try again.`;
  } finally {
    await port.close().catch(() => {});
    btn.disabled = false;
  }
}

async function detectOverBle() {
  const status = $('#detect-status');
  const btn = $('#btn-detect-ble');
  $('#detect-matches').hidden = true;
  await hangUp();
  let transport;
  try {
    transport = await BleTransport.request();
  } catch (err) {
    status.textContent = BleTransport.explainRequestError(err, { ...state.cap, ua: navigator.userAgent }) || 'No radio was picked.';
    return;
  }
  btn.disabled = true;
  status.textContent = 'Pairing…';
  try {
    await transport.open();
    const d = await new CompanionClient(transport).deviceQuery({ timeout: 4000 });
    showDetection({ firmware: 'meshcore', name: d.manufacturer, version: d.firmwareVersion, ids: boardsForName(d.manufacturer), usbId: '', chip: '' });
  } catch (err) {
    status.textContent = `The radio didn't say what it is: ${err.message}`;
  } finally {
    await transport.close().catch(() => {});
    btn.disabled = false;
  }
}

// --- the text console ---------------------------------------------------------------

let consoleConfirm = '';        // the risky command waiting for a second press
let consoleBusy = false;
const consoleLines = [];        // commands sent, for the up and down keys
let consoleAt = 0;
const CONSOLE_MAX = 60000;

function consolePrint(text) {
  const out = $('#console-out');
  const stuck = out.scrollHeight - out.scrollTop - out.clientHeight < 40;
  out.textContent = (out.textContent + text).slice(-CONSOLE_MAX);
  if (stuck) out.scrollTop = out.scrollHeight;
}

/** Starts a line of Lasso's own, after whatever the radio last printed. */
function consoleNote(text) {
  const now = $('#console-out').textContent;
  consolePrint(`${now && !now.endsWith('\n') ? '\n' : ''}${text}\n`);
}

function setConsoleLive(live) {
  $('#console-input').disabled = !live;
  $('#btn-console-send').disabled = !live;
  $$('#console-quick button').forEach((b) => { b.disabled = !live; });
  $('#btn-console-reconnect').hidden = live;
}

function openConsole() {
  const repeater = state.kind === 'repeater';
  $('#console-device').textContent = radioSummary();
  $('#console-out').textContent = '';
  $('#console-input').value = '';
  $('#console-warning').hidden = true;
  $('#console-companion-note').hidden = repeater;
  consoleConfirm = '';
  $('#console-quick').replaceChildren(...QUICK[!repeater ? 'companion' : /room/i.test(state.role ?? '') ? 'room' : 'repeater'].map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.dataset.command = c;
    b.textContent = c;
    return b;
  }));
  if (repeater) {
    // The radio echoes what it's sent and prints boot and debug lines of its
    // own, so show its output as it comes instead of only the replies.
    const decoder = new TextDecoder();
    const transport = state.transport;
    transport.onBytes = (chunk) => {
      if (state.step !== STEP.console) return;
      consolePrint(printable(decoder.decode(chunk, { stream: true })));
    };
  }
  consoleCommands = commandsFor({ kind: state.kind, role: state.role, version: state.device?.firmwareVersion, observer: state.observer });
  commandGroup = '';
  $('#command-filter').value = '';
  renderCommands();
  consoleTyped();
  setConsoleLive(true);
  goto(STEP.console);
  $('#console-input').focus();
}

function consoleDropped() {
  if (!state.transport) return; // USB reports a disconnect twice
  state.transport = state.client = null;
  consoleNote('[The radio disconnected. If it is restarting, give it about 10 seconds, then connect again.]');
  setConsoleLive(false);
}

async function sendConsole(preset) {
  const input = $('#console-input');
  const command = (preset ?? input.value).trim();
  if (consoleBusy || !state.client) return;
  const warn = $('#console-warning');
  const problem = commandProblem(command, state.kind) || missingValue(consoleCommands, command);
  if (problem) { warn.textContent = problem; warn.hidden = false; return; }
  const risk = commandWarning(command);
  if (risk && consoleConfirm !== command) {
    consoleConfirm = command;
    warn.textContent = `${risk} Press Send again to run it.`;
    warn.hidden = false;
    return;
  }
  consoleConfirm = '';
  warn.hidden = true;
  // Keep secrets out of the up-arrow history.
  if (redact(command) === command && consoleLines.at(-1) !== command) consoleLines.push(command);
  consoleAt = consoleLines.length;
  if (preset === undefined) { input.value = ''; consoleTyped(); }
  consoleBusy = true;
  $('#btn-console-send').disabled = true;
  const { client, kind } = state;
  const timeout = replyTimeout(command);
  try {
    if (kind === 'repeater') await client.send(command, { timeout });
    else {
      consoleNote(`> ${command}`);
      consoleNote(`  ${printable(await client.runCli(command, { timeout })) || '(empty reply)'}`);
    }
  } catch (err) {
    if (state.client !== client) return; // it dropped, and that is already on screen
    consoleNote(expectsNoReply(command)
      ? '[Sent. This command has no reply.]'
      : `[${/did not (answer|respond)/.test(err.message) ? 'No reply.' : err.message}]`);
  } finally {
    consoleBusy = false;
    $('#btn-console-send').disabled = !state.client;
    if (state.client) input.focus();
  }
}

function consoleHistory(e) {
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  if (!consoleLines.length) return;
  e.preventDefault();
  consoleAt = Math.min(consoleLines.length, Math.max(0, consoleAt + (e.key === 'ArrowUp' ? -1 : 1)));
  e.target.value = consoleLines[consoleAt] ?? '';
  consoleTyped();
}

/** Anything typed cancels a pending warning, and shows help for a command from the list. */
function consoleTyped() {
  consoleConfirm = '';
  $('#console-warning').hidden = true;
  const known = matchCommand(consoleCommands, $('#console-input').value);
  const text = known?.needs ? `This needs MeshCore ${known.needs} or newer.` : known?.hint ?? '';
  $('#console-hint').textContent = text;
  $('#console-hint').hidden = !text;
}

// --- the command list

let consoleCommands = [];   // what this radio understands, grouped
let commandGroup = '';      // the group being shown, '' for all

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function commandButton(c) {
  const b = el('button', { type: 'button', className: `command is-${c.type}`, disabled: Boolean(c.needs) });
  b.dataset.text = c.text;
  b.append(c.text.trim());
  if (c.value) b.append(' ', el('span', { className: 'command-value', textContent: c.value }));
  return b;
}

function renderCommands() {
  const query = $('#command-filter').value;
  // A search looks everywhere, whichever group was open.
  const searching = Boolean(query.trim());
  const shown = searching ? searchCommands(consoleCommands, query) : consoleCommands.filter((g) => !commandGroup || g.name === commandGroup);
  $('#command-groups').replaceChildren(...['', ...consoleCommands.map((g) => g.name)].map((name) => {
    const b = el('button', { type: 'button', textContent: name || 'All' });
    b.dataset.group = name;
    b.setAttribute('aria-pressed', String(!searching && name === commandGroup));
    return b;
  }));
  const list = $('#command-list');
  list.replaceChildren(...shown.map((g) => el(
    'div',
    { className: g.careful ? 'command-group is-careful' : 'command-group' },
    el('h4', { textContent: g.name }),
    el('ul', {}, ...g.items.map((i) => {
      const needs = i.commands.find((c) => c.needs)?.needs;
      const words = el('div', { className: 'command-words' }, el('strong', { textContent: i.title }), el('span', { textContent: i.about }));
      if (needs) words.append(el('small', { textContent: `Needs MeshCore ${needs} or newer` }));
      return el('li', {}, words, el('div', { className: 'command-buttons' }, ...i.commands.map(commandButton)));
    })),
  )));
  if (!shown.length) list.append(el('p', { className: 'muted', textContent: 'Nothing in this list matches. The full reference below may have it.' }));
  list.scrollTop = 0;
}

function onCommandGroup(e) {
  const b = e.target.closest('button[data-group]');
  if (!b) return;
  commandGroup = b.dataset.group;
  $('#command-filter').value = '';
  renderCommands();
  $(`#command-groups button[data-group="${commandGroup}"]`)?.focus();
}

/** Puts a command in the box. Sending it stays with the person. */
function onCommandPick(e) {
  const b = e.target.closest('button[data-text]');
  const input = $('#console-input');
  if (!b || input.disabled) return;
  const c = consoleCommands.flatMap((g) => g.items.flatMap((i) => i.commands)).find((x) => x.text === b.dataset.text);
  input.value = fillFor(c);
  consoleTyped();
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}

async function copyConsole() {
  const btn = $('#btn-console-copy');
  try {
    await navigator.clipboard.writeText(redact($('#console-out').textContent));
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Copy failed';
  }
  setTimeout(() => { btn.textContent = 'Copy log'; }, 1500);
}

// --- the restore path ----------------------------------------------------------

function radioSummary() {
  const what = kindLabel(state.kind, state.role);
  return [state.selfInfo.name || '(no name)', what.replace(/^\w/, (c) => c.toUpperCase()), state.device.manufacturer, state.device.firmwareVersion && `firmware ${state.device.firmwareVersion}`].filter(Boolean).join(' · ');
}

const shortKey = (k) => (k ? `${k.slice(0, 8)}…${k.slice(-4)}` : 'unknown');

function renderRestoreStep() {
  state.restoreFile = null;
  state.restored = false;
  $('#restore-device').textContent = radioSummary();
  $('#restore-file').value = '';
  $('#restore-file').disabled = false;
  $('#restore-summary').hidden = true;
  $('#restore-confirm').hidden = true;
  $('#restore-problem').hidden = true;
  $('#restore-status').textContent = '';
  $('#restore-after').hidden = true;
  $('#restore-ack').checked = false;
  renderRestoreButton();
}

async function onRestoreFile() {
  const input = $('#restore-file');
  const problemBox = $('#restore-problem');
  state.restoreFile = null;
  $('#restore-summary').hidden = true;
  $('#restore-confirm').hidden = true;
  problemBox.hidden = true;
  const file = input.files?.[0];
  if (!file) return;
  let backup;
  try {
    if (file.size > 64 * 1024) throw new Error("That file is too big to be a Lasso backup.");
    backup = parseBackup(await file.text());
  } catch (err) {
    problemBox.textContent = err.message;
    problemBox.hidden = false;
    return;
  }
  const radio = { kind: state.kind, role: state.role, publicKey: state.selfInfo.publicKey ?? '' };
  renderKv($('#restore-kv'), [
    ['In the backup', `${backup.name || '(no name)'} · ${backup.kind ? kindLabel(backup.kind, backup.role) : 'kind not recorded'} · key ${shortKey(backup.publicKey)}`],
    ['On this radio now', `${state.selfInfo.name || '(no name)'} · ${kindLabel(state.kind, state.role)} · key ${shortKey(radio.publicKey)}`],
  ]);
  $('#restore-summary').hidden = false;
  const problem = restoreProblem(backup, radio);
  if (problem) {
    problemBox.textContent = problem;
    problemBox.hidden = false;
    return;
  }
  state.restoreFile = backup;
  // Already this identity: only the name and settings can still be put back.
  backup.same = sameIdentity(backup, radio);
  $('#restore-ack-row').hidden = backup.same;
  $('#restore-same-note').hidden = !backup.same;
  $('#btn-restore').textContent = backup.same ? 'Restore settings' : 'Restore identity';
  $('#restore-current-key').textContent = shortKey(radio.publicKey);
  const nameRow = $('#restore-name-row');
  nameRow.hidden = !backup.name || backup.name === state.selfInfo.name;
  $('#restore-name-text').textContent = backup.name;
  $('#restore-name').checked = true;
  const saved = { ...backup.settings };
  if (state.kind === 'companion') delete saved.ownerInfo; // companions have no owner info
  const summary = settingsSummary(saved);
  $('#restore-settings-row').hidden = !summary;
  $('#restore-settings-text').textContent = summary;
  $('#restore-settings').checked = true;
  $('#restore-ack').checked = false;
  $('#restore-confirm').hidden = false;
  renderRestoreButton();
}

function renderRestoreButton() {
  const btn = $('#btn-restore');
  const f = state.restoreFile;
  const ok = f && (f.same
    ? (!$('#restore-name-row').hidden && $('#restore-name').checked) || (!$('#restore-settings-row').hidden && $('#restore-settings').checked)
    : $('#restore-ack').checked);
  btn.disabled = !ok || state.restored;
  markNext(restoreNext());
}

/**
 * The restore step's next thing: choose the file, tick the "I understand"
 * box, press Restore, then set the radio up (a restore brings back the
 * identity, not channels). Nothing while the file is for other firmware.
 */
function restoreNext() {
  if (state.restored) return '#btn-restore-setup';
  const f = state.restoreFile;
  if (!f) return '#restore-file';
  if (!$('#restore-problem').hidden) return null;
  if (!$('#btn-restore').disabled) return '#btn-restore';
  return f.same ? null : '#restore-ack-row';
}

async function backupBeforeRestore() {
  const status = $('#restore-status');
  status.textContent = 'Reading the current key…';
  try {
    const file = await saveIdentityBackup({ client: state.client, kind: state.kind, role: state.role, name: state.selfInfo.name, device: state.device, selfInfo: state.selfInfo });
    status.textContent = `Saved the current identity as ${file}.`;
  } catch (err) {
    status.textContent = `Could not read the current key: ${err.message}`;
  }
}

/**
 * Companions take the key at once, so the new public key is read back and
 * checked, then the node announces itself. Repeaters and room servers say
 * which public key they will use, which is checked before they reboot.
 */
const doRestore = whileBusy(async () => {
  const backup = state.restoreFile;
  if (!backup) return;
  const status = $('#restore-status');
  const problemBox = $('#restore-problem');
  const btn = $('#btn-restore');
  btn.disabled = true;
  problemBox.hidden = true;
  const wantName = !$('#restore-name-row').hidden && $('#restore-name').checked ? backup.name : '';
  const wantSettings = !$('#restore-settings-row').hidden && $('#restore-settings').checked ? backup.settings : null;
  const settingsDone = [];
  /** Saved radio settings, transmit power, location and owner info, each only if the file had it. */
  const restoreSettings = async (client) => {
    if (!wantSettings) return;
    const s = wantSettings;
    if (s.radio) { await client.setRadio(s.radio); settingsDone.push('radio settings'); }
    if (s.txPowerDbm !== undefined) {
      const max = state.selfInfo.maxTxPower || s.txPowerDbm;
      await client.setTxPower(Math.min(s.txPowerDbm, max));
      settingsDone.push(`${Math.min(s.txPowerDbm, max)} dBm`);
    }
    if (s.location) { await client.setLocation(s.location.lat, s.location.lon); settingsDone.push('location'); }
    if (s.ownerInfo && state.kind !== 'companion' && state.ownerInfo !== null) { await client.setOwnerInfo(s.ownerInfo); settingsDone.push('owner info'); }
  };
  const settingsNote = () => (settingsDone.length ? ` Saved settings put back: ${settingsDone.join(', ')}.` : '');
  let pubAfter = '';
  try {
    if (state.kind === 'companion') {
      status.textContent = backup.same ? 'Restoring settings…' : 'Restoring the key…';
      if (!backup.same) await state.client.importPrivateKey(backup.privateKey);
      if (wantName) await state.client.setName(wantName);
      await restoreSettings(state.client);
      const info = await state.client.appStart();
      state.selfInfo = info;
      if (backup.publicKey && info.publicKey !== backup.publicKey) {
        throw new Error(`the radio now reports key ${shortKey(info.publicKey)}, not the backup's ${shortKey(backup.publicKey)}. Try again, or ask on the Discord.`);
      }
      await state.client.sendFloodAdvert().catch(() => {});
      state.restored = true;
      status.textContent = backup.same
        ? `Done. The identity was already right (key ${shortKey(info.publicKey)}).${settingsNote()}`
        : `Restored. This radio is ${info.name || 'the node'} again, with key ${shortKey(info.publicKey)}, and it has announced itself to the mesh.${settingsNote()} Contacts and messages aren't in a backup, so they come back as the radio hears other nodes.`;
      $('#btn-restore-setup').hidden = false;
    } else {
      status.textContent = backup.same ? 'Restoring settings…' : 'Restoring the key…';
      const pub = backup.same ? state.selfInfo.publicKey : await state.client.setPrivateKey(backup.privateKey);
      pubAfter = pub;
      if (backup.publicKey && pub !== backup.publicKey) {
        throw new Error(`the radio would use key ${shortKey(pub)}, not the backup's ${shortKey(backup.publicKey)}. Nothing changes until it reboots: unplug it now and ask on the Discord.`);
      }
      if (wantName) await state.client.setName(wantName);
      await restoreSettings(state.client);
      state.restored = true;
      await state.client.reboot();
      status.textContent = backup.same
        ? `Done. The identity was already right (key ${shortKey(pub)}); it's restarting.${settingsNote()}`
        : `Restored. It's restarting as key ${shortKey(pub)}${wantName ? `, named ${wantName}` : ''}.${settingsNote()} To change its settings too, reconnect with "already runs MeshCore".`;
      $('#btn-restore-setup').hidden = true;
    }
    // Show the radio as it is now, not as it was before the restore.
    if (state.kind !== 'companion') state.selfInfo = { ...state.selfInfo, publicKey: pubAfter, ...(wantName ? { name: wantName } : {}) };
    $('#restore-device').textContent = radioSummary();
    const rows = $('#restore-kv').querySelectorAll('dd');
    if (rows[1]) rows[1].textContent = `${state.selfInfo.name || '(no name)'} · ${kindLabel(state.kind, state.role)} · key ${shortKey(state.selfInfo.publicKey)}`;
    $('#restore-file').disabled = true;
    $('#restore-confirm').hidden = true;
    $('#restore-after').hidden = false;
    markNext(restoreNext());
  } catch (err) {
    problemBox.textContent = `The restore didn't finish: ${err.message}`;
    problemBox.hidden = false;
    status.textContent = '';
    btn.disabled = false;
  }
});

// --- optional: back up before a fresh install (ESP32) -------------------------

function renderPreBackup() {
  const card = $('#prebackup-card');
  if (!card) return;
  card.hidden = !(state.board?.type === 'esp32' && state.fresh);
  card.open = false;
  $('#prebackup-status').textContent = '';
}

/**
 * Connects over USB just long enough to read the key, then lets go of the
 * port so Flash can pick it. Only reads; the radio is not changed.
 */
const preBackup = whileBusy(async () => {
  const status = $('#prebackup-status');
  const btn = $('#btn-prebackup');
  let port;
  try {
    port = await MeshPort.request();
  } catch (err) {
    status.textContent = err.name === 'NotFoundError' ? 'No radio was picked.' : err.message;
    return;
  }
  btn.disabled = true;
  $('#btn-flash').disabled = true;
  status.textContent = 'Talking to the radio…';
  try {
    await port.open();
    let found;
    try {
      found = await detectWhileBooting(port, () => { status.textContent = 'The radio is still starting up…'; });
    } catch {
      status.textContent = "It didn't answer as a MeshCore radio over USB, so there's no identity to save from here. If it runs Meshtastic or nothing yet, go ahead and flash. A Bluetooth companion only talks over Bluetooth: use Back up a radio on the first screen.";
      return;
    }
    status.textContent = 'Reading the key…';
    const file = await saveIdentityBackup({ client: found.client, kind: found.kind, role: found.role, name: found.selfInfo?.name, device: found.device, selfInfo: found.selfInfo });
    status.textContent = `Saved ${file} to your downloads. Keep it private. Now you can flash.`;
    markNext('#btn-flash');
  } catch (err) {
    status.textContent = `Could not read the key: ${err.message}`;
  } finally {
    await port.close().catch(() => {});
    btn.disabled = false;
    $('#btn-flash').disabled = false;
  }
});

// --- helpers --------------------------------------------------------------

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function setBusy(busy, message = '') {
  $('#connect-busy').hidden = !busy;
  $('#connect-busy-text').textContent = message;
  $$('.connect-button').forEach((b) => { b.disabled = busy; });
}

// --- boot -----------------------------------------------------------------

/** Fills in every element carrying a data-config key, so a fork only edits JSON. */
function renderBranding() {
  const values = {
    'network.name': PROFILE.network.name,
    'network.site': PROFILE.network.site,
    'network.guide': PROFILE.network.guide,
  };
  for (const el of $$('[data-config]')) {
    const value = values[el.dataset.config];
    if (!value) continue;
    if (el instanceof HTMLAnchorElement) el.href = value;
    if (el.dataset.configText !== undefined) el.textContent = value;
  }
}

let PROFILE;
// Created once the config has loaded; null until then and on pages without the field.
let locationPicker = null;
// Loaded by setupScopePicker when config.json names regionScopes.
let scopeData = null;
try {
  PROFILE = await loadProfile();
} catch (err) {
  // Nothing below can run without a valid config, so say so plainly.
  document.querySelector('main').innerHTML =
    `<h1>Configuration problem</h1>
     <div id="connect-error" role="alert">${escapeHtml(err.message)}</div>
     <p class="muted">This is a problem with the site, not your radio.
     <code>config.json</code> failed to load or did not pass validation.</p>`;
  throw err;
}

renderBranding();
renderRegions();

// Channels and rooms, when the config names a directory feed. Loads in the
// background; if it fails the step simply does not appear.
const picker = PROFILE.directory && $('#directory-field')
  ? createDirectoryPicker($('#directory-field'), PROFILE.directory, { onChange: refreshCommands })
  : null;
picker?.load();
renderOfficialCard();

// Repeaters and room servers only, and only without GPS: with GPS on the
// live fix goes out in adverts and a picked point would be overwritten.
locationPicker = $('#location-field')
  ? createLocationPicker($('#location-field'), PROFILE.map, { onChange: refreshCommands })
  : null;
function renderLocationField() {
  locationPicker?.show(state.kind === 'repeater' && locationMode() === 'map');
}

/** The repeater's "Location in adverts" choice, or null for companions. */
function locationMode() {
  if (state.kind !== 'repeater') return null;
  return document.querySelector('input[name="locmode"]:checked')?.value ?? 'keep';
}

/** The console lines each choice sends, mirroring locationSteps in configure.js. */
function locationPreview(mode, loc) {
  if (mode === 'gps') return ['gps on', 'gps advert share'];
  if (mode === 'none') return ['gps off', 'set advert.loc none'];
  if (mode === 'map') {
    return ['gps off', ...(loc ? locationCommands(loc) : ['set lat / set lon <pick a spot on the map>', 'set advert.loc prefs'])];
  }
  return [];
}

/* Only the steps that actually touch hardware are gated. Choosing a board,
   reviewing the firmware, verifying its hash and reading the settings all
   work anywhere, so a phone or Safari can still be used to check what this
   tool would do. A button that cannot possibly work is removed rather than
   greyed out: a disabled control invites clicking and explains nothing. */
// Capability is worked out after the handlers below are wired, so a fault
// here can never leave the page with dead buttons.

$('#board').addEventListener('change', onRadioChoiceChanged);
$('#board-filter').addEventListener('input', applyBoardFilter);
$('#board-filter').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const first = $('#board-matches')?.querySelector('button[data-board]');
  if (first) pickBoard(first.dataset.board);
});
$('#board-matches')?.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-board]');
  if (button) pickBoard(button.dataset.board);
});
$('#board').addEventListener('change', () => renderBoardMatches($('#board-filter').value.trim().toLowerCase()));
$$('input[name="role"], input[name="install"]').forEach((el) => el.addEventListener('change', onRadioChoiceChanged));
$('#version').addEventListener('change', () => {
  state.release = currentReleases().find((r) => (r.id ?? r.tag) === $('#version').value) ?? null;
});
$('#source-options')?.addEventListener('change', (e) => {
  if (e.target?.name !== 'source') return;
  state.sourceId = e.target.value;
  state.asset = null;
  if (state.sourceId !== OFFICIAL_SOURCE) ensureSourceReleases(state.sourceId);
  renderVersions();
  $('#btn-review').disabled = !(state.board && state.roleKey && state.release);
});
$('#btn-review').addEventListener('click', review);
function startExisting() { state.path = 'existing'; state.wipe = false; state.roleKey = state.roleKey || ''; preferConnection(); goto(STEP.connect); }
function startInstall() { state.path = 'install'; state.wipe = false; onRadioChoiceChanged(); goto(STEP.radio); }
$('#btn-start-existing')?.addEventListener('click', startExisting);
$('#btn-start-install')?.addEventListener('click', startInstall);
function startRestore() { state.path = 'restore'; state.wipe = false; state.roleKey = ''; preferConnection(); goto(STEP.connect); }
function startConsole() { state.path = 'console'; state.wipe = false; state.roleKey = ''; preferConnection(); goto(STEP.connect); }
function startBackup() { state.path = 'backup'; state.wipe = false; state.roleKey = ''; preferConnection(); goto(STEP.connect); }
function startWipe() { state.path = 'install'; state.wipe = true; state.wiped = false; onRadioChoiceChanged(); goto(STEP.radio); }
$('#btn-start-wipe')?.addEventListener('click', startWipe);
$('#btn-start-backup')?.addEventListener('click', startBackup);
$('#btn-start-restore')?.addEventListener('click', startRestore);
$('#btn-start-console')?.addEventListener('click', startConsole);
$('#btn-detect')?.addEventListener('click', whileBusy(detectOverUsb));
$('#btn-detect-ble')?.addEventListener('click', whileBusy(detectOverBle));
$('#detect-matches')?.addEventListener('click', onDetectPick);
$('#console-form')?.addEventListener('submit', (e) => { e.preventDefault(); sendConsole(); });
$('#console-input')?.addEventListener('keydown', consoleHistory);
$('#console-input')?.addEventListener('input', consoleTyped);
$('#command-filter')?.addEventListener('input', renderCommands);
$('#command-groups')?.addEventListener('click', onCommandGroup);
$('#command-list')?.addEventListener('click', onCommandPick);
$('#console-quick')?.addEventListener('click', (e) => { const b = e.target.closest('button[data-command]'); if (b) sendConsole(b.dataset.command); });
$('#btn-console-copy')?.addEventListener('click', copyConsole);
$('#btn-console-clear')?.addEventListener('click', () => { $('#console-out').textContent = ''; });
$('#btn-console-finish')?.addEventListener('click', backupFinish);
$('#btn-console-reconnect')?.addEventListener('click', startConsole);
$('#btn-open-console')?.addEventListener('click', () => { if (state.busy) return; state.path = 'console'; openConsole(); });
$('#btn-restore-install')?.addEventListener('click', startInstall);
$('#restore-file')?.addEventListener('change', () => onRestoreFile().finally(() => markNext(restoreNext())));
$('#restore-ack')?.addEventListener('change', renderRestoreButton);
$('#restore-name')?.addEventListener('change', renderRestoreButton);
$('#restore-settings')?.addEventListener('change', renderRestoreButton);
$('#btn-restore-backup-first')?.addEventListener('click', () => backupBeforeRestore());
$('#btn-restore')?.addEventListener('click', () => doRestore());
$('#btn-restore-setup')?.addEventListener('click', backupThenSetup);
$('#btn-restore-finish')?.addEventListener('click', backupFinish);
$('#btn-backup-only')?.addEventListener('click', backupOnly);
$('#btn-backup-finish')?.addEventListener('click', backupFinish);
$('#btn-backup-setup')?.addEventListener('click', backupThenSetup);
$('#btn-prebackup')?.addEventListener('click', preBackup);
$('#reset-confirm')?.addEventListener('input', (e) => { $('#btn-reset').disabled = !resetConfirmed(e.target.value); });
$('#btn-reset')?.addEventListener('click', whileBusy(doReset));
$('#btn-start-over')?.addEventListener('click', () => {
  if (state.busy) return;
  // A reload is the cleanest restart: every choice, download and radio
  // connection goes, and the page opens on the first question.
  window.location.href = `${location.pathname}${location.search}#/${SLUG.start}`;
  window.location.reload();
});
$('#btn-skip-flash').addEventListener('click', startExisting);
$('#btn-goto-flash').addEventListener('click', startInstall);
$('#btn-download').addEventListener('click', downloadAndVerify);
$('#btn-review-back').addEventListener('click', () => goto(STEP.radio));
$('#btn-flash-go').addEventListener('click', showFlashStep);
$('#btn-dfu').addEventListener('click', () => enterDfu('flash'));
$('#btn-otafix-dfu').addEventListener('click', () => enterDfu('otafix'));
// Opening the OTAFIX card makes its first button the next thing to press;
// folding it hands the ring back to Flash.
$('#otafix-card').addEventListener('toggle', (e) => {
  if (state.step !== STEP.flash) return;
  markNext(e.target.open ? '#btn-otafix-dfu' : '#btn-flash');
});
$('#btn-flash').addEventListener('click', whileBusy(flash));
$('#btn-otafix')?.addEventListener('click', whileBusy(installOtafix));
$('#btn-flash-continue').addEventListener('click', () => { preferConnection(); goto(STEP.connect); });
$('#btn-serial').addEventListener('click', connectSerial);
$('#btn-ble').addEventListener('click', connectBle);
$('#btn-apply').addEventListener('click', whileBusy(apply));
$('#btn-backup-key')?.addEventListener('click', backupKey);
$('#progress-retry').addEventListener('click', () => {
  $('#progress-list').hidden = true;
  $('#progress-error').hidden = true;
  $('#progress-retry').hidden = true;
  $('#btn-apply').disabled = false;
  markNext('#btn-apply');
});
$('#btn-restart').addEventListener('click', () => {
  window.location.href = `${location.pathname}${location.search}#/${SLUG.start}`;
  window.location.reload();
});
$('#node-name').addEventListener('input', () => { $('#name-error').hidden = true; refreshCommands(); });
$('#gps-enabled').addEventListener('change', refreshCommands);
document.querySelectorAll('input[name="locmode"]').forEach((r) => r.addEventListener('change', () => {
  $('#location-error').hidden = true;
  renderLocationField();
  refreshCommands();
  // The map opens below the four options, often under the fold: bring it
  // up and glow it once so it's clear where to click.
  if (r.value === 'map' && r.checked) {
    const field = $('#location-field');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => field.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' }));
    field.classList.remove('is-arriving');
    void field.offsetWidth; // restart the animation if it's picked again
    field.classList.add('is-arriving');
  }
}));
$('#regions-enabled').addEventListener('change', refreshCommands);
$('#admin-password')?.addEventListener('input', refreshCommands);
$('#owner-info')?.addEventListener('input', () => { renderOwnerCount(); refreshCommands(); });
document.querySelectorAll('[data-owner-template]').forEach((b) => b.addEventListener('click', () => addOwnerSuggestion(b.dataset.ownerTemplate)));
for (const id of ['#observer-ssid', '#observer-password', '#observer-region']) {
  $(id)?.addEventListener('input', refreshCommands);
  $(id)?.addEventListener('change', refreshCommands);
}
$('#observer-enabled')?.addEventListener('change', () => {
  $('#observer-inputs').hidden = !$('#observer-enabled').checked;
  refreshCommands();
});
document.querySelectorAll('input[name="observer-slot"]').forEach((r) => r.addEventListener('change', refreshCommands));

$('#btn-review').disabled = true;
window.addEventListener('hashchange', onRoute);
onRoute();   // honour a deep link, or fall back to the first step

try {
  state.cap = await detect();
  applyCapability(state.cap);
  try {
    if (state.cap.canBle && navigator.bluetooth?.getAvailability) state.bleAdapter = await navigator.bluetooth.getAvailability();
  } catch { /* unknown counts as available */ }
  updateBleNotes();
} catch (err) {
  // Worst case the browser warning stays as the markup left it, which errs
  // towards telling someone their browser cannot do this. The wizard itself
  // is already wired and works.
  console.error('capability check failed', err);
}

// The catalogue and releases load after the page is usable; the connect
// path never depends on them.
try {
  const [catalogue, releases, bootloaders] = await Promise.all([loadBoards(), loadReleases(), loadBootloaders()]);
  state.catalogue = catalogue;
  state.bootloaders = bootloaders;
  state.releases = releases.releases;
  state.releasesSource = releases.source;
  state.releasesNote = releases.fetchedAt ? `List fetched from GitHub ${stamp(releases.fetchedAt)}; it refreshes hourly.` : '';
  renderBoards();
  applyBoardFilter();
  onRadioChoiceChanged();
} catch (err) {
  showProblem($('#catalogue-error'), {
    message: `The firmware list could not be loaded: ${err.message}`,
    hints: ['You can still flash at flasher.meshcore.io and come back to configure, or skip straight to connecting.'],
  });
  $('#board').disabled = true;
}

// ---- County scope picker ---------------------------------------------------


function renderScopeResult() {
  const out = $('#scope-result');
  const fips = $('#scope-county').value;
  out.replaceChildren();
  out.hidden = !fips;
  if (fips) {
    const r = scopesForCounty(scopeData, fips);
    const head = document.createElement('p');
    head.className = 'scope-head';
    head.innerHTML = '<span class="scope-label">Scopes for</span> ';
    head.append(Object.assign(document.createElement('strong'), { textContent: `${r.county.name} County` }),
      ` \u2192 ${r.local.label}`);
    // Broadest first, the county's own scope last and highlighted.
    const chips = document.createElement('ul');
    chips.className = 'scope-chips';
    chips.setAttribute('aria-label', 'Scopes this repeater will carry');
    for (const s of r.carried) {
      const li = document.createElement('li');
      const code = document.createElement('code');
      code.textContent = s.name;
      if (s.name === r.local.name) li.className = 'is-local';
      li.append(code);
      chips.append(li);
    }
    out.append(head, chips);
    const notes = [];
    if (r.crossesRegions) notes.push(`This county is in ${r.region.label} but on the edge of ${r.metro.label}, so it carries both.`);
    if (needsAllowFlood(state.device?.firmwareVersion)) notes.push(`Firmware ${state.device.firmwareVersion} also gets region allowf for each scope.`);
    if (notes.length) out.append(Object.assign(document.createElement('p'), { className: 'scope-note', textContent: notes.join(' ') }));
  }
  refreshCommands();
}

async function setupScopePicker() {
  if (!PROFILE.regionScopes || !$('#scope-field')) return;
  try {
    scopeData = await loadScopeData(PROFILE.regionScopes.url);
  } catch (err) {
    console.warn(err.message);
    scopeData = null;
    return;
  }
  const select = $('#scope-county');
  for (const c of scopeData.counties) {
    const opt = document.createElement('option');
    opt.value = c.fips;
    opt.textContent = c.name;
    select.append(opt);
  }
  const hint = $('#scope-hint');
  hint.replaceChildren(
    'Pick the county this repeater is in to add its scopes from ',
    scopeData.proposal ? link(scopeData.proposal, 'Comchan\u2019s draft proposal') : 'Comchan\u2019s draft proposal',
    '. Scopes decide which scoped traffic it forwards. This only adds scopes: it never removes one, and unscoped traffic (*) keeps working. Names may still change while the proposal is a draft.',
  );
  select.addEventListener('change', renderScopeResult);
  renderRegionField(state.kind);
}

setupScopePicker();
