// OWNER: Spark. Weight: held frames, slow motion, a tremor that rolls, a shove of the camera and a zoom punch.
// This game is in constant contact, so the scale is set by its smallest hits: a bumper barely moves the picture, a freed Hold moves everything.
import { clamp } from '../../types.ts';
interface Tremor {
  age: number;
  life: number;
  power: number;
  dx: number;
  dy: number;
  seed: number;
}
/** Sines that never line up, so a shake rolls instead of rattling. */
const noise = (t: number): number =>
  Math.sin(t * 17.1) * 0.43 + Math.sin(t * 31.7) * 0.27 + Math.sin(t * 7.3) * 0.3;
export class Feel {
  readonly shake = { x: 0, y: 0, punch: 0 };
  /** Speed of the game this frame. */ rate = 1;
  /** How far a tremor may go, in ground units. */ cap = 8;
  private stop = 0;
  private wait = 0;
  private slow = 0;
  private slowFor = 1;
  private slowTo = 1;
  private tremors: Tremor[] = [];
  private kx = 0;
  private ky = 0;
  private kvx = 0;
  private kvy = 0;
  private z = 0;
  private zv = 0;
  private clock = 0;
  reset(): void {
    this.stop = this.slow = this.kx = this.ky = this.kvx = this.kvy = this.z = this.zv = 0;
    this.rate = 1;
    this.cap = 8;
    this.tremors.length = 0;
    this.shake.x = this.shake.y = this.shake.punch = 0;
  }
  pace(dt: number, calm: boolean): number {
    this.wait = Math.max(0, this.wait - dt);
    if (calm) {
      this.stop = this.slow = 0;
      return (this.rate = 1);
    }
    if (this.stop > 0) {
      this.stop -= dt;
      return (this.rate = 0);
    }
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - dt);
      const t = 1 - this.slow / this.slowFor;
      return (this.rate = this.slowTo + (1 - this.slowTo) * t * t);
    }
    return (this.rate = 1);
  }
  /** A held frame. Small ones share a cooldown, so a run of bumpers stays fluid. */
  hold(s: number): void {
    if (s < 0.045) {
      if (this.wait > 0) return;
      this.wait = 0.24;
    }
    this.stop = Math.max(this.stop, s);
  }
  linger(s: number, to: number): void {
    if (s < this.slow) return;
    this.slow = this.slowFor = s;
    this.slowTo = to;
  }
  /** With a direction (0 up, clockwise), four fifths of it runs along the blow. */
  rock(power: number, life: number, angle?: number): void {
    if (this.tremors.length > 7) this.tremors.shift();
    this.tremors.push({
      age: 0,
      life,
      power,
      dx: angle === undefined ? 0 : Math.sin(angle),
      dy: angle === undefined ? 0 : -Math.cos(angle),
      seed: Math.random() * 90,
    });
  }
  kick(angle: number, v: number): void {
    this.kvx += Math.sin(angle) * v * 22;
    this.kvy -= Math.cos(angle) * v * 22;
  }
  punch(v: number): void {
    this.zv += v * 14;
  }
  update(real: number, calm: boolean): void {
    const dt = Math.min(0.05, real);
    this.clock += dt;
    let x = 0;
    let y = 0;
    for (let i = this.tremors.length - 1; i >= 0; i--) {
      const q = this.tremors[i]!;
      q.age += dt;
      if (q.age >= q.life) {
        this.tremors.splice(i, 1);
        continue;
      }
      const k = q.power * (1 - q.age / q.life) ** 2;
      const t = (this.clock + q.seed) * 1.9;
      const a = noise(t) * k;
      const b = noise(t + 40) * k;
      if (q.dx || q.dy) {
        x += q.dx * a - q.dy * b * 0.25;
        y += q.dy * a + q.dx * b * 0.25;
      } else {
        x += a;
        y += b;
      }
    }
    const n = Math.max(1, Math.round(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.kvx += (-this.kx * 520 - this.kvx * 30) * h;
      this.kvy += (-this.ky * 520 - this.kvy * 30) * h;
      this.kx += this.kvx * h;
      this.ky += this.kvy * h;
      this.zv += (-this.z * 260 - this.zv * 20) * h;
      this.z += this.zv * h;
    }
    if (calm) {
      this.shake.x = this.shake.y = this.shake.punch = 0;
      return;
    }
    const l = Math.hypot(x, y);
    const s = l > this.cap ? this.cap / l : 1;
    this.shake.x = x * s + clamp(this.kx, -14, 14);
    this.shake.y = y * s + clamp(this.ky, -14, 14);
    this.shake.punch = clamp(this.z, -0.05, 0.08);
  }
}
