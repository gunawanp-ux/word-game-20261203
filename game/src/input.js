// Keyboard and pointer input. Letters type, Enter chains the typed word, Backspace deletes,
// H hints, S skips, Space or Enter starts or restarts, P or Escape pauses. One-shot presses
// (start, pause, hint, skip, submit) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. Pointer taps are handed to
// the loop as a logical point for the renderer to hit-test against its buttons and keys.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SUBMIT = 4;
export const ACTION_HINT = 8;
export const ACTION_SKIP = 16;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const HINT = new Set(['KeyH']);
const SKIP = new Set(['KeyS']);

export function createInput(canvas) {
  let actions = 0;
  let typed = '';
  let tap = null;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM | ACTION_SUBMIT;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (HINT.has(event.code)) actions |= ACTION_HINT;
    else if (SKIP.has(event.code)) actions |= ACTION_SKIP;
    else if (event.code === 'Backspace') typed += '\b';
    else if (/^Key[A-Z]$/.test(event.code)) typed += event.code.slice(3).toLowerCase();
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    tap = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });
  // A key released while the tab is hidden never sends keyup; there is nothing held here,
  // so losing focus loses nothing.
  window.addEventListener('blur', () => {});

  return {
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The letters typed since the last call ('\b' is one backspace). */
    takeTyped() {
      const taken = typed;
      typed = '';
      return taken;
    },
    /** The last pointer tap in canvas pixels, or null; taken once. */
    takeTap() {
      const taken = tap;
      tap = null;
      return taken;
    },
  };
}
