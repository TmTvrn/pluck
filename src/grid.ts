import { CONFIG } from './config';

// A cosmetic spring grid behind the arena. Each point is anchored to a rest
// position that sags toward the reactor (a gravity well), and impacts push
// points radially so shockwaves ripple outward and settle. Presentation only:
// it never reads or writes simulation state beyond positions it is handed.
const SPACING = 30;
const STIFFNESS = 28;
const DAMPING = 5.5;

const DEFAULT_COLOR: readonly [number, number, number] = [102, 227, 255];

export class WarpGrid {
  private readonly cols = Math.floor(CONFIG.arena.width / SPACING) + 1;
  private readonly rows = Math.floor(CONFIG.arena.height / SPACING) + 1;
  private readonly restX: Float32Array;
  private readonly restY: Float32Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly energy: Float32Array;
  private readonly disp: Float32Array;
  private readonly r: Float32Array;
  private readonly g: Float32Array;
  private readonly b: Float32Array;
  private well = 1;
  private hasGlow = false;

  constructor() {
    const count = this.cols * this.rows;
    this.restX = new Float32Array(count); this.restY = new Float32Array(count);
    this.x = new Float32Array(count); this.y = new Float32Array(count);
    this.vx = new Float32Array(count); this.vy = new Float32Array(count);
    this.energy = new Float32Array(count);
    this.disp = new Float32Array(count);
    this.r = new Float32Array(count);
    this.g = new Float32Array(count);
    this.b = new Float32Array(count);
    for (let row = 0; row < this.rows; row++) for (let col = 0; col < this.cols; col++) {
      const i = row * this.cols + col;
      this.restX[i] = this.x[i] = col * SPACING; this.restY[i] = this.y[i] = row * SPACING;
      this.r[i] = DEFAULT_COLOR[0]; this.g[i] = DEFAULT_COLOR[1]; this.b[i] = DEFAULT_COLOR[2];
    }
  }

