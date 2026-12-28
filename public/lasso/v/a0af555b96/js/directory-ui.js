/**
 * The channels-and-rooms picker on the companion configure step.
 *
 * Built into an empty container (#directory-field) so the page markup stays a
 * single hook. Statewide entries and the chosen region's start ticked; every
 * other region is listed, unticked, behind a disclosure. Nothing is written
 * here: the configure step asks for the selection when the button is pressed.
 */

import { loadDirectory, defaultSelection, hashtagSecret } from './directory.js';
import { REGION_KEY } from './paths.js';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') node.className = v;
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) node.append(c);
  return node;
}

function savedRegion() {
  const param = new URLSearchParams(location.search).get('region');
  if (param) return param.toUpperCase();
  try { return localStorage.getItem(REGION_KEY) ?? ''; } catch { return ''; }
}

export function createDirectoryPicker(root, { url, browseUrl, suggestUrl }, { onChange = () => {} } = {}) {
  let directory = null;
  let region = savedRegion();
  let picked = new Set();
  let active = false;

  const keyOf = (kind, item) => (kind === 'channel' ? `channel:${item.name}` : `room:${item.publicKey}`);

  function item(kind, entry) {
    const key = keyOf(kind, entry);
    const box = el('input', { type: 'checkbox', checked: picked.has(key) });
    box.addEventListener('change', () => {
      if (box.checked) picked.add(key); else picked.delete(key);
      updateCounts();
      onChange();
    });
    const what = kind === 'room'
      ? `Room server${entry.guestPassword ? ' · guest password given' : ' · open'}`
      : '';
    return el('label', { class: 'dir-item' }, box, ' ',
      el('span', {},
        el('strong', {}, entry.name),
        what ? el('small', { class: 'dir-kind' }, ' ', what) : null,
        entry.description ? el('small', { class: 'dir-desc' }, entry.description) : null));
  }

  // "See the full list · Suggest one", opening in a new tab so the radio stays connected.
  function moreLinks() {
    const link = (href, text) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
    const parts = [];
    if (browseUrl) parts.push(link(browseUrl, 'See the full list of channels and rooms'));
    if (browseUrl && suggestUrl) parts.push(' \u00b7 ');
    if (suggestUrl) parts.push(link(suggestUrl, 'Suggest one'));
    return el('p', { class: 'hint dir-more' }, ...parts);
  }

  function group(r, title = r.name) {
    const items = [...r.channels.map((c) => item('channel', c)), ...r.rooms.map((m) => item('room', m))];
    if (!items.length) return null;
    return el('div', { class: 'dir-group' }, el('h4', {}, title), ...items);
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const ticked = (r) => r.channels.filter((c) => picked.has(keyOf('channel', c))).length
    + r.rooms.filter((m) => picked.has(keyOf('room', m))).length;

  /**
   * Another region, folded to one line: its name, what it has, and how many
   * of its entries are ticked, so nothing picked hides inside a closed fold.
   */
  function foldedGroup(r) {
    const items = [...r.channels.map((c) => item('channel', c)), ...r.rooms.map((m) => item('room', m))];
    if (!items.length) return null;
    const has = [r.channels.length && plural(r.channels.length, 'channel'), r.rooms.length && plural(r.rooms.length, 'room')]
      .filter(Boolean).join(', ');
    const count = el('span', { class: 'dir-ticked', 'data-region': r.code });
    const fold = el('details', { class: 'dir-region' },
      el('summary', {}, el('strong', {}, `${r.name} (${r.code})`), ' ', el('span', { class: 'muted' }, has), count),
      ...items);
    fold._region = r;
    return fold;
  }

  function updateCounts() {
    for (const fold of root.querySelectorAll('details.dir-region')) {
      const n = ticked(fold._region);
      fold.querySelector('.dir-ticked').textContent = n ? ` · ${n} picked` : '';
    }
  }

  function render() {
    root.replaceChildren();
    if (!directory) return;
    const regions = directory.regions.filter((r) => r.code !== directory.statewide);
    const select = el('select', { id: 'directory-region' },
      el('option', { value: '' }, 'Choose your region'),
      ...regions.map((r) => el('option', { value: r.code, selected: r.code === region }, `${r.name} (${r.code})`)));
    select.addEventListener('change', () => {
      region = select.value;
      try { localStorage.setItem(REGION_KEY, region); } catch { /* private mode */ }
      picked = defaultSelection(directory, region);
      render();
      onChange();
    });

    const statewide = directory.regions.find((r) => r.code === directory.statewide);
    const mine = regions.find((r) => r.code === region);
    const others = regions.filter((r) => r !== mine).map((r) => foldedGroup(r)).filter(Boolean);

    // append() writes a null as the text "null", so drop the empty parts.
    root.append(...[
      el('legend', {}, 'Channels and rooms'),
      el('p', { class: 'field' }, el('label', { for: 'directory-region' }, 'Your region'), select),
      statewide ? group(statewide, 'Statewide') : null,
      mine ? (group(mine) ?? el('p', { class: 'muted' }, `Nothing is listed for ${mine.name} yet.`)) : null,
      others.length
        ? el('details', { class: 'dir-others' },
          el('summary', {}, `Channels and rooms in other regions (${others.length})`), ...others)
        : null,
      el('p', { class: 'hint' },
        'Channels only go into empty slots, so anything already on your radio stays. '
        + 'Rooms are saved as contacts; log in from the app afterwards.'),
      browseUrl || suggestUrl ? moreLinks() : null,
    ].filter(Boolean));
    updateCounts();
  }

  return {
    async load() {
      try {
        directory = await loadDirectory(url);
        picked = defaultSelection(directory, region);
        if (active) { render(); root.hidden = false; }
      } catch (err) {
        console.error('directory', err);
        directory = null;
      }
    },
    /** Shown only for companion firmware; repeaters do not hold channels. */
    show(on) {
      active = on;
      root.hidden = !(on && directory);
      if (!root.hidden) render();
    },
    channels() {
      if (!active || !directory) return [];
      const seen = new Set();
      return directory.regions.flatMap((r) => r.channels)
        .filter((c) => picked.has(`channel:${c.name}`) && !seen.has(c.name) && seen.add(c.name));
    },
    rooms() {
      if (!active || !directory) return [];
      const seen = new Set();
      return directory.regions.flatMap((r) => r.rooms)
        .filter((m) => picked.has(`room:${m.publicKey}`) && !seen.has(m.publicKey) && seen.add(m.publicKey));
    },
    /** With each channel's secret, ready for planCompanion. */
    async channelsWithSecrets() {
      return Promise.all(this.channels().map(async (c) => ({ name: c.name, secret: await hashtagSecret(c.name) })));
    },
    previewLines() {
      return [
        ...this.channels().map((c) => `channel       ${c.name}`),
        ...this.rooms().map((m) => `room          ${m.name}`),
      ];
    },
  };
}
