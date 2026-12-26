// The first connected pad with a stick or a cross, in the standard layout. A pad sends no events: it is asked each frame.
import type { Vec } from '../../math/index.ts';
import type { InputListener } from './input-source.ts';
import { directionOfArrows, isPointing } from './input-source.ts';

/** Button numbers. Shoulders and triggers double the face buttons. */
const BUTTONS = {
  field: [0, 5, 7],
  surge: [1, 4, 6],
  wear: [2, 3],
  face: [0, 1, 2, 3],
  pause: 9,
  up: 12,
  down: 13,
  left: 14,
  right: 15,
} as const;
/** Share of the stick's travel that says nothing, and the share that already says everything. */
const DEAD_ZONE = 0.22;
const FULL_TILT = 0.92;
/** Tilted this far, the stick is an arrow key to a menu. */
const MENU_TILT = 0.6;

export class GamepadReader {
  private listener: InputListener;
  private wasDown: readonly boolean[] = [];
  private menuArrow: Vec = { x: 0, y: 0 };

  constructor(listener: InputListener) {
    this.listener = listener;
  }

  /** Where the pad points and whether it holds the field, or nothing if there is no pad. */
  read(): { direction: Vec; isFieldHeld: boolean } | undefined {
    const pad = connectedPad();
    if (!pad) return undefined;
    const isDown = pad.buttons.map((button) => button.pressed);
    const wasDown = this.wasDown;
    this.wasDown = isDown;
    const isAnyNew = (buttons: readonly number[]): boolean =>
      buttons.some((button) => isDown[button] && !wasDown[button]);
    const direction = directionOf(pad, isDown);

    if (isAnyNew(BUTTONS.field)) this.listener.tapped('field');
    if (isAnyNew(BUTTONS.surge)) this.listener.tapped('surge');
    if (isAnyNew(BUTTONS.wear)) this.listener.tapped('wear');
    if (isDown.some(Boolean) || isPointing(direction)) this.listener.used('pad');
    this.reportMenuArrows(direction);
    if (isAnyNew([BUTTONS.pause])) this.listener.keyed('KeyP');
    if (isAnyNew(BUTTONS.face)) this.listener.pressed();
    return { direction, isFieldHeld: BUTTONS.field.some((button) => isDown[button]) };
  }

  /** Menus hear the stick as arrow keys. */
  private reportMenuArrows(direction: Vec): void {
    const x = Math.abs(direction.x) > MENU_TILT ? Math.sign(direction.x) : 0;
    const y = Math.abs(direction.y) > MENU_TILT ? Math.sign(direction.y) : 0;
    const before = this.menuArrow;
    this.menuArrow = { x, y };
    if (x && x !== before.x) this.listener.keyed(x > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (y && y !== before.y) this.listener.keyed(y > 0 ? 'ArrowDown' : 'ArrowUp');
  }
}

const connectedPad = (): Gamepad | null | undefined =>
  typeof navigator.getGamepads === 'function'
    ? [...navigator.getGamepads()].find((pad) => pad?.connected && pad.buttons.length > 3)
    : undefined;

/** The cross speaks before the stick. */
function directionOf(pad: Gamepad, isDown: readonly boolean[]): Vec {
  const axis = (minus: number, plus: number): number =>
    Number(isDown[plus] ?? false) - Number(isDown[minus] ?? false);
  const cross = directionOfArrows(axis(BUTTONS.left, BUTTONS.right), axis(BUTTONS.up, BUTTONS.down));
  if (isPointing(cross)) return cross;
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  const tilt = Math.hypot(x, y);
  if (tilt < DEAD_ZONE) return { x: 0, y: 0 };
  const scale = Math.min(1, (tilt - DEAD_ZONE) / (FULL_TILT - DEAD_ZONE)) / tilt;
  return { x: x * scale, y: y * scale };
}
