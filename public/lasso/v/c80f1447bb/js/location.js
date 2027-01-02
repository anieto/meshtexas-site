/**
 * A repeater or room server's advertised position: parsing what people paste
 * from a maps app, rounding it, sanity checks, and the console lines that set
 * it. Pure functions, so the map UI and the tests share one source of truth.
 *
 * The firmware stores lat/lon as floats and puts them in every advert, where
 * public maps pick them up. "set advert.loc prefs" makes adverts carry these
 * saved values rather than a live GPS fix or nothing; its documented default
 * is prefs, but a fresh radio can start at none, so it is always sent.
 */

/** Three decimal places is about 110 m north-south: fine for a coverage map, vague for a house. */
export const ROUNDED_DECIMALS = 3;
/** Six places (about 10 cm) is already more than any radio's position is worth. */
export const EXACT_DECIMALS = 6;

const NUMBER = String.raw`[-+]?\d+(?:\.\d+)?`;

/**
 * Accepts "29.4241, -98.4936", "29.4241 -98.4936" or "29.4241,-98.4936",
 * which covers what Google Maps, Apple Maps and OpenStreetMap copy.
 * Returns { lat, lon } or { error }.
 */
export function parseLatLon(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return { error: '' };
  const m = trimmed.match(new RegExp(`^(${NUMBER})\\s*[,\\s]\\s*(${NUMBER})$`));
  if (!m) return { error: 'Enter latitude and longitude as two numbers, like 30.2672, -97.7431.' };
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (lat < -90 || lat > 90) return { error: 'Latitude has to be between -90 and 90. Are the two numbers swapped?' };
  if (lon < -180 || lon > 180) return { error: 'Longitude has to be between -180 and 180.' };
  if (lat === 0 && lon === 0) return { error: '0, 0 is in the ocean off Africa; it means "no location" to the radio.' };
  return { lat, lon };
}

export function roundLatLon({ lat, lon }, decimals) {
  const f = 10 ** decimals;
  return { lat: Math.round(lat * f) / f, lon: Math.round(lon * f) / f };
}

/** Plain decimal text: no exponent, no trailing zeros. */
export function formatCoord(value, decimals = EXACT_DECIMALS) {
  return Number(value.toFixed(decimals)).toString();
}

export function formatLatLon(loc, decimals = EXACT_DECIMALS) {
  return `${formatCoord(loc.lat, decimals)}, ${formatCoord(loc.lon, decimals)}`;
}

/**
 * A warning (not an error) when a point falls outside the config's map
 * bounds, with the usual cause named: a dropped minus sign on longitude.
 * bounds is [[south, west], [north, east]]; no bounds means no check.
 */
export function locationWarning({ lat, lon }, bounds) {
  if (!bounds) return '';
  const [[s, w], [n, e]] = bounds;
  if (lat >= s && lat <= n && lon >= w && lon <= e) return '';
  if (lon > 0 && -lon >= w && -lon <= e && lat >= s && lat <= n) {
    return 'That longitude is positive, which is the other side of the world. Places in Texas have a minus sign.';
  }
  return 'That point is outside the area this network covers. Double-check it before applying.';
}

/** The console lines, in order, for the preview and for the plan. */
export function locationCommands(loc) {
  return [`set lat ${formatCoord(loc.lat)}`, `set lon ${formatCoord(loc.lon)}`, 'set advert.loc prefs'];
}
