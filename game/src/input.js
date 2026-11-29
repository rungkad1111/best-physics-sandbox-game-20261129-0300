// Keyboard and pointer input. Held keys give a steering direction; one-shot
// presses (start, pause, drive, gravity, wind, reset, tool choice) are queued
// as bit flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice. The pointer reports canvas coordinates,
// so the game can build exactly where the player points.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_DRIVE = 4;
export const ACTION_GRAVITY = 8;
export const ACTION_WIND = 16;
export const ACTION_RESET = 32;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const DRIVE = new Set(['KeyF']);
const GRAVITY = new Set(['KeyG']);
const WIND = new Set(['KeyW']);
const RESET = new Set(['KeyR']);
const ERASE = new Set(['KeyX']);
const TOOL_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];

export function createInput(target) {
  let actions = 0;
  let toolKey = -1;
  const pointer = { x: 0, y: 0, down: false, pressed: false };

  function canvasPoint(event) {
    const rect = target.getBoundingClientRect();
    const sx = 1280 / rect.width;
    const sy = 720 / rect.height;
    return { x: (event.clientX - rect.left) * sx, y: (event.clientY - rect.top) * sy };
  }

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (DRIVE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_DRIVE;
    } else if (GRAVITY.has(event.code)) {
      if (!event.repeat) actions |= ACTION_GRAVITY;
    } else if (WIND.has(event.code)) {
      if (!event.repeat) actions |= ACTION_WIND;
    } else if (RESET.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESET;
    } else if (ERASE.has(event.code)) {
      if (!event.repeat) toolKey = 10;
    } else {
      const toolIndex = TOOL_KEYS.indexOf(event.code);
      if (toolIndex !== -1 && !event.repeat) toolKey = toolIndex;
      else return;
    }
    event.preventDefault();
  });
  window.addEventListener('blur', () => {
    pointer.down = false;
  });

  target.addEventListener('pointerdown', (event) => {
    const p = canvasPoint(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.pressed = true;
    target.setPointerCapture(event.pointerId);
  });
  target.addEventListener('pointermove', (event) => {
    const p = canvasPoint(event);
    pointer.x = p.x;
    pointer.y = p.y;
  });
  target.addEventListener('pointerup', () => {
    pointer.down = false;
  });

  return {
    pointer,
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A tool key pressed since the last call (0-10), or -1. */
    takeToolKey() {
      const taken = toolKey;
      toolKey = -1;
      return taken;
    },
    /** True once after a pointer press, until read. */
    takePressed() {
      const taken = pointer.pressed;
      pointer.pressed = false;
      return taken;
    },
  };
}
