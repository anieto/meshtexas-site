// Channel & room directory: validation, row mapping and the public formats
// (/api/directory and /data/known-channels.json). Used by the public and admin
// Functions so every path applies the same rules.

import { observerRegions } from '../../src/data/observer-regions.mjs';

export const STATEWIDE = 'TX';

// Production hostnames. Anything else is a preview: preview D1, Turnstile test
// keys, no email.
const PRODUCTION_HOSTS = new Set(['meshtexas.org', 'www.meshtexas.org', 'meshtexas.net']);
export const isProductionHost = (hostname) => PRODUCTION_HOSTS.has(hostname);
export const REGION_NAMES = Object.fromEntries([
  [STATEWIDE, 'Statewide'],
  ...observerRegions.map((r) => [r.code, r.name]),
]);

export const LIMITS = {
  name: 31,          // MeshCore names and channel names: 32-byte buffers
  description: 200,
  password: 15,      // room server passwords: 16-byte buffer in MeshCore
  note: 500,
};

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json;charset=UTF-8', ...headers },
  });
}

const byteLength = (s) => new TextEncoder().encode(s).length;
const clean = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');

export function normalizeRegion(value) {
  const code = clean(value).toUpperCase();
  return Object.hasOwn(REGION_NAMES, code) ? code : null;
}

// Hashtag channel keys are SHA-256 of the exact name, so "#MeshTexas" and
// "#meshtexas" are different channels. The directory only lists lowercase names.
export function normalizeChannelName(value) {
  let name = clean(value).toLowerCase().replace(/\s+/g, '');
  if (!name) return null;
  if (!name.startsWith('#')) name = '#' + name;
  if (!/^#[a-z0-9][a-z0-9_-]*$/.test(name) || byteLength(name) > LIMITS.name) return null;
  return name;
}

export function normalizePublicKey(value) {
  const key = clean(value).toLowerCase();
  return /^[0-9a-f]{64}$/.test(key) ? key : null;
}

// Validates an entry from the admin form. Returns { entry } or { error }.
export function validateEntry(body) {
  const kind = body.kind === 'room' ? 'room' : body.kind === 'channel' ? 'channel' : null;
  if (!kind) return { error: 'Choose channel or room.' };
  const region = normalizeRegion(body.region);
  if (!region) return { error: 'Choose a listed region (or statewide).' };
  const description = clean(body.description);
  if (byteLength(description) > LIMITS.description) {
    return { error: `Keep the description under ${LIMITS.description} characters.` };
  }
  const status = body.status === 'hidden' ? 'hidden' : 'listed';
  const sortOrder = Number.isInteger(Number(body.sortOrder)) ? Number(body.sortOrder) : 0;

  if (kind === 'channel') {
    const name = normalizeChannelName(body.name);
    if (!name) {
      return { error: 'Channel names are letters, numbers, - and _ after the #, up to 31 characters.' };
    }
    return { entry: { kind, name, region, description, publicKey: null, guestPassword: null, status, sortOrder } };
  }

  const name = clean(body.name);
  if (!name || byteLength(name) > LIMITS.name) return { error: 'Room names are 1–31 characters.' };
  const publicKey = normalizePublicKey(body.publicKey);
  if (!publicKey) return { error: 'A room needs its 64-character public key.' };
  const guestPassword = clean(body.guestPassword) || null;
  if (guestPassword && byteLength(guestPassword) > LIMITS.password) {
    return { error: `Room passwords are at most ${LIMITS.password} characters.` };
  }
  return { entry: { kind, name, region, description, publicKey, guestPassword, status, sortOrder } };
}

export function rowToEntry(row) {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    region: row.region,
    regionName: REGION_NAMES[row.region] || row.region,
    description: row.description,
    publicKey: row.public_key,
    guestPassword: row.guest_password,
    status: row.status,
    sortOrder: row.sort_order,
    lastActiveAt: row.last_active_at,
    lastCheckedAt: row.last_checked_at,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

export async function listedEntries(db) {
  const { results } = await db
    .prepare(
      `SELECT * FROM directory_entries WHERE status = 'listed'
       ORDER BY CASE region WHEN 'TX' THEN 0 ELSE 1 END, region, kind, sort_order, name`,
    )
    .all();
  return results;
}

// Public shape: what /channels and Lasso need. Guest passwords are only here
// because their owners agreed to publish them.
export function publicDirectory(rows) {
  const regions = {};
  for (const row of rows) {
    const r = (regions[row.region] ||= {
      code: row.region,
      name: REGION_NAMES[row.region] || row.region,
      channels: [],
      rooms: [],
    });
    if (row.kind === 'channel') {
      r.channels.push({ id: row.id, name: row.name, description: row.description });
    } else {
      r.rooms.push({
        id: row.id,
        name: row.name,
        description: row.description,
        publicKey: row.public_key,
        guestPassword: row.guest_password || null,
        addLink: `meshcore://contact/add?name=${encodeURIComponent(row.name)}&public_key=${row.public_key}&type=3`,
      });
    }
  }
  const ordered = Object.values(regions).sort((a, b) =>
    a.code === STATEWIDE ? -1 : b.code === STATEWIDE ? 1 : a.name.localeCompare(b.name),
  );
  return { version: 1, statewide: STATEWIDE, regions: ordered };
}

// The long-standing known-channels.json format, read by the MeshTexas analyzer
// (CoreScope knownChannelsUrl). Keep it exactly this shape.
export function knownChannels(rows) {
  const countryNames = { all: 'All regions' };
  const countries = {};
  let newest = '';
  for (const row of rows) {
    if (row.kind !== 'channel') continue;
    const key = row.region === STATEWIDE ? 'all' : row.region.toLowerCase();
    if (key !== 'all') countryNames[key] = REGION_NAMES[row.region] || row.region;
    (countries[key] ||= []).push({ channel: row.name, description: row.description });
    const stamp = row.updated_at || row.created_at || '';
    if (stamp > newest) newest = stamp;
  }
  return {
    generated_at: (newest || new Date().toISOString()).slice(0, 10),
    license: 'CC BY-SA 4.0',
    countryNames,
    countries,
  };
}
