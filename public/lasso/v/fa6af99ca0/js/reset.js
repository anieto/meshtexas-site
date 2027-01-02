/**
 * Factory reset: the word to type, and which client call does it.
 *
 * Both roles format the radio's whole storage area. On nRF52 that is also
 * what clears whatever another firmware (Meshtastic, say) left behind, since
 * the bootloader only ever replaces the app.
 */
export const RESET_WORD = 'RESET';

export function resetConfirmed(text) {
  return String(text ?? '').trim().toUpperCase() === RESET_WORD;
}

/** What is lost, in the words the confirm panel uses. */
export function resetLosses(kind) {
  const common = [
    'its identity: it gets a new public key, so everyone else sees a new node',
    'all its settings, including radio settings and name',
  ];
  return kind === 'companion'
    ? [...common, 'its contacts and channels']
    : [...common, 'its neighbors, region scopes and admin password (back to "password")'];
}

/** Runs the reset on a connected client. The radio reboots afterwards. */
export async function factoryReset(client) {
  if (typeof client?.factoryReset !== 'function') throw new Error('This radio cannot be reset from here.');
  return client.factoryReset();
}
