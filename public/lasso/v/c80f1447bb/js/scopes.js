import { meshcoreVersion } from './version.js';
// Region scopes picked by county, following Comchan's Texas proposal
// (https://comchan.net/region-scopes/, data used with permission).
//
// A repeater forwards scoped traffic only for names it carries exactly, and
// firmware never looks at a region's parent, so every repeater gets its whole
// chain: the scopes carried everywhere, its county's region, and, if the
// county belongs to a metro, that metro's full ancestry. A metro's edge county
// can sit in a neighbouring region; it then carries both.
//
// Additive only: nothing here removes a region or touches `*` or the default
// region. Firmware 1.14.x and older needs `region allowf` after each put.

const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export class ScopeDataError extends Error {}

/** Checks the data file's shape; throws ScopeDataError on anything off. */
export function validateScopeData(raw) {
  if (!raw || typeof raw !== 'object') throw new ScopeDataError('region scopes: not an object');
  const { scopes, counties, carriedEverywhere } = raw;
  if (!Array.isArray(scopes) || !scopes.length) throw new ScopeDataError('region scopes: scopes must be a non-empty array');
  const byName = new Map();
  for (const [i, s] of scopes.entries()) {
    if (typeof s?.name !== 'string' || !NAME.test(s.name)) throw new ScopeDataError(`region scopes: scopes[${i}].name is not a valid region name`);
    if (byName.has(s.name)) throw new ScopeDataError(`region scopes: ${s.name} is listed twice`);
    // Parents come first, so walking up can never loop.
    if (s.parent !== undefined && !byName.has(s.parent)) throw new ScopeDataError(`region scopes: ${s.name}'s parent ${s.parent} must be listed before it`);
    byName.set(s.name, s);
  }
  if (!Array.isArray(carriedEverywhere)) throw new ScopeDataError('region scopes: carriedEverywhere must be an array');
  for (const n of carriedEverywhere) if (!byName.has(n)) throw new ScopeDataError(`region scopes: carriedEverywhere names unknown scope ${n}`);
  if (!counties || typeof counties !== 'object') throw new ScopeDataError('region scopes: counties must be an object');
  const names = new Set();
  for (const [fips, c] of Object.entries(counties)) {
    if (typeof c?.name !== 'string' || !c.name) throw new ScopeDataError(`region scopes: county ${fips} has no name`);
    if (!byName.has(`us-tx-${c.region}`)) throw new ScopeDataError(`region scopes: county ${c.name} has unknown region ${c.region}`);
    names.add(c.name);
  }
  for (const s of scopes) {
    for (const c of [...(s.counties ?? []), ...(s.edgeCounties ?? [])]) {
      if (!names.has(c)) throw new ScopeDataError(`region scopes: ${s.name} lists unknown county ${c}`);
    }
  }
  return {
    proposal: typeof raw.proposal === 'string' ? raw.proposal : '',
    configurator: typeof raw.configurator === 'string' ? raw.configurator : '',
    status: typeof raw.status === 'string' ? raw.status : '',
    carriedEverywhere,
    scopes,
    byName,
    counties: Object.entries(counties)
      .map(([fips, c]) => ({ fips, name: c.name, region: c.region }))
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function loadScopeData(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new ScopeDataError(`region scopes: ${url} answered ${response.status}`);
  return validateScopeData(await response.json());
}

function chain(data, name) {
  const scope = data.byName.get(name);
  if (!scope) throw new ScopeDataError(`unknown region scope ${name}`);
  return scope.parent ? [...chain(data, scope.parent), scope] : [scope];
}

/**
 * The scopes a repeater in this county carries, in `region put` order
 * (every parent before its children), plus what the screen explains.
 */
export function scopesForCounty(data, fips) {
  const county = data.counties.find((c) => c.fips === fips);
  if (!county) throw new ScopeDataError(`unknown county ${fips}`);
  const region = data.byName.get(`us-tx-${county.region}`);
  const metro = data.scopes.find((s) => s.counties?.includes(county.name) || s.edgeCounties?.includes(county.name)) ?? null;
  const carried = new Map();
  for (const top of [...data.carriedEverywhere, region.name, ...(metro ? [metro.name] : [])]) {
    for (const s of chain(data, top)) carried.set(s.name, s);
  }
  return {
    county,
    region,
    metro,
    crossesRegions: Boolean(metro) && !chain(data, metro.name).includes(region),
    carried: [...carried.values()].map((s) => (s.parent ? { name: s.name, parent: s.parent } : { name: s.name })),
    local: metro ?? region,
  };
}

/** Firmware before 1.15.0 needs `region allowf` after each put. Unknown means current. */
export function needsAllowFlood(firmwareVersion) {
  const m = String(meshcoreVersion(firmwareVersion) ?? '').match(/(\d+)\.(\d+)/);
  if (!m) return false;
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return major < 1 || (major === 1 && minor < 15);
}
