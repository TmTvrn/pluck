// OWNER: Papermaker. The map's printed graticule, on springs. It is how you see force: impacts ripple it, wakes comb it,
// a castle's pull sags and twists it, and for a moment it carries the colour of the power that disturbed it.
import type { Power, World } from '../types.ts';
import { POWERS } from '../types.ts';
import { POWER_COLOR, ROLE, mix } from '../color.ts';
import type { Frame } from './kit.ts';

const GAP = 46; const NX = 96; const NY = 64; const N = NX * NY; // a window onto an endless grid: nodes are reused as the view moves
const STIFF = 46; const DAMP = 5.2; const MOST = GAP * 0.44; // past half a cell the lines would cross
export type Ink = Power | 'you' | 'none';
interface Wave { x: number; y: number; r: number; speed: number; push: number; reach: number; ink: number; }
const inkOf = (i: Ink): number => i === 'none' ? -1 : i === 'you' ? 5 : POWERS.indexOf(i);

export class Grid {
  private dx = new Float32Array(N); private dy = new Float32Array(N); private vx = new Float32Array(N); private vy = new Float32Array(N); private heat = new Float32Array(N); private ink = new Int8Array(N);
  private gx = new Int32Array(N).fill(1 << 30); private gy = new Int32Array(N).fill(1 << 30); private waves: Wave[] = [];
  private i0 = 0; private j0 = 0; private i1 = 0; private j1 = 0;
  private at(i: number, j: number): number { const k = (((j % NY) + NY) % NY) * NX + (((i % NX) + NX) % NX); if (this.gx[k] !== i || this.gy[k] !== j) { this.gx[k] = i; this.gy[k] = j; this.dx[k] = this.dy[k] = this.vx[k] = this.vy[k] = this.heat[k] = 0; } return k; }

