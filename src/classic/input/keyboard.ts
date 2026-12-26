// Arrows to steer; X or Space holds the field, Z surges, C wears.
import type { Vec } from '../../math/index.ts';
import type { InputListener } from './input-source.ts';
import { directionOfArrows } from './input-source.ts';

const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
/** Keys that play the game. Every other key is passed on by name. */
const GAME_KEYS = new Set(['KeyZ', 'KeyX', 'KeyC', 'Space', 'Enter', 'NumpadEnter']);

export class Keyboard {
  private listener: InputListener;
  private down = new Set<string>();
  /** Keys pressed since the simulation last looked. */
  private tapped = new Set<string>();
  /** Which key was pressed after which. */
  private pressOrder = new Map<string, number>();
  private presses = 0;

  constructor(listener: InputListener) {
    this.listener = listener;
    window.addEventListener('keydown', (event) => this.press(event));
    // macOS never sends keyup for keys let go while Command is down, so Command itself lets go of everything.
    window.addEventListener('keyup', (event) => {
      if (event.key !== 'Meta') this.down.delete(event.code);
    });
  }

  get isFieldHeld(): boolean {
    return this.isHeld('KeyX') || this.isHeld('Space');
  }

  direction(): Vec {
    return directionOfArrows(this.axis('ArrowLeft', 'ArrowRight'), this.axis('ArrowUp', 'ArrowDown'));
  }

  forgetTaps(): void {
    this.tapped.clear();
  }

  letGo(): void {
    this.down.clear();
    this.tapped.clear();
  }

  private isHeld(code: string): boolean {
    return this.down.has(code) || this.tapped.has(code);
  }

  /** Of two opposite arrows the newer one speaks; the older is heard again when it lifts. */
  private axis(minus: string, plus: string): number {
    if (this.isHeld(minus) && this.isHeld(plus))
      return Math.sign((this.pressOrder.get(plus) ?? 0) - (this.pressOrder.get(minus) ?? 0));
    return Number(this.isHeld(plus)) - Number(this.isHeld(minus));
  }

  private press(event: KeyboardEvent): void {
    const { code } = event;
    if (event.metaKey || event.ctrlKey || event.altKey || belongsToButton(event)) return;
    const isGameKey = GAME_KEYS.has(code);
    const isArrow = ARROWS.has(code);
    if (isGameKey || isArrow) event.preventDefault();
    if (event.repeat) return;
    this.listener.used('keys');
    if (isGameKey || isArrow) {
      this.down.add(code);
      this.tapped.add(code);
      this.pressOrder.set(code, ++this.presses);
    }
    if (code === 'KeyZ') this.listener.tapped('surge');
    if (code === 'KeyC') this.listener.tapped('wear');
    if (isGameKey) this.listener.pressed();
    else this.listener.keyed(code);
  }
}

/** A button reached with Tab keeps its own Enter and Space. */
const belongsToButton = ({ code, target }: KeyboardEvent): boolean =>
  (code === 'Space' || code === 'Enter') &&
  target instanceof Element &&
  target.closest('button,a,input,select')?.matches(':focus-visible') === true;
