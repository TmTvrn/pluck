// Keyboard, mouse, touch and gamepad, reduced to one direction and one button.
import type { Intent } from './sim.ts';

const MOVE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const HOLD = new Set(['Space', 'KeyX', 'KeyZ', 'Enter', 'ShiftLeft', 'ShiftRight']);

export class Input {
  device: 'keys' | 'mouse' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  onKey: (code: string) => void = () => {};
  onPress: () => void = () => {};
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, down: false };
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | undefined;
  private wing: number | undefined;
  private padHeld = false;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (MOVE[e.code] || HOLD.has(e.code)) { e.preventDefault(); this.device = 'keys'; }
      if (e.repeat) return;
      this.keys.add(e.code);
      if (HOLD.has(e.code)) this.onPress(); else this.onKey(e.code);
    });
    window.addEventListener('keyup', (e) => { if (e.key === 'Meta') this.clear(); this.keys.delete(e.code); });
    target.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch') {
        this.device = 'touch';
        if (e.clientX < window.innerWidth / 2 && !this.stick) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        else this.wing = e.pointerId;
      } else { this.device = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.down = true; }
      this.onPress();
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') { if (Math.hypot(e.movementX, e.movementY) > 1) this.device = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; return; }
      const s = this.stick; if (s?.id !== e.pointerId) return;
      s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
      const d = Math.hypot(s.dx, s.dy); if (d > 56) { s.x += s.dx * (1 - 56 / d); s.y += s.dy * (1 - 56 / d); }
    });
    const up = (e: PointerEvent): void => { if (e.pointerType !== 'touch') this.mouse.down = false; if (this.stick?.id === e.pointerId) this.stick = undefined; if (this.wing === e.pointerId) this.wing = undefined; };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  clear(): void { this.keys.clear(); this.mouse.down = false; this.stick = undefined; this.wing = undefined; }

  /** `moth` is the moth's position on screen, so a cursor can lead it. */
  read(moth: { x: number; y: number }, scale: number): Intent {
    let x = 0; let y = 0; let hold = this.wing !== undefined || this.mouse.down;
    for (const k of this.keys) { const m = MOVE[k]; if (m) { x += m[0]; y += m[1]; } if (HOLD.has(k)) hold = true; }
    const pad = navigator.getGamepads?.().find((p) => p);
    if (pad) {
      const px = pad.axes[0] ?? 0; const py = pad.axes[1] ?? 0; const held = pad.buttons.slice(0, 8).some((b) => b.pressed);
      if (Math.hypot(px, py) > 0.2) { x = px; y = py; this.device = 'pad'; }
      if (held) { hold = true; if (!this.padHeld) { this.device = 'pad'; this.onPress(); } }
      this.padHeld = held;
    }
    if (this.device === 'mouse' && !x && !y) { x = (this.mouse.x - moth.x) / (55 * scale); y = (this.mouse.y - moth.y) / (55 * scale); }
    if (this.device === 'touch' && this.stick) { x = this.stick.dx / 40; y = this.stick.dy / 40; }
    const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } else if (d < 0.08) { x = 0; y = 0; }
    return { x, y, hold };
  }
}
