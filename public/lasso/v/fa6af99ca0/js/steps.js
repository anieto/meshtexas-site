/**
 * Which wizard step the current state can honor, and how steps map to URLs.
 *
 * This is the safety interlock in front of writing firmware, so it lives
 * apart from the DOM and stays pure: `reachable()` is handed the state rather
 * than reading it, which is what lets test/steps.test.mjs drive every case,
 * including the ones that are awkward to reach by hand in a browser.
 *
 * The rule that matters: a step opens only on state that is still true *now*.
 * A verified download stops counting the moment the choice it was made for
 * changes, because history navigation can return to the flash step long after
 * the board, role, version or install mode moved on underneath it.
 */

export const STEP = { start: 0, radio: 1, firmware: 2, flash: 3, connect: 4, configure: 5, done: 6, backup: 7, restore: 8, console: 9 };

/* The two ways through. `install` flashes first; `existing` is a radio that
   already runs MeshCore, so it starts at connect and never sees the
   board/firmware/flash steps. The start screen asks which. */
export const PATHS = {
  install: [STEP.radio, STEP.firmware, STEP.flash, STEP.connect, STEP.configure, STEP.done],
  existing: [STEP.connect, STEP.configure, STEP.done],
  // Only save the radio's identity to a file; nothing on it changes.
  backup: [STEP.connect, STEP.backup],
  // Put a saved identity back on a radio that already runs the right firmware.
  restore: [STEP.connect, STEP.restore],
  // Type commands to the radio by hand.
  console: [STEP.connect, STEP.console],
};

/** The path a step implies when none was chosen (a deep link, a reload). */
export function impliedPath(step) {
  if (step === STEP.start) return '';
  if (step === STEP.backup) return 'backup';
  if (step === STEP.restore) return 'restore';
  if (step === STEP.console) return 'console';
  return step < STEP.connect ? 'install' : 'existing';
}

/* Every step is addressable, so the back button works and a step can be
   linked to. Only `radio` and `connect` mean anything on a cold load: the
   rest need a chosen board, a verified download or a connected radio, and
   `nearestReachable()` sends you to the furthest step your state actually
   supports rather than showing an empty screen. */
export const SLUG = { start: 'start', radio: 'radio', firmware: 'firmware', flash: 'flash', connect: 'connect', configure: 'configure', done: 'done', backup: 'backup', restore: 'restore', console: 'console' };
export const STEP_BY_SLUG = Object.fromEntries(Object.entries(STEP).map(([k, n]) => [SLUG[k], n]));
export const SLUG_BY_STEP = Object.fromEntries(Object.entries(STEP).map(([k, n]) => [n, SLUG[k]]));

/**
 * True when the download in hand is verified *and* is still the file the
 * current selection asks for. `pickAsset()` builds a fresh object every time
 * the choice changes, so identity is exactly the question "is this the same
 * decision the user reviewed?" — and `asset` being null after a change means
 * a stale download can never answer yes.
 */
export function downloadIsCurrent(state) {
  return Boolean(state.download?.verdict?.ok && state.asset && state.download.asset === state.asset);
}

export function reachable(state, step) {
  switch (step) {
    case STEP.start:
    case STEP.radio:
    case STEP.connect:
      return true;                              // both are valid entry points
    case STEP.firmware:
      return Boolean(state.board && state.roleKey && state.asset);
    case STEP.flash:
      return downloadIsCurrent(state);
    case STEP.configure:
    case STEP.backup:
    case STEP.restore:
    case STEP.console:
      return Boolean(state.client);
    case STEP.done:
      return Boolean(state.configured);
    default:
      return false;
  }
}

/**
 * The furthest step we can honor, walking back from the one asked for, and
 * staying on the chosen path: a radio that already runs MeshCore falls back
 * to connect, never to the board picker.
 */
export function nearestReachable(state, step) {
  if (step === STEP.start) return STEP.start;
  const path = PATHS[state.path] ?? null;
  for (let n = step; n >= STEP.radio; n -= 1) {
    if (path && !path.includes(n)) continue;
    if (reachable(state, n)) return n;
  }
  return path ? path[0] : STEP.radio;
}
