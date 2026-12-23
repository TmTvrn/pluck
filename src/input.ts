// OWNER: Mechanic. Keyboard first (arrows, Z X C), then gamepad and touch. Presses are latched until spent().
import type { Intent } from './types.ts';
const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
/** Keys that act. They start and continue; every other key goes to onKey. */
const ACTS = new Set(['KeyZ', 'KeyX', 'KeyC', 'Space', 'Enter', 'NumpadEnter']);
/** How far a thumb pushes the touch stick, in pixels. */
const STICK = 58;
interface Finger {
  id: number;
  x: number;
  y: number;
  at: number;
  far: boolean;
}
export class Input {
  onKey: (code: string) => void = () => {};
  onPress: () => void = () => {};
  device: 'keys' | 'touch' | 'pad' = 'keys';
  /** The floating thumb stick, for whoever draws it: where it began and where it points, -1..1. */
  stick: { x: number; y: number; dx: number; dy: number } | undefined;
  /** Keys down now, and keys pressed since the simulation last looked: a tap shorter than a frame still counts. */
  private keys = new Set<string>();
  private taps = new Set<string>();
  private order: Record<string, number> = {};
  private count = 0;
  private surge = false;
  private wear = false;
  private fieldTap = false;
  private pad: boolean[] = [];
  private padAxis = { x: 0, y: 0 };
  private thumb: Finger | undefined;
  private field: Finger | undefined;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const act = ACTS.has(e.code);
      const arrow = ARROWS.has(e.code);
      // A button reached with Tab keeps its own Enter and Space.
      if (
        (e.code === 'Space' || e.code === 'Enter') &&
        e.target instanceof Element &&
        e.target.closest('button,a,input,select')?.matches(':focus-visible')
      )
        return;
      if (act || arrow) e.preventDefault();
      if (e.repeat) return;
      this.device = 'keys';
      if (act || arrow) {
        this.keys.add(e.code);
        this.taps.add(e.code);
        this.order[e.code] = ++this.count;
      }
      if (e.code === 'KeyZ') this.surge = true;
      if (e.code === 'KeyC') this.wear = true;
      if (act) this.onPress();
      else this.onKey(e.code);
    });
    // macOS never sends keyup for keys let go while Command is down, so Command itself lets go of everything.
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Meta') this.clear();
      else this.keys.delete(e.code);
    });
    window.addEventListener('blur', () => this.clear());
    this.listenTouch(target);
  }
  /** The simulation has acted on what read() last returned. */
  spent(): void {
    this.surge = this.wear = this.fieldTap = false;
    this.taps.clear();
  }
  clear(): void {
    this.keys.clear();
    this.thumb = this.field = this.stick = undefined;
    this.spent();
  }

  read(): Intent {
    const down = (k: string): boolean => this.keys.has(k) || this.taps.has(k);
    // Of two opposite arrows the newer one speaks; the older is heard again when it lifts.
    const axis = (minus: string, plus: string): number =>
      down(minus) && down(plus)
        ? Math.sign((this.order[plus] ?? 0) - (this.order[minus] ?? 0))
        : Number(down(plus)) - Number(down(minus));
    let x = axis('ArrowLeft', 'ArrowRight');
    let y = axis('ArrowUp', 'ArrowDown');
    if (x && y) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    let field = down('KeyX') || down('Space') || this.field !== undefined || this.fieldTap;
    if (this.stick && !x && !y) {
      x = this.stick.dx;
      y = this.stick.dy;
    }
    const pad = this.readPad();
    if (pad) {
      if (!x && !y) {
        x = pad.x;
        y = pad.y;
      }
      field ||= pad.field || this.fieldTap;
    }
    return { x, y, field, surge: this.surge, wear: this.wear };
  }

  private readPad(): { x: number; y: number; field: boolean } | undefined {
    const pad =
      typeof navigator.getGamepads === 'function'
        ? [...navigator.getGamepads()].find((p) => p?.connected && p.buttons.length > 3)
        : undefined;
    if (!pad) return undefined;
    const b = pad.buttons.map((q) => q.pressed);
    const was = this.pad;
    const hit = (n: number): boolean => b[n] === true && was[n] !== true;
    const num = (n: number): number => Number(b[n] ?? false);
    let x = pad.axes[0] ?? 0;
    let y = pad.axes[1] ?? 0;
    const len = Math.hypot(x, y);
    const dead = 0.22;
    if (len < dead) x = y = 0;
    else {
      const k = Math.min(1, (len - dead) / (0.92 - dead)) / len;
      x *= k;
      y *= k;
    }
    const hx = num(15) - num(14);
    const hy = num(13) - num(12);
    if (hx || hy) {
      const k = hx && hy ? Math.SQRT1_2 : 1;
      x = hx * k;
      y = hy * k;
    }
    if (hit(0) || hit(5) || hit(7)) this.fieldTap = true;
    if (hit(1) || hit(4) || hit(6)) this.surge = true;
    if (hit(2) || hit(3)) this.wear = true;
    // Menus hear the stick as arrow keys.
    const ax = Math.abs(x) > 0.6 ? Math.sign(x) : 0;
    const ay = Math.abs(y) > 0.6 ? Math.sign(y) : 0;
    const old = this.padAxis;
    this.padAxis = { x: ax, y: ay };
    this.pad = b;
    if (b.some(Boolean) || x || y) this.device = 'pad';
    if (ax && ax !== old.x) this.onKey(ax > 0 ? 'ArrowRight' : 'ArrowLeft');
    if (ay && ay !== old.y) this.onKey(ay > 0 ? 'ArrowDown' : 'ArrowUp');
    if (!was[9] && b[9]) this.onKey('KeyP');
    if ((!was[0] && b[0]) || (!was[1] && b[1]) || (!was[2] && b[2]) || (!was[3] && b[3])) this.onPress();
    return { x, y, field: Boolean(b[0] || b[5] || b[7]) };
  }

  /** Left half: a stick that begins wherever the thumb lands. Right half: hold for the field, flick a tap to surge, second finger to wear. */
  private listenTouch(target: HTMLElement): void {
    target.style.touchAction = 'none';
    target.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.onPress();
        return;
      }
      e.preventDefault();
      this.device = 'touch';
      const f = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), far: false };
      const left = e.clientX < innerWidth / 2;
      if (left && !this.thumb) {
        this.thumb = f;
        this.stick = { x: f.x, y: f.y, dx: 0, dy: 0 };
      } else if (!left && !this.field) {
        this.field = f;
        this.fieldTap = true;
      } else if (!left) this.wear = true;
      this.onPress();
    });
    window.addEventListener('pointermove', (e) => {
      if (
        this.field?.id === e.pointerId &&
        Math.hypot(e.clientX - this.field.x, e.clientY - this.field.y) > 24
      )
        this.field.far = true;
      const f = this.thumb;
      if (!f || f.id !== e.pointerId) return;
      let dx = e.clientX - f.x;
      let dy = e.clientY - f.y;
      const len = Math.hypot(dx, dy);
      // The stick trails the thumb, so turning back answers at once however far it has wandered.
      if (len > STICK) {
        f.x += dx * (1 - STICK / len);
        f.y += dy * (1 - STICK / len);
        dx *= STICK / len;
        dy *= STICK / len;
      }
      const k = len < 11 ? 0 : 1 / STICK;
      this.stick = { x: f.x, y: f.y, dx: dx * k, dy: dy * k };
    });
    const up = (e: PointerEvent): void => {
      if (this.thumb?.id === e.pointerId) this.thumb = this.stick = undefined;
      if (this.field?.id === e.pointerId) {
        if (e.type === 'pointerup' && !this.field.far && performance.now() - this.field.at < 170)
          this.surge = true;
        this.field = undefined;
      }
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }
}
