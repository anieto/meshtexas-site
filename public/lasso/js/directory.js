/**
 * Channels and room servers offered on the configure step, from a network's
 * directory feed (config.json `directory.url`; MeshTexas serves /api/directory).
 *
 * Feed shape, version 1:
 *   { version: 1, statewide: "TX",
 *     regions: [{ code, name,
 *                 channels: [{ name: "#meshtexas", description }],
 *                 rooms:    [{ name, description, publicKey, guestPassword }] }] }
 *
 * Everything here is pure apart from loadDirectory(), so the slot planning
 * that decides what gets written to a radio is tested without one.
 */

// Hashtag channel names as MeshCore apps accept them. The key is derived from
// the exact string, so "#MeshTexas" and "#meshtexas" are different channels:
// the directory publishes lowercase and this refuses anything else.
const CHANNEL_NAME = /^#[a-z0-9][a-z0-9_-]*$/;
const KEY_HEX = /^[0-9a-f]{64}$/;
const MAX_NAME_BYTES = 31;

const bytes = (s) => new TextEncoder().encode(s).length;
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * The 128-bit secret of a hashtag channel: the first 16 bytes of
 * SHA-256(name), the same derivation the MeshCore apps use.
 */
export async function hashtagSecret(name) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name));
  return toHex(digest).slice(0, 32);
}

/**
 * Checks a feed and drops anything this tool could not write correctly,
 * rather than trusting it: a bad entry is skipped and named, never sent.
 * Returns { regions, statewide, dropped }.
 */
export function validateDirectory(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.regions)) {
    throw new Error('The channel directory is not in the expected format.');
  }
  const dropped = [];
  const regions = raw.regions.map((r) => ({
    code: String(r.code ?? ''),
    name: String(r.name ?? r.code ?? ''),
    channels: (r.channels ?? []).filter((c) => {
      const ok = typeof c?.name === 'string' && CHANNEL_NAME.test(c.name) && bytes(c.name) <= MAX_NAME_BYTES;
      if (!ok) dropped.push(String(c?.name));
      return ok;
    }).map((c) => ({ name: c.name, description: String(c.description ?? '') })),
    rooms: (r.rooms ?? []).filter((m) => {
      const ok = typeof m?.name === 'string' && m.name.trim() && bytes(m.name) <= MAX_NAME_BYTES
        && typeof m.publicKey === 'string' && KEY_HEX.test(m.publicKey.toLowerCase());
      if (!ok) dropped.push(String(m?.name));
      return ok;
    }).map((m) => ({
      name: m.name,
      description: String(m.description ?? ''),
      publicKey: m.publicKey.toLowerCase(),
      guestPassword: m.guestPassword ? String(m.guestPassword) : null,
    })),
  }));
  return { regions, statewide: String(raw.statewide ?? ''), dropped };
}

export async function loadDirectory(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Could not load the channel directory (HTTP ${response.status}).`);
  return validateDirectory(await response.json());
}

/**
 * What to tick by default: statewide entries and the chosen region's.
 * Everything else is offered unticked.
 */
export function defaultSelection(directory, regionCode) {
  const picked = new Set();
  for (const r of directory.regions) {
    if (r.code !== directory.statewide && r.code !== regionCode) continue;
    for (const c of r.channels) picked.add(`channel:${c.name}`);
    for (const m of r.rooms) picked.add(`room:${m.publicKey}`);
  }
  return picked;
}

/**
 * Decides which slot each wanted channel goes in, given the radio's current
 * slots (from CompanionClient.listChannels) and each channel's secret.
 *
 * A channel is already present only if a slot holds its key; the key is what
 * decides who you hear. A slot with the same name but another key (typically
 * "#MeshTexas" typed by hand) is the wrong channel: it is left alone and
 * named in `clash`, and the right one is added beside it. New channels only
 * ever go into empty slots, in order; nothing the owner set up is
 * overwritten. Channels that do not fit are reported, not forced.
 *
 * Returns [{ name, secret, action: 'add' | 'present' | 'full', index, clash }].
 */
export function planChannels(slots, wanted) {
  const free = slots.filter((s) => s.empty).map((s) => s.index);
  return wanted.map(({ name, secret }) => {
    const present = slots.find((s) => !s.empty && s.secret === secret);
    if (present) return { name, secret, action: 'present', index: present.index, clash: null };
    const sameName = slots.find((s) => !s.empty && s.name.toLowerCase() === name.toLowerCase());
    const clash = sameName ? sameName.index : null;
    if (!free.length) return { name, secret, action: 'full', index: -1, clash };
    return { name, secret, action: 'add', index: free.shift(), clash };
  });
}
