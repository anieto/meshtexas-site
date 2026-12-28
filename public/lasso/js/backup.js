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
  const what = kind === 'companion' ? 'Companion' : role ? role.replace(/^\w/, (c) => c.toUpperCase()) : 'Repeater';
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
