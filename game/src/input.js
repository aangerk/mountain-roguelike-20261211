// Keyboard and pointer input for a turn-based game: every movement keypress is one
// turn, queued in order, so a press between two frames is never lost and never counted
// twice. One-shot presses (start, pause, torch, herb, oil, restart) are queued as
// actions too; holding a movement key repeats it, holding an action key does not.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
  KeyY: [-1, -1], KeyU: [1, -1], KeyB: [-1, 1], KeyN: [1, 1],
};
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  const turns = []; // { type: 'move'|'wait'|'torch'|'herb'|'oil', dx, dy }
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (Object.hasOwn(MOVES, event.code)) {
      const [dx, dy] = MOVES[event.code];
      turns.push({ type: 'move', dx, dy });
    } else if (event.code === 'Period' || event.code === 'NumpadDecimal') {
      turns.push({ type: 'wait' });
    } else if (event.code === 'KeyT') {
      if (!event.repeat) turns.push({ type: 'torch' });
    } else if (event.code === 'KeyH') {
      if (!event.repeat) turns.push({ type: 'herb' });
    } else if (event.code === 'KeyF') {
      if (!event.repeat) turns.push({ type: 'oil' });
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The queued turn actions since the last call, in keypress order. */
    takeTurns() {
      return turns.splice(0, turns.length);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
