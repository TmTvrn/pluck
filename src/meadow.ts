// The meadow around the castle: a thousand-odd blades of paper grass on
// springs. It is only for show, but it is how the player sees the song.
import { TAU, rng } from './score.ts';
import { PAPER, VOICE, mix } from './color.ts';
import type { Palette } from './color.ts';
import { TUNE, polar, turnTo } from './sim.ts';
import type { Game } from './sim.ts';

interface Wave { x: number; y: number; r: number; speed: number; push: number; tint: number; reach: number; }

export class Meadow {
  private n = 0;
  private x: number[] = []; private y: number[] = []; private r: number[] = []; private a: number[] = []; private lean: number[] = [];
  private bx!: Float32Array; private by!: Float32Array; private vx!: Float32Array; private vy!: Float32Array; private heat!: Float32Array; private tint!: Int8Array;
  private waves: Wave[] = [];
  private inks: string[] = []; private inkKey = '';

  constructor() {
    const random = rng(9);
    for (let ring = 188; ring < 384; ring += 12.5) {
      if (Math.abs(ring - TUNE.chordRadius) < 12) continue; // the mown path
      const count = Math.floor(ring * TAU / 16);
      for (let i = 0; i < count; i++) { const a = ((i + random() * 0.8) / count) * TAU; const r = ring + (random() - 0.5) * 9; this.a.push(a); this.r.push(r); this.x.push(Math.sin(a) * r); this.y.push(-Math.cos(a) * r); this.lean.push(random() * 1.2 - 0.6); }
    }
    this.n = this.x.length; const f = (): Float32Array => new Float32Array(this.n);
    this.bx = f(); this.by = f(); this.vx = f(); this.vy = f(); this.heat = f(); this.tint = new Int8Array(this.n).fill(3);
  }

  /** A ring of wind from a point. tint -1 leaves no colour behind. */
  wave(x: number, y: number, from: number, speed: number, push: number, tint: number, reach = 420): void { if (this.waves.length < 24) this.waves.push({ x, y, r: from, speed, push, tint, reach }); }

  update(dt: number, t: number, g: Game, calm: boolean, breath: number): void {
    const { n, x, y, r, a, bx, by, vx, vy, heat, tint } = this;
    const m = g.moth; const flying = g.state !== 'title'; const speed = Math.hypot(m.vx, m.vy); const me = polar(m.x, m.y);
    const cool = Math.exp(-dt * 1.9); const damp = Math.exp(-dt * 5.5); const move = calm ? 0 : 1;
    for (let i = 0; i < n; i++) {
      heat[i]! *= cool;
      for (const q of g.notes) {
        const d = q.r - r[i]!; if (d < -6 || d > 12) continue; const w = TUNE.width[q.voice]!; if (Math.abs(turnTo(q.angle, a[i]!)) > w + 0.02) continue;
        heat[i] = 1; tint[i] = q.voice; vx[i]! += (x[i]! / r[i]!) * 420 * dt * move; vy[i]! += (y[i]! / r[i]!) * 420 * dt * move;
      }
      if (flying && Math.abs(r[i]! - me.r) < 46) { const dx = x[i]! - m.x; const dy = y[i]! - m.y; const d = Math.hypot(dx, dy); if (d < 44) { const k = (1 - d / 44) * (180 + speed * 1.6) * dt * move; vx[i]! += (dx / (d + 1)) * k; vy[i]! += (dy / (d + 1)) * k; if (g.open && heat[i]! < 0.4) { heat[i] = 0.4; tint[i] = 3; } } }
      for (const w of this.waves) { const dx = x[i]! - w.x; const dy = y[i]! - w.y; const d = Math.hypot(dx, dy); if (d > w.reach || Math.abs(d - w.r) > 17) continue; const k = (1 - d / w.reach * 0.6) * w.push; vx[i]! += (dx / (d + 1)) * k * 9 * dt * 60 * 0.12 * move; vy[i]! += (dy / (d + 1)) * k * 9 * dt * 60 * 0.12 * move; if (w.tint >= 0 && heat[i]! < 0.85) { heat[i] = Math.min(1, k / 7) * (1 - 0.65 * d / w.reach); tint[i] = w.tint; } }
      if (breath > 0 && Math.abs(breath - r[i]!) < 26) { vx[i]! += x[i]! / r[i]! * 900 * dt * move; vy[i]! += y[i]! / r[i]! * 900 * dt * move; heat[i] = 0.9; tint[i] = 3; }
      // A slow night wind, and the spring home.
      const gust = Math.sin(x[i]! * 0.011 + t * 0.8) * Math.sin(y[i]! * 0.013 - t * 0.55) * 1.6 * move;
      vx[i]! += (-bx[i]! * 95 + gust * 60) * dt; vy[i]! += (-by[i]! * 95 + gust * 22) * dt; vx[i]! *= damp; vy[i]! *= damp;
      bx[i] = Math.max(-11, Math.min(11, bx[i]! + vx[i]! * dt)); by[i] = Math.max(-11, Math.min(11, by[i]! + vy[i]! * dt));
    }
    for (const w of this.waves) w.r += w.speed * dt; this.waves = this.waves.filter((w) => w.r < w.reach);
  }

  /** Batched by colour: at rest two near-ground greens-of-the-night, else a voice in three strengths. */
  draw(c: CanvasRenderingContext2D, ground: string, p: Palette, lift: number): void {
    const key = ground + p.name;
    if (key !== this.inkKey) { this.inkKey = key; this.inks = [mix(ground, p.shadow, 0.3), mix(ground, PAPER, lift)]; for (const v of VOICE) for (const k of [0.3, 0.58, 0.9]) this.inks.push(mix(ground, v, k)); }
    const { n, x, y, bx, by, heat, tint, lean } = this; const paths = this.inks.map(() => new Path2D());
    for (let i = 0; i < n; i++) {
      const h = heat[i]!; const b = h < 0.12 ? i & 1 : 2 + tint[i]! * 3 + (h > 0.7 ? 2 : h > 0.36 ? 1 : 0); const q = paths[b]!; const px = x[i]!; const py = y[i]!;
      q.moveTo(px, py + 3); q.quadraticCurveTo(px + bx[i]! * 0.3, py - 4, px + lean[i]! * 5 + Math.sin(px * 0.018 + py * 0.027) * 5.5 + bx[i]!, py - 8 + by[i]! * 0.8);
    }
    c.lineWidth = 2.6; c.lineCap = 'round'; paths.forEach((q, i) => { c.strokeStyle = this.inks[i]!; c.stroke(q); });
  }
}
