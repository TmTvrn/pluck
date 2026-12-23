// Keyboard: arrows, and Z X C for dart, wings, mend. Everything else gets the
// same three verbs from fewer buttons: a quick tap of the wings darts.
import type { Intent } from './sim.ts';

const MOVE: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
const HOLD = new Set(['Space', 'KeyX']);
const ACT = new Set(['Space', 'KeyX', 'KeyZ', 'KeyC', 'Enter']);

export class Input {
  device: 'keys' | 'mouse' | 'touch' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  onKey: (code: string) => void = () => {};
  onPress: () => void = () => {};
  private keys = new Set<string>();
  private mouse = { x: 0, y: 0, down: false };
  private stick: { id: number; x: number; y: number; dx: number; dy: number } | undefined;
  private wing: number | undefined;
  private noTap = false; // remembered through the release
  private padHeld = false;
  private padWas = [false, false, false];
  // Presses wait here until the game has taken them, however quick they were.
  private dart = false; private mend = false; private tapped = false;

  constructor(target: HTMLElement) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (MOVE[e.code] || ACT.has(e.code)) { e.preventDefault(); this.device = 'keys'; }
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyZ') this.dart = true;
      if (e.code === 'KeyC') this.mend = true;
      if (HOLD.has(e.code)) this.tapped = true;
      this.onKey(e.code); if (ACT.has(e.code)) this.onPress();
    });
    window.addEventListener('keyup', (e) => { if (e.key === 'Meta') this.clear(); this.keys.delete(e.code); });
    target.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (e.pointerType === 'touch') {
        this.device = 'touch';
        if (e.clientX < window.innerWidth / 2 && !this.stick) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
        else if (this.wing !== undefined) this.mend = true; // a second tap while the wings are held
        else { this.wing = e.pointerId; this.tapped = true; }
      } else if (e.button === 2) { this.device = 'mouse'; this.mend = true; return; }
      else { this.tapped = true; this.device = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.down = true; }
      this.onPress();
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') { if (Math.hypot(e.movementX, e.movementY) > 1) this.device = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; return; }
      const s = this.stick; if (s?.id !== e.pointerId) return;
      s.dx = e.clientX - s.x; s.dy = e.clientY - s.y;
      const d = Math.hypot(s.dx, s.dy); if (d > 56) { s.x += s.dx * (1 - 56 / d); s.y += s.dy * (1 - 56 / d); }
    });
    const up = (e: PointerEvent): void => { if (e.pointerType !== 'touch' && e.button !== 2) this.mouse.down = false; if (this.stick?.id === e.pointerId) this.stick = undefined; if (this.wing === e.pointerId) this.wing = undefined; };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    target.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** The game ran a tick: those presses are spent. */
  spent(): void { this.dart = false; this.mend = false; this.tapped = false; }
  clear(): void { this.spent(); this.keys.clear(); this.mouse.down = false; this.stick = undefined; this.wing = undefined; }

  /** `moth` is the moth's position on screen, so a cursor can lead it. */
  read(moth: { x: number; y: number }, scale: number): Intent {
    let x = 0; let y = 0; let hold = this.wing !== undefined || this.mouse.down || this.tapped;
    for (const k of this.keys) { const m = MOVE[k]; if (m) { x += m[0]; y += m[1]; } if (HOLD.has(k)) hold = true; }
    const pad = navigator.getGamepads?.().find((p) => p);
    if (pad) {
      const px = pad.axes[0] ?? 0; const py = pad.axes[1] ?? 0; const down = [0, 1, 2].map((i) => Boolean(pad.buttons[i]?.pressed)); const held = down[0]!;
      if (down[1] && !this.padWas[1]) this.dart = true;
      if (down[2] && !this.padWas[2]) this.mend = true;
      this.padWas = down;
      if (Math.hypot(px, py) > 0.2) { x = px; y = py; this.device = 'pad'; }
      if (held) { hold = true; if (!this.padHeld) { this.device = 'pad'; this.onPress(); } }
      this.padHeld = held;
    }
    if (this.device === 'mouse' && !x && !y) { x = (this.mouse.x - moth.x) / (55 * scale); y = (this.mouse.y - moth.y) / (55 * scale); }
    if (this.device === 'touch' && this.stick) { x = this.stick.dx / 40; y = this.stick.dy / 40; }
    const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } else if (d < 0.08) { x = 0; y = 0; }
    const noTap = this.device === 'pad' || this.keys.has('KeyX');
    if (hold) this.noTap = noTap;
    return { x, y, hold, dart: this.dart, mend: this.mend, noTap: this.noTap };
  }
}
