// Hands: keyboard (arrows & WASD), gamepad, and touch thumbs. Taps shorter than a frame still count.
import { mapped } from './options.ts';
import type { Intent } from '../model/index.ts';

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

export class Hands {
  onPress: () => void = () => {};
  onKey: (code: string) => void = () => {};
  /** A gamepad button has just gone down. The stick counts as 12 to 15 too. */
  onPad: (button: number) => void = () => {};
  private readonly held = new Set<string>();
  private isDashing = false;
  private tappedShoot = false;
  private tappedHold = false;
  private padHeld = new Set<number>();
  private stickId = -1;
  private stickOrigin = { x: 0, y: 0 };
  private touchMove = { x: 0, y: 0 };
  private readonly touchShoot = new Set<number>();
  private readonly touchHold = new Set<number>();

  constructor() {
    addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLButtonElement && ['Enter', 'Space'].includes(event.code)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      document.body.classList.remove('touch', 'pad');
      const code = mapped(event.code);
      if (!code) return;
      // Left to itself, the browser would shut the panel with the same Escape that opens it.
      if (code in ARROWS || code === 'Space' || code === 'Escape') event.preventDefault();
      // Held down since before the last page closed: it counts again, but not as a new press.
      if (event.repeat)
        return void (code in ARROWS || code === 'KeyC' || code === 'KeyX' ? this.held.add(code) : 0);
      this.held.add(code);
      if (code === 'KeyZ' || code === 'Space') this.isDashing = true;
      if (code === 'KeyC') this.tappedShoot = true;
      if (code === 'KeyX') this.tappedHold = true;
      if (['KeyZ', 'KeyX', 'KeyC', 'Space', 'Enter'].includes(code)) this.onPress();
      else this.onKey(code);
    });
    addEventListener('keyup', (event) => this.held.delete(mapped(event.code)));
    addEventListener('blur', () => this.release());
    addEventListener('pointerdown', (event) => {
      if (event.target instanceof Element && event.target.closest('.page, .pause')) return;
      this.onPress();
      if (event.pointerType === 'touch') this.startTouch(event);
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
  }

  release(): void {
    this.held.clear();
    this.spent();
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

  read(): Intent {
    let x = this.touchMove.x;
    let y = this.touchMove.y;
    for (const code of this.held) {
      x += ARROWS[code]?.[0] ?? 0;
      y += ARROWS[code]?.[1] ?? 0;
    }
    let shoot = this.held.has('KeyC') || this.touchShoot.size > 0 || this.tappedShoot;
    let hold = this.held.has('KeyX') || this.touchHold.size > 0 || this.tappedHold;

    const pad = navigator.getGamepads?.().find((each) => each?.connected);
    if (pad) {
      const [px = 0, py = 0] = pad.axes;
      const pressed = (button: number): boolean => pad.buttons[button]?.pressed ?? false;
      if (
        (Math.hypot(px, py) > 0.22 || pad.buttons.some((b) => b.pressed)) &&
        !document.body.classList.contains('pad')
      ) {
        document.body.classList.remove('touch');
        document.body.classList.add('pad');
      }
      if (!x && !y) {
        if (Math.hypot(px, py) > 0.22) [x, y] = [px, py];
        else {
          if (pressed(14)) x -= 1;
          if (pressed(15)) x += 1;
          if (pressed(12)) y -= 1;
          if (pressed(13)) y += 1;
        }
      }
      const held = new Set(pad.buttons.flatMap(({ pressed }, i) => (pressed ? [i] : [])));
      if (Math.abs(py) > 0.6) held.add(py < 0 ? 12 : 13);
      else if (Math.abs(px) > 0.6) held.add(px < 0 ? 14 : 15);
      const fresh = [...held].filter((button) => !this.padHeld.has(button));
      this.padHeld = held;
      if (fresh.includes(0)) this.isDashing = true;
      for (const button of fresh) this.onPad(button);
      hold ||= pressed(2) || pressed(6);
      shoot ||= pressed(1) || pressed(7);
    }
    const length = Math.max(1, Math.hypot(x, y));
    return { x: x / length, y: y / length, shoot, hold, dash: this.isDashing };
  }

  /** The simulation has acted on the latest buffered taps (dash, shoot, catch). */
  spent(): void {
    this.isDashing = false;
    this.tappedShoot = false;
    this.tappedHold = false;
  }
}
