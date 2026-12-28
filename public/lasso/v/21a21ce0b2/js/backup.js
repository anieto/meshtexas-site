/**
 * The identity backup file. One format for every MeshCore radio: the
 * private key is 64 bytes (128 hex) whether it came from a repeater's
 * `get prv.key` or a companion's export command, so a backup taken from
 * either can restore either. Pure, so test/backup.test.mjs can pin it.
 */

const KEY_RE = /^[0-9a-f]{128}$/;

/** A file name from the node's name, safe on every OS. */
export function backupFilename(name, date = new Date()) {
  const safe = String(name || 'meshcore-radio').trim().replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'meshcore-radio';
  return `${safe}-identity-${date.toISOString().slice(0, 10)}.txt`;
}

/**
 * kind: 'companion' | 'repeater'; role: 'repeater' | 'room server' | ''.
 * settings: [label, value] rows read from the radio, best effort; shown for
 * rebuilding the node by hand and never needed to restore the identity.
 */
export function backupText({ kind, role = '', name = '', privateKey, publicKey = '', device = {}, settings = [], date = new Date() }) {
  const key = String(privateKey ?? '').toLowerCase();
  if (!KEY_RE.test(key)) throw new Error('the radio returned a key in an unexpected format');
  const what = kindLabel(kind, role).replace(/^\w/, (c) => c.toUpperCase());
  const lines = [
    'MeshCore radio identity backup (made with Lasso)',
    '',
    `Node:        ${name || '(no name)'}`,
    `Type:        ${what}`,
    ...(device.manufacturer ? [`Board:       ${device.manufacturer}`] : []),
    ...(device.firmwareVersion ? [`Firmware:    ${device.firmwareVersion}`] : []),
    ...(publicKey ? [`Public key:  ${publicKey.toLowerCase()}`] : []),
    `Saved:       ${date.toISOString()}`,
    '',
    'KEEP THIS FILE PRIVATE. Anyone who has it can act as this node.',
    '',
    'Private key (the identity):',
    key,
    '',
  ];
  if (settings.length) {
    lines.push('Settings when this was saved (Lasso can put these back along with the key):');
    for (const [label, value] of settings) lines.push(`  ${label}: ${value}`);
    lines.push('');
  }
  lines.push('To restore it:');
  if (kind === 'companion') {
    lines.push(
      '  This came from companion firmware. Import the private key above with a MeshCore',
      '  app or tool that offers private key import. The radio needs firmware built with',
      '  private key import, which official MeshCore builds have.',
    );
  } else {
    lines.push(
      '  On a repeater or room server, in a USB serial console (for example config.meshcore.io):',
      `    set prv.key ${key}`,
      '    reboot',
    );
  }
  lines.push(
    '',
    'The admin password is not in this file: radios never read it back. Keep it somewhere yourself.',
    '',
  );
  return lines.join('\n');
}

/** "companion" | "repeater" | "room server", from what the radio reports. */
export function kindLabel(kind, role = '') {
  if (kind === 'companion') return 'companion';
  return /room/i.test(role) ? 'room server' : 'repeater';
}

/**
 * Reads a backup file: this format, and the older repeater-only one that
 * had just "set prv.key <key>". Throws when there's no usable key.
 */
export function parseBackup(text) {
  const t = String(text ?? '');
  const key = (t.match(/^\s*([0-9a-fA-F]{128})\s*$/m) ?? t.match(/set prv\.key\s+([0-9a-fA-F]{128})/))?.[1]?.toLowerCase();
  if (!key) throw new Error("This doesn't look like a Lasso backup file: there's no private key in it.");
  const type = t.match(/^Type:\s*(.+)$/m)?.[1].trim() ?? (/repeater identity backup/i.test(t) ? 'Repeater' : '');
  const kind = /companion/i.test(type) ? 'companion' : /room|repeater/i.test(type) ? 'repeater' : '';
  const role = kind === 'repeater' ? (/room/i.test(type) ? 'room_server' : 'repeater') : '';
  const rawName = t.match(/^Node:\s*(.+)$/m)?.[1].trim() ?? '';
  return {
    privateKey: key,
    publicKey: t.match(/^Public key:\s*([0-9a-fA-F]{64})/m)?.[1].toLowerCase() ?? '',
    kind,
    role,
    name: rawName === '(no name)' ? '' : rawName,
    settings: parseSettings(t),
  };
}

const num = (v) => (v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/**
 * The "Settings when this was saved" rows, as values Lasso can send, each
 * one range-checked; anything missing or odd is left out rather than sent.
 */
export function parseSettings(text) {
  const rows = {};
  const block = String(text).split(/^Settings when this was saved.*$/m)[1]?.split(/^\S/m)[0] ?? '';
  for (const line of block.split('\n')) {
    const m = line.match(/^\s+([^:]+):\s*(.*)$/);
    if (m) rows[m[1].trim()] = m[2].trim();
  }
  const out = {};
  const r = (rows['Radio (MHz,BW,SF,CR)'] ?? '').split(',').map(num);
  if (r.length === 4 && r.every((v) => v !== null)) {
    const [freqMHz, bwKHz, sf, cr] = r;
    if (freqMHz >= 150 && freqMHz <= 2500 && bwKHz >= 7 && bwKHz <= 500 && Number.isInteger(sf) && sf >= 5 && sf <= 12 && Number.isInteger(cr) && cr >= 5 && cr <= 8) {
      // Repeaters report the float they store (910.5250244); 3 decimals is what was set.
      out.radio = { freqMHz: Math.round(freqMHz * 1000) / 1000, bwKHz: Math.round(bwKHz * 1000) / 1000, sf, cr };
    }
  }
  const tx = num(rows['Transmit power (dBm)']);
  if (tx !== null && Number.isInteger(tx) && tx >= -9 && tx <= 30) out.txPowerDbm = tx;
  let lat = num(rows.Latitude);
  let lon = num(rows.Longitude);
  if (rows.Location) [lat, lon] = rows.Location.split(',').map(num);
  if (lat !== null && lon !== null && lat !== undefined && lon !== undefined && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)) out.location = { lat, lon };
  if (rows['Owner info']) out.ownerInfo = rows['Owner info'].replace(/\|/g, '\n');
  return out;
}

/** One line saying what restoring the settings would set. */
export function settingsSummary(s) {
  const parts = [];
  if (s.radio) parts.push(`${s.radio.freqMHz} MHz · BW${s.radio.bwKHz} · SF${s.radio.sf} · CR${s.radio.cr}`);
  if (s.txPowerDbm !== undefined) parts.push(`${s.txPowerDbm} dBm`);
  if (s.location) parts.push(`location ${s.location.lat}, ${s.location.lon}`);
  if (s.ownerInfo) parts.push('owner info');
  return parts.join(', ');
}

/**
 * Why this backup can't go on this radio, or ''. The identity itself would
 * work on any firmware, but a restore is meant to bring back the same node,
 * so the firmware has to be the same kind the backup came from.
 */
export function sameIdentity(backup, radio) {
  return Boolean(backup.publicKey && radio.publicKey && backup.publicKey === radio.publicKey.toLowerCase());
}

export function restoreProblem(backup, radio) {
  if (!backup.kind) return '';
  const want = kindLabel(backup.kind, backup.role);
  const have = kindLabel(radio.kind, radio.role);
  if (want !== have) {
    return `This backup came from a ${want}, but the connected radio runs ${have} firmware. Flash it with ${want} firmware first (Install MeshCore on the first screen), then restore.`;
  }
  return '';
}
