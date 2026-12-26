// Hands: keyboard (arrows & WASD), gamepad, and touch thumbs. Taps shorter than a frame still count.
import { mapped } from './options.ts';
import type { Intent } from '../model/index.ts';
import { PAD, Pads, familyOf, stick } from './pad.ts';
import type { PadAct } from './pad.ts';

const ARROWS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
};

const gamepads = (): Gamepad[] =>
  (navigator.getGamepads?.() ?? []).filter((each): each is Gamepad => !!each?.connected);

declare global {
  interface Window {
    /** There when the game runs in a window of its own: desktop/preload.cjs. */
    pluckDesktop?: {
      readonly isDeck: boolean;
      isFull(): boolean;
      toggleFull(): Promise<boolean>;
      quit(): void;
    };
  }
}

/** What dashes when two share the keys, each on their side. */
const LEFT = { ways: ['KeyA', 'KeyD', 'KeyW', 'KeyS'], dash: ['Space', 'KeyZ', 'KeyX', 'KeyC', 'ShiftLeft'] };
const RIGHT = {
  ways: ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'],
  dash: ['Enter', 'NumpadEnter', 'ShiftRight', 'Period', 'Slash', 'Numpad0'],
};

export class Hands {
  /** Somebody else sits beside you: the keys, or the gamepads, are shared out. */
  isShared = false;
  private isSecondDashing = false;
  /** Buttons that were down already, for each of two gamepads. */
  private readonly wereDown = [false, false];
  onPress: () => void = () => {};
  onKey: (code: string) => void = () => {};
  /** A gamepad button has just gone down. The stick counts as 12 to 15 too. */
  onPad: (button: number) => void = () => {};
  private readonly held = new Set<string>();
  private isDashing = false;
  private tappedShoot = false;
  private tappedHold = false;
  private readonly pads = new Pads();
  /** Held down since before the last page went away: what closed a menu does not shoot as well. */
  private readonly stale = new Set<number>();
  private readAt = 0;
  private stickId = -1;
  private stickOrigin = { x: 0, y: 0 };
  private touchMove = { x: 0, y: 0 };
  private readonly touchShoot = new Set<number>();
  private readonly touchHold = new Set<number>();
  private hides = 0;