  /** Radial push (positive) or pull (negative) with a smooth falloff and neon energy injection. */
  impulse(
    cx: number,
    cy: number,
    strength: number,
    radius: number,
    color: readonly [number, number, number] = DEFAULT_COLOR,
  ): void {
    if (radius <= 0) return;
    const r2 = radius * radius;
    const minCol = Math.max(0, Math.floor((cx - radius) / SPACING) - 1);
    const maxCol = Math.min(this.cols - 1, Math.ceil((cx + radius) / SPACING) + 1);
    const minRow = Math.max(0, Math.floor((cy - radius) / SPACING) - 1);
    const maxRow = Math.min(this.rows - 1, Math.ceil((cy + radius) / SPACING) + 1);
    const energyScale = Math.min(1, Math.abs(strength) / 260);
    const cr = color[0]; const cg = color[1]; const cb = color[2];

    for (let row = minRow; row <= maxRow; row++) {
      const rowOffset = row * this.cols;
      for (let col = minCol; col <= maxCol; col++) {
        const i = rowOffset + col;
        const dx = this.x[i]! - cx; const dy = this.y[i]! - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= r2) continue;
        const d = Math.sqrt(d2) || 1;
        const falloff = 1 - d / radius;
        const falloff2 = falloff * falloff;
        const kick = strength * falloff2;
        this.vx[i]! += (dx / d) * kick; this.vy[i]! += (dy / d) * kick;

        const inject = energyScale * falloff2;
        if (inject > 0) {
          const prev = this.energy[i]!;
          const total = prev + inject;
          const w = inject / total;
          this.r[i] = this.r[i]! + (cr - this.r[i]!) * w;
          this.g[i] = this.g[i]! + (cg - this.g[i]!) * w;
          this.b[i] = this.b[i]! + (cb - this.b[i]!) * w;
          const next = Math.min(1.6, total);
          this.energy[i] = next;
          if (next > 0.06) this.hasGlow = true;
        }
      }
    }
  }

  /** Depth of the reactor's gravity well; deeper as the core destabilises. */
  setWell(depth: number): void { this.well = depth; }

  update(dt: number, time: number): void {
    const step = Math.min(dt, 1 / 30);
    const cx = CONFIG.castle.x; const cy = CONFIG.castle.y;
    const beat = 1 + 0.08 * Math.sin(time * 2.4);
    const decay = step * 1.9;
    let active = false;

    for (let i = 0; i < this.x.length; i++) {
      // Rest position sags toward the core with a gaussian well.
      const rx = this.restX[i]! - cx; const ry = this.restY[i]! - cy;
      const sag = 0.22 * this.well * beat * Math.exp(-(rx * rx + ry * ry) / (2 * 150 * 150));
      const targetX = this.restX[i]! - rx * sag; const targetY = this.restY[i]! - ry * sag;
      const nvx = this.vx[i]! + ((targetX - this.x[i]!) * STIFFNESS - this.vx[i]! * DAMPING) * step;
      const nvy = this.vy[i]! + ((targetY - this.y[i]!) * STIFFNESS - this.vy[i]! * DAMPING) * step;
      const nx = this.x[i]! + nvx * step;
      const ny = this.y[i]! + nvy * step;
      this.vx[i] = nvx; this.vy[i] = nvy;
      this.x[i] = nx; this.y[i] = ny;

      let e = Math.max(0, this.energy[i]! - decay);
      const speed = Math.hypot(nvx, nvy);
      if (speed > 28) {
        const velEnergy = Math.min(0.75, (speed - 28) / 240);
        if (velEnergy > e) e = velEnergy;
      }
      this.energy[i] = e;

      const d = Math.min(1, Math.hypot(nx - targetX, ny - targetY) / 32);
      this.disp[i] = d;
      if (e > 0.06 || d > 0.085) active = true;
    }
    this.hasGlow = active;
  }

  private drawGlowSegment(c: CanvasRenderingContext2D, a: number, b: number): void {
    const e = Math.max(
      0.5 * (this.energy[a]! + this.energy[b]!),
      0.35 * (this.disp[a]! + this.disp[b]!),
    );
    if (e <= 0.06) return;
    const rr = ((this.r[a]! + this.r[b]!) * 0.5) | 0;
    const gg = ((this.g[a]! + this.g[b]!) * 0.5) | 0;
    const bb = ((this.b[a]! + this.b[b]!) * 0.5) | 0;
    c.strokeStyle = `rgb(${rr},${gg},${bb})`;
    c.globalAlpha = Math.min(0.85, e * 0.72);
    c.lineWidth = 1.2 + Math.min(1.6, e * 1.2);
    c.beginPath();
    c.moveTo(this.x[a]!, this.y[a]!);
    c.lineTo(this.x[b]!, this.y[b]!);
    c.stroke();
  }

  draw(c: CanvasRenderingContext2D, color: string, alpha: number): void {
    c.save();
    // Pass 1: crisp base grid mesh in a single batched path.
    c.strokeStyle = color; c.lineWidth = 1; c.globalAlpha = alpha;
    c.beginPath();
    for (let row = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++) {
        const i = row * this.cols + col;
        if (col === 0) c.moveTo(this.x[i]!, this.y[i]!); else c.lineTo(this.x[i]!, this.y[i]!);
      }
    }
    for (let col = 0; col < this.cols; col++) {
      for (let row = 0; row < this.rows; row++) {
        const i = row * this.cols + col;
        if (row === 0) c.moveTo(this.x[i]!, this.y[i]!); else c.lineTo(this.x[i]!, this.y[i]!);
      }
    }
    c.stroke();

    // Pass 2: additive neon glow on energized/displaced segments and hot lattice intersections.
    if (this.hasGlow) {
      c.globalCompositeOperation = 'lighter';
      for (let row = 0; row < this.rows; row++) {
        const rowOffset = row * this.cols;
        for (let col = 0; col < this.cols - 1; col++) {
          this.drawGlowSegment(c, rowOffset + col, rowOffset + col + 1);
        }
      }
      for (let row = 0; row < this.rows - 1; row++) {
        const rowOffset = row * this.cols;
        for (let col = 0; col < this.cols; col++) {
          const i = rowOffset + col;
          this.drawGlowSegment(c, i, i + this.cols);
        }
      }
      for (let i = 0; i < this.x.length; i++) {
        const ne = this.energy[i]!;
        if (ne <= 0.45) continue;
        const sr = (this.r[i]! + (255 - this.r[i]!) * 0.35) | 0;
        const sg = (this.g[i]! + (255 - this.g[i]!) * 0.35) | 0;
        const sb = (this.b[i]! + (255 - this.b[i]!) * 0.35) | 0;
        c.fillStyle = `rgb(${sr},${sg},${sb})`;
        c.globalAlpha = Math.min(0.95, (ne - 0.35) * 1.1);
        c.fillRect(this.x[i]! - 1.25, this.y[i]! - 1.25, 2.5, 2.5);
      }
    }
    c.restore();
  }
}
