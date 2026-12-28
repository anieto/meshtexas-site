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
    lines.push('Settings when this was saved (for reference; restoring the key does not restore these):');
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
  };
}

/**
 * Why this backup can't go on this radio, or ''. The identity itself would
 * work on any firmware, but a restore is meant to bring back the same node,
 * so the firmware has to be the same kind the backup came from.
 */
export function restoreProblem(backup, radio) {
  if (backup.publicKey && radio.publicKey && backup.publicKey === radio.publicKey.toLowerCase()) {
    return 'This radio already has this identity. There is nothing to restore.';
  }
  if (!backup.kind) return '';
  const want = kindLabel(backup.kind, backup.role);
  const have = kindLabel(radio.kind, radio.role);
  if (want !== have) {
    return `This backup came from a ${want}, but the connected radio runs ${have} firmware. Flash it with ${want} firmware first (Install MeshCore on the first screen), then restore.`;
  }
  return '';
}
