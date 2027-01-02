/**
 * The text console: what to offer, what to warn about, and what to leave out
 * of a copied log. Pure; app.js does the talking and the drawing.
 *
 * Repeaters and room servers run MeshCore's CommonCLI over USB. Companions on
 * firmware 1.18 or newer take a smaller set of commands inside the companion
 * protocol, over USB or Bluetooth.
 */

/** Read-only commands worth one click. */
export const QUICK = {
  repeater: ['ver', 'board', 'clock', 'get name', 'get radio', 'get tx', 'neighbors', 'region', 'stats-core', 'stats-radio'],
  // Room servers keep no neighbor list.
  room: ['ver', 'board', 'clock', 'get name', 'get radio', 'get tx', 'stats-core', 'stats-radio'],
  companion: ['ver', 'board', 'get name', 'get radio', 'get tx'],
};

const norm = (cmd) => String(cmd ?? '').trim().replace(/\s+/g, ' ');

/** Why a command deserves a second press, or '' when it doesn't. */
export function commandWarning(cmd) {
  const c = norm(cmd);
  if (/^erase$/.test(c)) return 'This erases everything on the radio, including its identity. Back it up first if you might want it again.';
  if (/^set prv\.key\b/.test(c)) return "This replaces the radio's identity. Other nodes will see it as a different node.";
  if (/^get prv\.key\b/.test(c)) return "This shows the radio's private key on screen. Anyone who has it can pretend to be this radio.";
  if (/^(poweroff|shutdown)$/.test(c)) return 'This turns the radio off. You need to be at the radio to turn it back on.';
  if (/^start ota\b/.test(c)) return 'The radio stops working normally and waits for a firmware update until it restarts.';
  return '';
}

/** Commands that restart or stop the radio, so silence is the expected answer. */
export function expectsNoReply(cmd) {
  return /^(reboot|clkreboot|poweroff|shutdown)$/.test(norm(cmd));
}

/** How long to wait for an answer. Printing the packet log takes a while. */
export function replyTimeout(cmd) {
  const c = norm(cmd);
  if (expectsNoReply(c)) return 1500;
  if (/^(log|erase|set mqtt|region)\b/.test(c)) return 20000;
  return 5000;
}

/** The firmware's line buffer is 160 bytes on repeaters; companion frames hold 176 with the command byte. */
const MAX_BYTES = { repeater: 158, companion: 172 };

export function commandProblem(cmd, kind) {
  const text = String(cmd ?? '');
  if (!text.trim()) return 'Type a command first.';
  if (/[\r\n]/.test(text)) return 'One command at a time.';
  const max = MAX_BYTES[kind] ?? MAX_BYTES.repeater;
  const n = new TextEncoder().encode(text).length;
  return n > max ? `That's ${n} characters; the radio takes at most ${max}.` : '';
}

/** Hides keys and passwords, for a log someone may paste into a chat. */
export function redact(text) {
  const secret = String.raw`\S*(?:password|pwd|secret|token|prv\.key|\bpin)`;
  return String(text ?? '')
    .replace(/\b[0-9a-f]{128}\b/gi, '[private key removed]')
    .replace(new RegExp(String.raw`^((?:> )?[ \t]*(?:password|set ${secret}) ).+$`, 'gim'), '$1[removed]')
    .replace(/(pin is now ).+$/gim, '$1[removed]')
    .replace(/(password now: ).+$/gim, '$1[removed]')
    // The line after a question about a secret is its answer.
    .replace(new RegExp(String.raw`(^(?:> )?[ \t]*get ${secret}[ \t]*\r?\n)[^\n]*`, 'gim'), '$1  [removed]');
}

/** Serial output as text: no control characters, \r\n as one line break. */
export function printable(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n').replace(/[^\n\t\x20-\x7e\u00a0-\uffff]/g, '');
}
