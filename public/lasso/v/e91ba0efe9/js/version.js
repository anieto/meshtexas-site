/**
 * Firmware version strings, including projects that don't number their
 * builds the way MeshCore does.
 *
 * IoTThinks' PowerSaving firmware reports "PowerSaving19.1227": its own
 * release number and a build date. Which commands the radio understands
 * depends on the MeshCore release underneath, so anything that compares
 * versions goes through meshcoreVersion() first.
 */

/** The newest MeshCore release each PowerSaving series contains (checked against its git history). */
const POWERSAVING_BASE = { 15: 'v1.15.0', 16: 'v1.16.0', 17: 'v1.17.1', 18: 'v1.18.0', 19: 'v1.19.0' };
const SERIES = Object.keys(POWERSAVING_BASE).map(Number);

const powerSavingSeries = (v) => {
  const m = /PowerSaving[\s-]*v?(\d+)/i.exec(String(v ?? ''));
  return m ? Number(m[1]) : null;
};

/** The MeshCore release a PowerSaving version is built on, or null if it isn't one we've checked. */
export function powerSavingBase(version) {
  return POWERSAVING_BASE[powerSavingSeries(version)] ?? null;
}

/**
 * The MeshCore version to compare against. Stock versions come back as they
 * are. A PowerSaving series newer than the table counts as the newest known
 * base; an older one counts as 1.14, the last that needs the legacy region
 * commands, which newer firmware accepts too.
 */
export function meshcoreVersion(version) {
  const series = powerSavingSeries(version);
  if (series === null) return version;
  if (POWERSAVING_BASE[series]) return POWERSAVING_BASE[series];
  return series > Math.max(...SERIES) ? POWERSAVING_BASE[Math.max(...SERIES)] : 'v1.14.0';
}

/** The version out of a "ver" reply: "v1.19.0 (Build: ...)" or "PowerSaving19.1227 (Build: ...)". */
export function versionFromReply(reply) {
  const text = String(reply ?? '');
  return (/PowerSaving\d+(?:\.\d+)?/i.exec(text) ?? /v?\d+\.\d+(?:\.\d+)?/.exec(text) ?? [''])[0];
}
