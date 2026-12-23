// Keyboard first, then touch, then gamepad, as one Intent.
import type { Intent } from '../model/index.ts';
import { GamepadReader } from './gamepad.ts';
import type { Action, Device, InputListener } from './input-source.ts';
import { isPointing } from './input-source.ts';
import { Keyboard } from './keyboard.ts';
import type { ThumbStick } from './touch.ts';
import { Touch } from './touch.ts';

export class Input {
  /** A key that does not play the game, by its KeyboardEvent code. */
  onKey: (code: string) => void = () => {};
  /** Any button, tap or click that would start or continue the game. */
  onPress: () => void = () => {};
  /** What was used last. */
  device: Device = 'keys';
  /** Taps the simulation has yet to act on. */
  private taps = new Set<Action>();
  private keyboard: Keyboard;
  private touch: Touch;
  private gamepad: GamepadReader;

  constructor(target: HTMLElement) {
    const listener: InputListener = {
      used: (device) => {
        this.device = device;
      },
      tapped: (action) => void this.taps.add(action),
      pressed: () => this.onPress(),
      keyed: (code) => this.onKey(code),
    };
    this.keyboard = new Keyboard(listener);
    this.touch = new Touch(target, listener);
    this.gamepad = new GamepadReader(listener);
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('keyup', (event) => {
      if (event.key === 'Meta') this.clear();
    });
  }

  /** The floating thumb stick, for whoever draws it. */
  get stick(): ThumbStick | undefined {
    return this.touch.stick;
  }

  /** What the hands want now. Taps stay in it until spent() says they were acted on. */
  read(): Intent {
    let direction = this.keyboard.direction();
    let field = this.keyboard.isFieldHeld || this.touch.isFieldHeld || this.taps.has('field');
    const { stick } = this.touch;
    if (stick && !isPointing(direction)) direction = { x: stick.dx, y: stick.dy };
    const pad = this.gamepad.read();
    if (pad) {
      if (!isPointing(direction)) direction = pad.direction;
      field ||= pad.isFieldHeld || this.taps.has('field');
    }
    return { ...direction, field, surge: this.taps.has('surge'), wear: this.taps.has('wear') };
  }

  /** The simulation has acted on what read() last returned. */
  spent(): void {
    this.taps.clear();
    this.keyboard.forgetTaps();
  }

  /** Lets go of everything, as when the window loses the keyboard. */
  clear(): void {
    this.keyboard.letGo();
    this.touch.letGo();
    this.spent();
  }
}