  /** A ring of force rolling out from a point. Negative push draws the lines in. */
  wave(x: number, y: number, push: number, reach: number, ink: Ink = 'none', speed = 620): void { if (this.waves.length < 28) this.waves.push({ x, y, r: 0, speed, push, reach, ink: inkOf(ink) }); }
  /** Something passing through: shoves the nearest lines along its own direction. */
  comb(x: number, y: number, vx: number, vy: number, reach: number, ink: Ink, heat: number): void {
    const n = Math.ceil(reach / GAP); const ci = Math.round(x / GAP); const cj = Math.round(y / GAP); const c = inkOf(ink);
    for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) { if (i < this.i0 || i > this.i1 || j < this.j0 || j > this.j1) continue; const d = Math.hypot(i * GAP - x, j * GAP - y); if (d > reach) continue; const k = this.at(i, j); const q = 1 - d / reach; this.vx[k]! += vx * q; this.vy[k]! += vy * q; if (c >= 0 && heat * q > this.heat[k]!) { this.heat[k] = heat * q; this.ink[k] = c; } }
  }

  update(f: Frame, w: World): void {
    const dt = Math.min(f.dt, 1 / 30); const v = f.view;
    this.i0 = Math.floor(v.x0 / GAP) - 1; this.i1 = Math.min(this.i0 + NX - 1, Math.ceil(v.x1 / GAP) + 1); this.j0 = Math.floor(v.y0 / GAP) - 1; this.j1 = Math.min(this.j0 + NY - 1, Math.ceil(v.y1 / GAP) + 1);
    if (!dt) return;
    const pulls = w.castles.filter((c) => c.awake && c.shutAt === undefined && Math.abs(c.x - f.cam.x) < 1300 && Math.abs(c.y - f.cam.y) < 1100).map((c) => ({ x: c.x, y: c.y, deep: (13 + c.eye.phase * 5) * (f.calm ? 0.5 : 1 + 0.12 * Math.sin(f.t * (1.6 + c.eye.phase))) * (c.eye.mood === 'aiming' ? 1.3 : 1), twist: 7 * Math.sign(c.rings[c.rings.length - 1]?.speed || 1) * (1 + c.eye.phase * 0.5) }));
    const damp = Math.exp(-DAMP * dt); const cool = Math.exp(-dt * 2.1); const loud = f.calm ? 0.35 : 1;
    for (let j = this.j0; j <= this.j1; j++) for (let i = this.i0; i <= this.i1; i++) {
      const k = this.at(i, j); const x = i * GAP; const y = j * GAP; let tx = 0; let ty = 0;
      for (const p of pulls) { const ax = p.x - x; const ay = p.y - y; const d2 = ax * ax + ay * ay; if (d2 > 490000) continue; const d = Math.sqrt(d2) + 1; const g = Math.exp(-d2 / 110000) * Math.min(1, d / 120); tx += (ax * p.deep - ay * p.twist) / d * g; ty += (ay * p.deep + ax * p.twist) / d * g; }
      for (const q of this.waves) { const ax = x - q.x; const ay = y - q.y; const d = Math.hypot(ax, ay); if (d > q.reach || d < q.r - 62 || d > q.r + 12) continue; const s = (1 - d / q.reach) * q.push * 52 * dt * loud; this.vx[k]! += ax / (d + 1) * s; this.vy[k]! += ay / (d + 1) * s; const h = Math.min(1, Math.abs(q.push) / 9) * (1 - 0.7 * d / q.reach); if (q.ink >= 0 && h > this.heat[k]!) { this.heat[k] = h; this.ink[k] = q.ink; } }
      let vx = (this.vx[k]! + (tx - this.dx[k]!) * STIFF * dt) * damp; let vy = (this.vy[k]! + (ty - this.dy[k]!) * STIFF * dt) * damp;
      let x1 = this.dx[k]! + vx * dt; let y1 = this.dy[k]! + vy * dt; const m = Math.hypot(x1, y1); if (m > MOST) { x1 *= MOST / m; y1 *= MOST / m; vx *= 0.6; vy *= 0.6; }
      this.vx[k] = vx; this.vy[k] = vy; this.dx[k] = x1; this.dy[k] = y1; this.heat[k]! *= cool;
    }
    for (const q of this.waves) q.r += q.speed * dt; this.waves = this.waves.filter((q) => q.r < q.reach);
  }

  /** Quiet lines first in one stroke, then only the pieces that are carrying a colour. */
  draw(f: Frame): void {
    const { c, g } = f; const step = f.px > 1.5 / (devicePixelRatio || 1) && f.view.x1 - f.view.x0 > 2300 ? 2 : 1; const { dx, dy, heat, ink } = this;
    const hot: Path2D[][] = []; const i0 = this.i0 - (step === 2 && this.i0 % 2 ? 1 : 0); const j0 = this.j0 - (step === 2 && this.j0 % 2 ? 1 : 0);
    const warm = (a: number, b: number, x0: number, y0: number, x1: number, y1: number): void => { const h = Math.max(heat[a]!, heat[b]!); if (h < 0.1) return; const n = ink[heat[a]! > heat[b]! ? a : b]!; const l = h > 0.62 ? 2 : h > 0.3 ? 1 : 0; const p = ((hot[n] ??= [])[l] ??= new Path2D()); p.moveTo(x0, y0); p.lineTo(x1, y1); };
    c.beginPath();
    for (let j = j0; j <= this.j1; j += step) { let pk = -1; let px = 0; let py = 0; for (let i = i0; i <= this.i1; i += step) { const k = this.at(i, j); const x = i * GAP + dx[k]!; const y = j * GAP + dy[k]!; if (pk < 0) c.moveTo(x, y); else { c.lineTo(x, y); warm(pk, k, px, py, x, y); } pk = k; px = x; py = y; } }
    for (let i = i0; i <= this.i1; i += step) { let pk = -1; let px = 0; let py = 0; for (let j = j0; j <= this.j1; j += step) { const k = this.at(i, j); const x = i * GAP + dx[k]!; const y = j * GAP + dy[k]!; if (pk < 0) c.moveTo(x, y); else { c.lineTo(x, y); warm(pk, k, px, py, x, y); } pk = k; px = x; py = y; } }
    c.strokeStyle = g.paper; c.globalAlpha = 0.17; c.lineWidth = Math.max(1, f.px); c.stroke();
    hot.forEach((levels, n) => levels.forEach((p, l) => { c.strokeStyle = mix(g.near, n === 5 ? ROLE.shipAccent : POWER_COLOR[POWERS[n]!], [0.35, 0.6, 0.85][l]!); c.globalAlpha = [0.45, 0.65, 0.85][l]!; c.lineWidth = [1.3, 1.8, 2.4][l]!; c.stroke(p); })); c.globalAlpha = 1;
  }
}