  constructor() {
    addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(event.code)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      this.byHand();
      const code = mapped(event.code);
      if (!code) return;
      // Left to itself, the browser would shut the panel with the same Escape that opens it.
      if (code in ARROWS || code === 'Space' || code === 'Escape') event.preventDefault();
      // Held down since before the last page closed: it counts again, but not as a new press.
      if (event.repeat)
        return void (code in ARROWS || code === 'KeyC' || code === 'KeyX' ? this.held.add(code) : 0);
      this.held.add(code);
      if (this.isShared && !gamepads().length && RIGHT.dash.includes(event.code)) this.isSecondDashing = true;
      else if (this.isShared && [...LEFT.dash, ...RIGHT.dash].includes(event.code)) this.isDashing = true;
      if (this.isShared) this.held.add(event.code);
      if (code === 'KeyZ' || code === 'Space') this.isDashing = true;
      if (code === 'KeyC') this.tappedShoot = true;
      if (code === 'KeyX') this.tappedHold = true;
      if (['KeyZ', 'KeyX', 'KeyC', 'Space', 'Enter'].includes(code)) this.onPress();
      else this.onKey(code);
    });
    addEventListener('keyup', (event) => {
      this.held.delete(mapped(event.code));
      this.held.delete(event.code);
    });
    addEventListener('blur', () => this.release());
    addEventListener('pointerdown', (event) => {
      if (event.target instanceof Element && event.target.closest('.page, .pause')) return;
      if (event.pointerType === 'mouse') this.byHand();
      this.onPress();
      if (event.pointerType === 'touch') this.startTouch(event);
    });
    addEventListener('mousemove', ({ movementX, movementY }) => {
      if (movementX || movementY) this.showMouse();
    });
    addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' && event.pointerId === this.stickId) this.moveStick(event);
    });
    const endTouch = (event: PointerEvent): void => {
      if (event.pointerId === this.stickId) {
        this.stickId = -1;
        this.touchMove = { x: 0, y: 0 };
      }
    };
    addEventListener('pointerup', endTouch);
    addEventListener('pointercancel', endTouch);
    this.mountTouchButtons();
    this.showMouse();
  }

  /** Keys and mouse: the words speak of those from now on. */
  private byHand(): void {
    document.body.classList.remove('touch', 'pad');
  }

  /** The arrow is there while you move it, and a moment longer. While you play it only lies in the way. */
  private showMouse(): void {
    document.body.classList.remove('no-mouse');
    clearTimeout(this.hides);
    this.hides = window.setTimeout(() => document.body.classList.add('no-mouse'), 1800);
  }

  release(): void {
    for (const pad of navigator.getGamepads?.() ?? [])
      pad?.buttons.forEach(({ pressed }, i) => pressed && this.stale.add(i));
    this.held.clear();
    this.taken();
    this.touchMove = { x: 0, y: 0 };
    this.touchShoot.clear();
    this.touchHold.clear();
    this.stickId = -1;
  }

  private startTouch(event: PointerEvent): void {
    document.body.classList.remove('pad');
    document.body.classList.add('touch');
    // Left half of the screen acts as a floating thumbstick.
    if (event.clientX < innerWidth * 0.5 && this.stickId < 0) {
      this.stickId = event.pointerId;
      this.stickOrigin = { x: event.clientX, y: event.clientY };
    }
  }

  private moveStick(event: PointerEvent): void {
    const dx = event.clientX - this.stickOrigin.x;
    const dy = event.clientY - this.stickOrigin.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) {
      this.touchMove = { x: 0, y: 0 };
      return;
    }
    const max = 48;
    const mag = Math.min(1, dist / max);
    this.touchMove = { x: (dx / dist) * mag, y: (dy / dist) * mag };
  }

  private mountTouchButtons(): void {
    const ui = document.querySelector<HTMLElement>('#ui');
    if (!ui) return;
    const pad = document.createElement('div');
    pad.className = 'touch-pad';
    pad.innerHTML = `
      <button type="button" class="touch-btn" data-act="shoot">Shoot</button>
      <button type="button" class="touch-btn" data-act="hold">Catch</button>
      <button type="button" class="touch-btn" data-act="dash">Dash</button>`;
    ui.append(pad);
    for (const btn of pad.querySelectorAll<HTMLButtonElement>('.touch-btn')) {
      const act = btn.dataset.act;
      btn.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
        if (event.isTrusted) btn.setPointerCapture(event.pointerId);
        this.onPress();
        if (act === 'shoot') {
          this.touchShoot.add(event.pointerId);
          this.tappedShoot = true;
        } else if (act === 'hold') {
          this.touchHold.add(event.pointerId);
          this.tappedHold = true;
        } else if (act === 'dash') {
          this.isDashing = true;
        }
      });
      const release = (event: PointerEvent): void => {
        if (act === 'shoot') this.touchShoot.delete(event.pointerId);
        if (act === 'hold') this.touchHold.delete(event.pointerId);
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('lostpointercapture', release);
    }
  }

  /** What the hands hold now. Once a frame, as late as possible: right before it is used. */
  read(): Intent {
    let x = this.touchMove.x;
    let y = this.touchMove.y;
    for (const code of this.held) {
      x += ARROWS[code]?.[0] ?? 0;
      y += ARROWS[code]?.[1] ?? 0;
    }
    let shoot = this.held.has('KeyC') || this.touchShoot.size > 0;
    let hold = this.held.has('KeyX') || this.touchHold.size > 0;

    const now = performance.now();
    const { pad, fresh, isTouched } = this.pads.read(
      navigator.getGamepads?.() ?? [],
      Math.min(0.1, (now - this.readAt) / 1000),
    );
    this.readAt = now;
    if (pad) {
      if (isTouched) this.takeUp(pad);
      for (const button of this.stale) if (!pad.buttons[button]?.pressed) this.stale.delete(button);
      const pressed = (button: number): boolean =>
        (pad.buttons[button]?.pressed ?? false) && !this.stale.has(button);
      if (!x && !y) {
        ({ x, y } = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0));
        if (!x && !y) {
          x = Number(pressed(15)) - Number(pressed(14));
          y = Number(pressed(13)) - Number(pressed(12));
        }
      }
      const isFresh = (act: PadAct): boolean => fresh.some((button) => PAD.of(act).includes(button));
      if (!this.isShared && isFresh('dash')) this.isDashing = true;
      if (isFresh('shoot')) this.tappedShoot = true;
      if (isFresh('hold')) this.tappedHold = true;
      for (const button of fresh) this.onPad(button);
      hold ||= PAD.of('hold').some(pressed);
      shoot ||= PAD.of('shoot').some(pressed);
    }
    if (this.isShared) {
      const pads = gamepads();
      // With one gamepad the keys are all yours, and it is theirs.
      const isTouch = this.touchMove.x || this.touchMove.y;
      const own = pads.length > 1 ? this.padOf(pads[0]!, 0) : undefined;
      const keys = pads.length ? this.keysOf([...LEFT.ways, ...RIGHT.ways]) : this.keysOf(LEFT.ways);
      if (own?.dash) this.isDashing = true;
      [x, y] = isTouch ? [this.touchMove.x, this.touchMove.y] : own?.x || own?.y ? [own.x, own.y] : keys;
    }
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length, shoot, hold, dash: this.isDashing };
  }

  private keysOf(codes: readonly string[]): [number, number] {
    let [x, y] = [0, 0];
    for (const code of codes) {
      if (!this.held.has(code)) continue;
      x += ARROWS[code]![0];
      y += ARROWS[code]![1];
    }
    return [x, y];
  }

  /** One gamepad all to somebody: the stick or the cross, and whatever button for a dash. */
  private padOf(pad: Gamepad, who: 0 | 1): { x: number; y: number; dash: boolean } {
    const isDown = pad.buttons.slice(0, 8).some(({ pressed }) => pressed);
    const dash = isDown && !this.wereDown[who];
    this.wereDown[who] = isDown;
    const pressed = (button: number): number => Number(pad.buttons[button]?.pressed ?? false);
    const at = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    if (at.x || at.y) return { ...at, dash };
    return { x: pressed(15) - pressed(14), y: pressed(13) - pressed(12), dash };
  }

  /** What whoever sits beside you holds now. */
  second(): Intent {
    const pads = gamepads();
    const pad = pads[1] ?? pads[0];
    const theirs = pad ? this.padOf(pad, 1) : undefined;
    const [x, y] = theirs ? [theirs.x, theirs.y] : this.keysOf(RIGHT.ways);
    const dash = this.isSecondDashing || !!theirs?.dash;
    this.isSecondDashing = false;
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length, shoot: false, hold: false, dash };
  }

  /** Said once before it begins. */
  whoHoldsWhat(): string {
    const many = gamepads().length;
    if (many > 1) return 'First gamepad: green · Second: the other';
    return many ? 'Keys: green · Gamepad: the other' : 'WASD and Space: green · Arrows and Enter: the other';
  }

  /** What was tapped since the last time, however shortly. From here on it is up to whoever asked. */
  taken(): { shoot: boolean; hold: boolean } {
    const tapped = { shoot: this.tappedShoot, hold: this.tappedHold };
    this.isDashing = this.tappedShoot = this.tappedHold = false;
    return tapped;
  }

  /** From now on the words speak of this one. */
  private takeUp({ id }: Gamepad): void {
    const { classList } = document.body;
    PAD.family = familyOf(id, window.pluckDesktop?.isDeck);
    if (classList.contains('pad')) return;
    classList.remove('touch');
    classList.add('pad');
  }
}
