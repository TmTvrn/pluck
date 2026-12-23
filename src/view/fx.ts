// OWNER: Spark. Debris, sparks, shocks, shake, hit stop, slow motion.
// Everything here is cut paper: flat facets that tumble, catch the light on one side and drop a hard shadow.
// Nothing glows and nothing fades. Paper arrives in a snap and leaves by folding shut.
import { TAU, angleOf, at, clamp } from '../types.ts';
import type { Castle, GameEvent, World } from '../types.ts';
import { GROUND, POWER_COLOR, ROLE, mix } from '../color.ts';
import type { Ground } from '../color.ts';
import { guarded } from '../sim/castles.ts';
import type { Frame } from './kit.ts';

type Ctx = CanvasRenderingContext2D;
const R = Math.random; // cosmetic only: nothing here feeds the game
const span = (a: number, b: number): number => a + (b - a) * R();
const out = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
const pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)]!;
/** Coherent tremor from Box Battle's camera: sines that never line up, so a shake rolls instead of rattling. */
const noise = (t: number): number => Math.sin(t * 17.1) * 0.43 + Math.sin(t * 31.7) * 0.27 + Math.sin(t * 7.3) * 0.3;
const IVORY = ROLE.ship; const IVORY_BACK = '#cbbf9f'; const MINT = ROLE.shipAccent; const WHITE = ROLE.impact; const RED = ROLE.lethal; const RED_BACK = '#8e1526';
const back = new Map<string, string>();
/** The unlit side of a paper colour. */
const under = (c: string): string => { let b = back.get(c); if (!b) { b = c === IVORY ? IVORY_BACK : c === RED ? RED_BACK : mix(c, '#120d1c', 0.42); back.set(c, b); } return b; };

const BITS = 560; const CHUNKS = 130; const STARS = 36; const RINGS = 22;
/** A scrap of paper. z is its height off the page, which only moves its shadow. */
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; spin: number; flip: number; roll: number; size: number; shape: number; drag: number; age: number; life: number; color: string; calm: number; }
/** Corner lists: shard, leaf, strip, square, torn corner. Shape 5 is a dart that points along its flight. */
const SHAPES: readonly (readonly number[])[] = [[-0.9, 0.7, 0.1, -1, 0.9, 0.6], [-1, 0.1, 0.1, -0.7, 1, 0, -0.1, 0.6], [-1.5, -0.28, 1.5, -0.34, 1.4, 0.3, -1.45, 0.26], [-0.8, -0.8, 0.8, -0.7, 0.75, 0.8, -0.7, 0.75], [-1, 0.8, -0.7, -0.9, 0.2, -0.5, 1, 0.9]];
/** A curved slab of wall in its own ring's geometry, or (arc 0) a flat hull shard. */
interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; spin: number; flip: number; roll: number; arc: number; half: number; thick: number; drag: number; age: number; life: number; top: string; side: string; lit: string; pts?: readonly number[]; }
interface Star { x: number; y: number; r: number; n: number; sharp: number; a: number; age: number; life: number; colors: readonly string[]; lean: number; dir: number; }
interface Ring { x: number; y: number; from: number; to: number; width: number; age: number; life: number; a: string; b: string; n: number; turn: number; low: boolean; }
interface Beam { x: number; y: number; a: number; len: number; w: number; age: number; life: number; color: string; core: string; }
interface Tremor { age: number; life: number; power: number; dx: number; dy: number; seed: number; }
interface Burst { n: number; dir?: number; fan?: number; v: readonly [number, number]; life: readonly [number, number]; size?: readonly [number, number]; colors: readonly string[]; shape?: number; drag?: number; off?: number; lift?: number; vx?: number; vy?: number; }
interface Finale { c: Castle; g: Ground; age: number; stage: number; great: boolean; wave: number; }
/** Secondary blasts keep the closing peaking while time is slow. From the Star Castle kill. */
const STAGES = [0.07, 0.14, 0.2, 0.3, 0.42, 0.56] as const; const WAVE_AT = 0.72;
/** Hull pieces for the fall: the ship's own facets, x across and y back from the nose. */
const HULL: readonly (readonly number[])[] = [[0, -22, 5, 2, 0, 8], [0, -22, -5, 2, 0, 8], [5, 0, 20, 14, 6, 9], [-5, 0, -20, 14, -6, 9], [0, 4, 8, 16, 0, 12], [0, 4, -8, 16, 0, 12], [3, -8, 9, 4, 2, 3], [-3, -8, -9, 4, -2, 3]];

export class Fx {
  /** Read by the coordinator every frame. Logical pixels. */
  shake = { x: 0, y: 0, zoom: 0 };
  private bits: Bit[] = []; private free: Bit[] = []; private pts = new Float64Array(BITS * 9); private lots = new Map<string, number[]>(); private chunks: Chunk[] = []; private stars: Star[] = []; private rings: Ring[] = []; private beams: Beam[] = []; private tremors: Tremor[] = [];
  private finale: Finale | undefined;
  private stop = 0; private stopWait = 0; private slow = 0; private slowFor = 1; private slowTo = 1; private rate = 1;
  private kx = 0; private ky = 0; private kvx = 0; private kvy = 0; private zoom = 0; private zv = 0; private clock = 0;
  private flash = 0; private wound = 0; private iris = 0; private irisTo = 0; private burstAt: { x: number; y: number; g: Ground; age: number; life: number; r: number } | undefined;
  private run = 0; private calm = false; private sheet: { x: number; y: number; age: number } | undefined;

  /** 1 is full speed, 0 is a hit stop. Called with real time, before the game moves. */
  pace(dt: number, calm: boolean): number {
    this.calm = calm; this.stopWait = Math.max(0, this.stopWait - dt);
    if (calm) { this.stop = this.slow = 0; return this.rate = 1; }
    if (this.stop > 0) { this.stop -= dt; return this.rate = 0; }
    if (this.slow > 0) { this.slow = Math.max(0, this.slow - dt); const t = 1 - this.slow / this.slowFor; return this.rate = this.slowTo + (1 - this.slowTo) * t * t; }
    return this.rate = 1;
  }
  /** A held frame. Small ones share a cooldown, so a chain of breaks stays fluid. */
  private hold(s: number): void { if (s < 0.045) { if (this.stopWait > 0) return; this.stopWait = 0.16; } this.stop = Math.max(this.stop, s); }
  private linger(s: number, to: number): void { if (s < this.slow) return; this.slow = this.slowFor = s; this.slowTo = to; }
  /** A tremor. With a direction, four fifths of it runs along the blow. */
  private rock(power: number, life: number, angle?: number): void { if (this.tremors.length > 7) this.tremors.shift(); this.tremors.push({ age: 0, life, power, dx: angle === undefined ? 0 : Math.sin(angle), dy: angle === undefined ? 0 : -Math.cos(angle), seed: R() * 90 }); }
  /** One shove of the camera along an angle, on a spring. */
  private kick(angle: number, v: number): void { this.kvx += Math.sin(angle) * v * 22; this.kvy -= Math.cos(angle) * v * 22; }
  private punch(v: number): void { this.zv += v * 14; }

  private bit(x: number, y: number, vx: number, vy: number, size: number, life: number, color: string, shape: number, drag: number, lift: number): void {
    let b = this.free.pop();
    if (!b) { if (this.bits.length >= BITS) return; b = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, spin: 0, flip: 0, roll: 0, size: 0, shape: 0, drag: 0, age: 0, life: 0, color: '', calm: 0 }; }
    const s = R() < 0.5 ? -1 : 1;
    Object.assign(b, { x, y, z: 2, vx, vy, vz: lift * span(0.6, 1.2), a: R() * TAU, spin: s * span(1.5, 8), flip: R() * TAU, roll: span(6, 15), size, shape, drag, age: 0, life, color, calm: R() * TAU }); this.bits.push(b);
  }
  private burst(x: number, y: number, b: Burst): void {
    const n = Math.round(b.n * (this.calm ? 0.4 : 1)); const size = b.size ?? [3, 6];
    for (let i = 0; i < n; i++) {
      const a = b.dir === undefined ? (i + R()) / n * TAU : b.dir + (R() + R() - 1) * (b.fan ?? 1); const v = span(b.v[0], b.v[1]); const o = b.off ?? 4;
      this.bit(x + Math.sin(a) * o, y - Math.cos(a) * o, Math.sin(a) * v + (b.vx ?? 0), -Math.cos(a) * v + (b.vy ?? 0), span(size[0], size[1]), span(b.life[0], b.life[1]), pick(b.colors), b.shape ?? Math.floor(R() * 5), b.drag ?? 3.4, b.lift ?? 90);
    }
  }
  private star(x: number, y: number, r: number, colors: readonly string[], life = 0.2, n = 9, sharp = 0.45, dir = 0, lean = 0): void { if (this.stars.length >= STARS) this.stars.shift(); this.stars.push({ x, y, r: r * (this.calm ? 0.7 : 1), n, sharp, a: lean ? dir : R() * TAU, age: 0, life, colors, lean, dir }); }
  private ring(x: number, y: number, from: number, to: number, width: number, life: number, a: string, b = under(a), low = false, delay = 0): void { if (this.rings.length >= RINGS) this.rings.shift(); this.rings.push({ x, y, from, to, width, age: -delay, life, a, b, n: Math.round(clamp(Math.max(from, to) / 9, 10, 64)) * 2, turn: R() * TAU, low }); }
  private slab(c: Chunk): void { if (this.chunks.length >= CHUNKS) this.chunks.shift(); this.chunks.push(c); }

  update(f: Frame, events: readonly GameEvent[]): void {
    this.calm = f.calm; const w = f.w; for (const e of events) this.on(e, f, w);
    // Paper keeps creeping through a held frame, so a stop reads as weight and not as a dropped frame.
    const dt = Math.min(0.05, f.dt) * Math.max(0.1, this.rate); const travel = f.calm ? 0.45 : 1;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i]!; b.age += dt; if (b.age >= b.life) { this.bits[i] = this.bits[this.bits.length - 1]!; this.bits.pop(); this.free.push(b); continue; }
      const k = Math.exp(-b.drag * dt); b.vx *= k; b.vy *= k; b.vz -= 260 * dt; b.z += b.vz * dt; if (b.z < 0) { b.z = 0; b.vz *= -0.25; }
      const sway = b.shape === 5 ? 0 : Math.sin(b.age * 5 + b.calm) * 14; b.x += (b.vx + sway) * dt * travel; b.y += b.vy * dt * travel; b.a += b.spin * dt * travel; b.flip += b.roll * dt * travel;
    }
    for (let i = this.chunks.length - 1; i >= 0; i--) {
      const p = this.chunks[i]!; p.age += dt; if (p.age >= p.life) { this.chunks[i] = this.chunks[this.chunks.length - 1]!; this.chunks.pop(); continue; } if (p.age < 0) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.vz -= 200 * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vz *= -0.3; p.roll *= 0.6; }
      p.x += p.vx * dt * travel; p.y += p.vy * dt * travel; p.a += p.spin * dt * travel; p.flip += p.roll * dt * travel;
      if (p.age < p.life * 0.5 && !f.calm && R() < dt * 5) this.bit(p.x, p.y, p.vx * 0.3 + span(-30, 30), p.vy * 0.3 + span(-30, 30), span(1.8, 3.4), span(0.35, 0.7), p.lit, 0, 2, 30);
    }
    const age = (a: { age: number; life: number }[]): void => { for (let i = a.length - 1; i >= 0; i--) { const q = a[i]!; q.age += dt; if (q.age >= q.life) a.splice(i, 1); } };
    age(this.stars); age(this.rings); age(this.beams); if (this.burstAt) { this.burstAt.age += dt; if (this.burstAt.age > this.burstAt.life) this.burstAt = undefined; }
    if (this.sheet) { this.sheet.age += dt; if (this.sheet.age > 1.1) this.sheet = undefined; }
    if (this.finale) this.climax(this.finale, f, dt);
    this.camera(f);
  }

  private camera(f: Frame): void {
    const dt = Math.min(0.05, f.dt); this.clock += dt; this.flash = Math.max(0, this.flash - dt); this.wound = Math.max(0, this.wound - dt * 2.4); this.iris += (this.irisTo - this.iris) * Math.min(1, dt * (this.irisTo ? 2.6 : 5));
    let x = 0; let y = 0;
    for (let i = this.tremors.length - 1; i >= 0; i--) {
      const q = this.tremors[i]!; q.age += dt; if (q.age >= q.life) { this.tremors.splice(i, 1); continue; }
      const k = q.power * (1 - q.age / q.life) ** 2; const nx = noise((this.clock + q.seed) * 2.1) * k; const ny = noise((this.clock + q.seed) * 2.1 + 40) * k;
      if (q.dx || q.dy) { x += q.dx * nx + -q.dy * ny * 0.25; y += q.dy * nx + q.dx * ny * 0.25; } else { x += nx; y += ny; }
    }
    const n = Math.max(1, Math.round(dt / 0.008)); const h = dt / n; // the springs are stiff, so step them finely
    for (let i = 0; i < n; i++) { this.kvx += (-this.kx * 520 - this.kvx * 30) * h; this.kvy += (-this.ky * 520 - this.kvy * 30) * h; this.kx += this.kvx * h; this.ky += this.kvy * h; this.zv += (-this.zoom * 260 - this.zv * 20) * h; this.zoom += this.zv * h; }
    const cap = this.finale ? 13 : 7; const l = Math.hypot(x, y); const s = l > cap ? cap / l : 1;
    if (f.calm) { this.shake.x = this.shake.y = this.shake.zoom = 0; return; }
    this.shake.x = x * s + clamp(this.kx, -12, 12); this.shake.y = y * s + clamp(this.ky, -12, 12); this.shake.zoom = clamp(this.zoom, -0.05, 0.08);
  }

  private on(e: GameEvent, f: Frame, w: World): void {
    const ship = w.ship; const find = (id: string): Castle | undefined => w.castles.find((c) => c.id === id); const g = f.g;
    switch (e.type) {
      case 'catch': {
        this.run = e.hot ? this.run + 1 : 0; const hue = POWER_COLOR[e.power]; const r = Math.min(4, this.run);
        // Everything rushes inward: a catch gathers, where every other impact scatters.
        this.ring(e.x, e.y, e.hot ? 58 + r * 8 : 36, 8, e.hot ? 9 : 5, e.hot ? 0.24 : 0.17, e.hot ? WHITE : MINT, e.hot ? hue : under(MINT));
        this.star(e.x, e.y, e.hot ? 27 + r * 4 : 15, e.hot ? [hue, IVORY, WHITE] : [hue, IVORY], e.hot ? 0.24 : 0.16, e.hot ? 8 + r : 7, 0.5);
        this.burst(e.x, e.y, { n: e.hot ? 14 + r * 3 : 6, v: [70, e.hot ? 300 : 170], life: [0.25, 0.55], size: [2.5, 5], colors: e.hot ? [hue, hue, IVORY, MINT] : [hue, IVORY], vx: ship.vx * 0.4, vy: ship.vy * 0.4 });
        this.kick(angleOf(ship.x - e.x, ship.y - e.y) || 0, e.hot ? 2.6 : 1.1); if (e.hot) { this.hold(0.045 + r * 0.008); this.punch(0.012 + r * 0.004); this.rock(1.4 + r * 0.4, 0.16); } break;
      }
      case 'throw': {
        const hue = POWER_COLOR[e.power]; const heavy = (e.power === 'bomb' ? 1.4 : e.power === 'mend' ? 0.7 : 1) * (e.hot ? 1.35 : 1);
        this.star(e.x, e.y, 20 * heavy, [hue, IVORY], 0.15, 5, 0.34, e.angle, 1.5);
        this.burst(e.x, e.y, { n: 6 * heavy, dir: e.angle + Math.PI, fan: 0.7, v: [90, 260], life: [0.2, 0.45], size: [2.5, 5], colors: [IVORY, MINT, hue], vx: ship.vx, vy: ship.vy });
        this.ring(e.x, e.y, 6, 26 * heavy, 5, 0.18, IVORY); this.kick(e.angle + Math.PI, 2.2 * heavy); if (e.hot) this.rock(1.2, 0.12, e.angle); break;
      }
      case 'wear': { const hue = POWER_COLOR[e.power]; this.ring(e.x, e.y, 54, 16, 8, 0.28, hue); this.ring(e.x, e.y, 12, 46, 5, 0.3, IVORY, under(IVORY), false, 0.2); this.burst(e.x, e.y, { n: 12, v: [60, 200], life: [0.3, 0.6], colors: [hue, IVORY] }); this.punch(0.01); break; }
      case 'worn-out': this.burst(ship.x, ship.y, { n: 6, v: [30, 110], life: [0.4, 0.8], colors: [POWER_COLOR[e.power]] }); break;
      case 'boost': {
        this.ring(e.x, e.y, 10, 52, 9, 0.26, IVORY, MINT); this.star(e.x, e.y, 30, [MINT, IVORY], 0.17, 5, 0.3, e.angle + Math.PI, 1.7);
        this.burst(e.x, e.y, { n: 14, dir: e.angle + Math.PI, fan: 0.55, v: [140, 460], life: [0.2, 0.5], colors: [IVORY, IVORY, MINT], shape: 5, drag: 4 });
        this.burst(e.x, e.y, { n: 6, dir: e.angle + Math.PI, fan: 1, v: [50, 160], life: [0.4, 0.8], colors: [IVORY, MINT] }); this.kick(e.angle, -3); this.punch(-0.014); break;
      }
      case 'no-boost': this.burst(ship.x, ship.y, { n: 3, v: [30, 80], life: [0.2, 0.35], size: [2, 3], colors: [IVORY] }); break;
      case 'net-full': this.ring(ship.x, ship.y, 30, 20, 4, 0.14, IVORY); break;
      case 'lane': this.burst(e.x, e.y, { n: 5, dir: angleOf(-ship.vx, -ship.vy), fan: 0.7, v: [40, 150], life: [0.2, 0.4], size: [2.5, 4], colors: [IVORY, g.paperLit] }); break;
      case 'castoff': { const a = angleOf(ship.vx, ship.vy); const k = clamp(e.speed / 420, 0.4, 1.3); this.star(e.x, e.y, 34 * k, [MINT, IVORY, WHITE], 0.2, 5, 0.3, a + Math.PI, 1.8); this.ring(e.x, e.y, 8, 74 * k, 9, 0.34, IVORY, MINT); this.burst(e.x, e.y, { n: 18 * k, dir: a + Math.PI, fan: 0.6, v: [100, 420], life: [0.25, 0.6], colors: [IVORY, IVORY, MINT, g.paperLit], shape: 5 }); this.burst(e.x, e.y, { n: 8, v: [40, 140], life: [0.5, 0.9], colors: [g.paperLit, IVORY] }); this.kick(a, -4 * k); this.punch(-0.022 * k); this.rock(1.6 * k, 0.2, a); break; }
      case 'latch': { const k = clamp(e.speed / 420, 0.3, 1.3); const a = angleOf(ship.vx, ship.vy); this.ring(e.x, e.y, 60 * k, 14, 8, 0.2, MINT); this.burst(e.x, e.y, { n: 14 * k, dir: a, fan: 0.4, v: [120, 380], life: [0.2, 0.45], colors: [g.paperLit, IVORY, g.paper], shape: 5, drag: 5 }); this.kick(a, 4.2 * k); this.punch(0.014 * k); this.rock(2.2 * k, 0.2, a); break; }
      case 'hit': {
        this.run = 0; this.wound = 1; this.star(e.x, e.y, 42, [RED, WHITE], 0.13, 9, 0.4); this.ring(e.x, e.y, 12, 92, 12, 0.36, RED); this.burst(e.x, e.y, { n: 20, v: [120, 420], life: [0.4, 1], size: [3, 7], colors: [IVORY, IVORY, MINT, RED] });
        // The light it cost you comes off as one real fold of your own hull.
        this.wreck(e.x, e.y, ship.face, 2 + (e.lights < 2 ? 1 : 0), 0.9); this.hold(0.075); this.linger(0.32, 0.45); this.rock(7, 0.42); this.punch(0.026); break;
      }
      case 'blocked': { const hue = POWER_COLOR.slug; this.star(e.x, e.y, 34, [hue, IVORY, WHITE], 0.2, 6, 0.6); this.ring(e.x, e.y, 14, 60, 9, 0.24, hue); this.burst(e.x, e.y, { n: 14, v: [120, 360], life: [0.3, 0.7], size: [4, 7], colors: [hue], shape: 3 }); this.hold(0.05); this.rock(4, 0.24); break; }
      case 'bump': { // paper against card: a knock, not a wound
        const k = clamp(e.speed / 420, 0.2, 1.2); const a = angleOf(ship.x - e.x, ship.y - e.y); this.star(e.x, e.y, 9 + 12 * k, [g.paperLit, IVORY], 0.13, 6, 0.5, a, 0.6); this.burst(e.x, e.y, { n: 2 + 6 * k, dir: a, fan: 1, v: [40, 90 + 170 * k], life: [0.25, 0.55], size: [2.5, 4.5], colors: [g.paperLit, g.paper, IVORY] }); this.kick(a, 1.6 * k); this.rock(2.4 * k, 0.16, a); break;
      }
      case 'fall': {
        this.run = 0; this.wound = 1; this.ring(e.x, e.y, 70, 6, 10, 0.16, IVORY); this.star(e.x, e.y, 86, [RED, IVORY, WHITE], 0.34, 11, 0.4); this.ring(e.x, e.y, 10, 190, 16, 0.6, RED, RED_BACK, false, 0.05); this.ring(e.x, e.y, 8, 120, 9, 0.7, IVORY, IVORY_BACK, false, 0.12);
        this.wreck(e.x, e.y, ship.face, HULL.length, 1.9); this.burst(e.x, e.y, { n: 34, v: [90, 560], life: [0.7, 1.7], size: [3, 8], colors: [IVORY, IVORY, MINT, RED], drag: 3 }); this.hold(0.11); this.linger(1.1, 0.25); this.rock(9, 0.6); this.punch(0.05); this.irisTo = 1; break;
      }
      case 'respawn': this.irisTo = 0; this.ring(e.x, e.y, 90, 14, 10, 0.4, IVORY, MINT); this.burst(e.x, e.y, { n: 12, v: [40, 160], life: [0.4, 0.8], colors: [IVORY, MINT] }); break;
      case 'wake': { const c = find(e.castle); if (!c) break; const q = GROUND[c.region]; const r = this.reach(c); this.ring(c.x, c.y, c.eye.r, r + 60, 14, 0.7, q.paperLit, q.paper, true); this.ring(c.x, c.y, c.eye.r, r, 8, 0.55, q.paper, q.paperShade, true, 0.12); this.shed(c, q, 16); this.rock(3.4, 0.5); this.punch(0.02); break; }
      case 'fire': { const hue = e.power ? POWER_COLOR[e.power] : RED; this.star(e.x, e.y, 19, [hue, IVORY], 0.15, 5, 0.35, e.angle, 1.4); this.burst(e.x, e.y, { n: 5, dir: e.angle, fan: 0.7, v: [80, 230], life: [0.18, 0.36], size: [2.5, 4.5], colors: [hue, g.paperLit] }); break; }
      case 'lock': { const c = find(e.castle); if (!c?.eye.aim) break; const p = at(c, c.eye.aim.angle, c.eye.r + 8); this.ring(p.x, p.y, 34, 10, 6, 0.13, ROLE.warn); this.kick(c.eye.aim.angle + Math.PI, 0.9); break; }
      case 'snipe': {
        // The release has to beat its own warning: the lane tears open end to end.
        if (this.beams.length > 5) this.beams.shift(); this.beams.push({ x: e.x, y: e.y, a: e.angle, len: 1500, w: 15, age: 0, life: 0.24, color: RED, core: WHITE }); this.star(e.x, e.y, 58, [RED, ROLE.warn, WHITE], 0.2, 7, 0.32, e.angle, 1.6);
        this.ring(e.x, e.y, 10, 70, 10, 0.26, RED); this.burst(e.x, e.y, { n: 18, dir: e.angle, fan: 0.35, v: [260, 760], life: [0.16, 0.38], colors: [RED, RED, IVORY], shape: 5 }); this.kick(e.angle, 6); this.rock(3.6, 0.24, e.angle); break;
      }
      case 'crack': case 'break': case 'regrow': this.wall(e, w); break;
      case 'reverse': { const c = find(e.castle); if (c) { const q = GROUND[c.region]; this.ring(c.x, c.y, this.reach(c) - 10, this.reach(c) + 34, 8, 0.4, q.paperLit, q.paper, true); this.shed(c, q, 14); this.rock(2.6, 0.26); } break; }
      case 'eye-hit': {
        const c = find(e.castle); if (!c) break; const q = GROUND[c.region]; const a = angleOf(e.x - c.x, e.y - c.y); const k = clamp(0.8 + e.damage * 0.25, 1, 2) * (e.counter ? 1.35 : 1);
        this.star(e.x, e.y, 38 * k, e.counter ? [RED, IVORY, WHITE] : [q.paperLit, WHITE], 0.24, 8, 0.36, a, 0.5); this.ring(e.x, e.y, 10, 78 * k, 12 * k, 0.32, WHITE, q.paperShade); this.ring(c.x, c.y, c.eye.r, this.reach(c) + 10, 9 * k, 0.42, q.paperLit, q.paper, true, 0.03);
        this.burst(e.x, e.y, { n: 18 * k, dir: a, fan: 0.95, v: [150, 520 * k], life: [0.35, 0.9], size: [3.5, 8], colors: [q.paperLit, q.paper, WHITE] }); this.burst(e.x, e.y, { n: 8 * k, dir: a, fan: 0.5, v: [300, 640], life: [0.18, 0.34], colors: [WHITE, IVORY], shape: 5 });
        this.hold(0.06 + 0.018 * Math.min(3, e.damage) + (e.counter ? 0.03 : 0)); this.kick(a + Math.PI, 4.5 * k); this.rock(3.6 * k, 0.3, a); this.punch(0.022 * k);
        // Caught it aiming: the whole castle coughs, and time leans on the moment.
        if (e.counter) { this.linger(0.34, 0.4); this.burstAt = { x: c.x, y: c.y, g: q, age: 0, life: 0.42, r: 520 }; this.shed(c, q, 26); } break;
      }
      case 'phase': { const c = find(e.castle); if (!c) break; const q = GROUND[c.region]; this.burstAt = { x: c.x, y: c.y, g: q, age: 0, life: 0.6, r: 700 }; this.ring(c.x, c.y, c.eye.r, 420, 22, 0.8, q.paperLit, q.paper, true); this.ring(c.x, c.y, c.eye.r, 260, 12, 0.7, RED, RED_BACK, true, 0.1); this.shed(c, q, 34); this.hold(0.08); this.linger(0.5, 0.4); this.rock(6, 0.6); this.punch(0.03); break; }
      case 'shut': { const c = find(e.castle); if (c) this.close(c); break; }
      case 'blast': {
        const hue = POWER_COLOR.bomb; this.star(e.x, e.y, e.r * 0.95, [under(hue), hue, IVORY, WHITE], 0.36, 12, 0.62); this.ring(e.x, e.y, e.r * 0.3, e.r * 1.25, 18, 0.42, hue); this.ring(e.x, e.y, 10, e.r * 1.6, 7, 0.5, IVORY, hue, false, 0.05);
        this.burst(e.x, e.y, { n: 26, v: [120, 520], life: [0.35, 0.95], size: [4, 9], colors: [hue, hue, IVORY, under(hue)], off: e.r * 0.3 }); this.hold(0.05); this.rock(5, 0.36); this.punch(0.022); break;
      }
      case 'ricochet': {
        const lid = w.castles.find((c) => Math.hypot(e.x - c.x, e.y - c.y) < c.eye.r + 16 && guarded(c)); // a shut lid shrugs: dust and a shiver, nothing bright
        if (lid) { const a = angleOf(e.x - lid.x, e.y - lid.y); this.ring(e.x, e.y, 20, 9, 5, 0.18, g.paper, g.paperShade); this.burst(e.x, e.y, { n: 6, dir: a, fan: 1.3, v: [30, 120], life: [0.3, 0.6], size: [2.5, 4.5], colors: [g.paper, g.paperShade] }); this.rock(1.4, 0.14, a + Math.PI / 2); }
        else { this.star(e.x, e.y, 9, [g.paperLit, WHITE], 0.1, 4, 0.3); this.burst(e.x, e.y, { n: 3, v: [80, 240], life: [0.12, 0.26], size: [2, 3.5], colors: [g.paperLit, IVORY], shape: 5 }); } break;
      }
      case 'clear-shots': { const hue = POWER_COLOR.bomb; this.ring(e.x, e.y, 14, e.r, 16, 0.32, hue); this.ring(e.x, e.y, 10, e.r * 0.8, 6, 0.36, IVORY, hue, false, 0.04); this.burst(e.x, e.y, { n: 16, v: [160, 420], life: [0.25, 0.55], colors: [hue, IVORY], off: 20 }); this.rock(2.4, 0.2); break; }
      case 'drone-out': this.star(e.x, e.y, 20, [RED, g.paperLit], 0.18, 6, 0.4); this.burst(e.x, e.y, { n: 8, v: [60, 190], life: [0.25, 0.5], colors: [g.paper, g.paperLit] }); break;
      case 'drone-hit': this.star(e.x, e.y, 20, [IVORY, WHITE], 0.14, 6, 0.4); this.burst(e.x, e.y, { n: 7, dir: angleOf(ship.x - e.x, ship.y - e.y), fan: 0.9, v: [120, 320], life: [0.22, 0.45], colors: [RED, IVORY] }); this.hold(0.03); break;
      case 'drone-die': { const big = e.kind === 'blob' ? 1.7 : e.kind === 'kite' ? 1.2 : 1; this.star(e.x, e.y, 34 * big, [RED, IVORY, WHITE], 0.24, 8, 0.4); this.ring(e.x, e.y, 10, 62 * big, 9 * big, 0.3, RED); this.burst(e.x, e.y, { n: 16 * big, v: [110, 420], life: [0.35, 0.9], size: [3.5, 7 * big], colors: [RED, RED, IVORY, RED_BACK] }); this.hold(0.04); this.rock(2.6 * big, 0.2); break; }
      case 'scrap': this.sheet = { x: e.x, y: e.y, age: 0 }; this.ring(e.x, e.y, 16, 120, 9, 0.55, IVORY, MINT); this.ring(e.x, e.y, 10, 78, 5, 0.6, MINT, under(MINT), false, 0.09); this.burst(e.x, e.y, { n: 18, v: [60, 260], life: [0.7, 1.5], size: [3, 6], colors: [IVORY, IVORY, MINT], drag: 2.4 }); this.hold(0.04); this.punch(0.016); break;
      case 'unfold': { this.ring(f.cam.x, f.cam.y, 60, 1500, 90, 1.7, g.paperLit, g.paper, true); this.ring(f.cam.x, f.cam.y, 40, 1100, 34, 1.7, IVORY, g.paper, true, 0.16); for (let i = 0; i < 18; i++) this.leaf(f, g, 1); this.rock(3, 0.8); break; }
      case 'ending': { const c = w.castles.find((q) => q.id === 'great'); if (c) { this.finale = { c, g: GROUND[c.region], age: 1.7, stage: STAGES.length, great: true, wave: 1 }; this.rock(3, 1); } break; } // one more wave, unhurried, over an open sky
      default: break;
    }
  }

  private reach(c: Castle): number { return Math.max(c.eye.r, ...c.rings.map((r) => r.r + r.thick / 2)); }
  /** Dust knocked off every standing wall. */
  private shed(c: Castle, g: Ground, n: number): void { for (let i = 0; i < n; i++) { const r = pick(c.rings); if (!r) return; const a = R() * TAU; const p = at(c, a, r.r + r.thick / 2); this.burst(p.x, p.y, { n: 1, dir: a, fan: 0.5, v: [30, 130], life: [0.4, 0.9], size: [2.5, 5], colors: [g.paperLit, g.paper] }); } }
  private wreck(x: number, y: number, face: number, n: number, life: number): void {
    const s = Math.sin(face); const k = Math.cos(face); const from = Math.floor(R() * HULL.length);
    for (let i = 0; i < n; i++) { const p = HULL[(from + i) % HULL.length]!; const mx = (p[0]! + p[2]! + p[4]!) / 3; const my = (p[1]! + p[3]! + p[5]!) / 3; const wx = mx * k - my * s; const wy = mx * s + my * k; const a = angleOf(wx, wy) + span(-0.4, 0.4); const v = span(110, 330);
      this.slab({ x: x + wx, y: y + wy, z: 6, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, vz: span(90, 180), a: face, spin: (i % 2 ? -1 : 1) * span(2, 7), flip: 0, roll: span(3, 8), arc: 0, half: 0, thick: 0, drag: 2.6, age: 0, life: life * span(0.75, 1.1), top: i % 4 === 3 ? MINT : IVORY, side: under(i % 4 === 3 ? MINT : IVORY), lit: IVORY, pts: p.map((v2, j) => v2 - (j % 2 ? my : mx)) }); }
  }
  /** Break a stretch of wall into real pieces of that ring. `push` is how hard the middle sends them out. */
  private crumble(c: Castle, ring: number, cell: number, g: Ground, pieces: number, push: readonly [number, number], life: number, delay = 0, tint?: string): void {
    const q = c.rings[ring]; if (!q) return; const w = TAU / q.cells.length; const mid = q.angle + cell * w; const piece = w / pieces;
    for (let i = 0; i < pieces; i++) {
      const a = mid + (i - (pieces - 1) / 2) * piece; const p = at(c, a, q.r); const v = span(push[0], push[1]); const side = span(-70, 70) + q.speed * q.r * 1.2;
      this.slab({ ...p, z: 8, vx: Math.sin(a) * v + Math.cos(a) * side, vy: -Math.cos(a) * v + Math.sin(a) * side, vz: span(80, 190), a, spin: (R() < 0.5 ? -1 : 1) * span(1.4, 5), flip: 0, roll: span(2.5, 7), arc: q.r, half: piece * span(0.4, 0.5), thick: q.thick * span(0.8, 1), drag: push[1] > 400 ? 1.15 : 2.3, age: -delay, life: life * span(0.8, 1.15), top: tint && i === Math.floor(pieces / 2) ? tint : i % 2 ? mix(g.paper, g.paperLit, 0.35) : g.paperLit, side: g.paper, lit: tint ?? g.paperLit });
    }
  }
  private wall(e: Extract<GameEvent, { type: 'crack' | 'break' | 'regrow' }>, w: World): void {
    const c = w.castles.find((q) => q.id === e.castle); if (!c) return; const g = GROUND[c.region]; const hue = e.power ? POWER_COLOR[e.power] : g.paperLit; const a = angleOf(e.x - c.x, e.y - c.y);
    if (e.type === 'regrow') { this.ring(e.x, e.y, 34, 10, 6, 0.3, g.paperLit, g.paperShade); this.burst(e.x, e.y, { n: 4, v: [20, 70], life: [0.3, 0.5], size: [2, 4], colors: [g.paperLit] }); return; }
    if (e.type === 'crack') { this.star(e.x, e.y, 20, [g.paperLit, WHITE], 0.14, 6, 0.42, a, 0.5); this.burst(e.x, e.y, { n: 7, dir: a, fan: 1, v: [90, 280], life: [0.25, 0.55], size: [2.5, 5], colors: [g.paperLit, g.paper, hue] }); this.kick(a + Math.PI, 0.9); this.rock(0.9, 0.12, a); return; }
    this.crumble(c, e.ring, e.cell, g, R() < 0.5 ? 3 : 4, [150, 360], 1.3, 0, e.power ? hue : undefined);
    this.star(e.x, e.y, 34, e.power ? [hue, IVORY, WHITE] : [g.paperLit, WHITE], 0.2, 7, 0.4); this.ring(e.x, e.y, 8, 54, 8, 0.28, e.power ? hue : g.paperLit);
    this.burst(e.x, e.y, { n: 12, dir: a, fan: 1.3, v: [100, 380], life: [0.35, 0.85], size: [3, 6], colors: [g.paperLit, g.paper, g.paper] }); if (e.power) this.burst(e.x, e.y, { n: 9, v: [120, 330], life: [0.35, 0.8], size: [3, 6], colors: [hue] });
    this.hold(0.032); this.kick(a + Math.PI, 2); this.rock(2.2, 0.18, a); this.punch(0.007);
  }

  /** An Eye closes. The one place that is allowed to be enormous. */
  private close(c: Castle): void {
    const g = GROUND[c.region]; const great = c.id === 'great'; const k = great ? 1.35 : 1; this.chunks.length = 0;
    this.finale = { c, g, age: 0, stage: 0, great, wave: 0 }; this.flash = 0.09; this.burstAt = { x: c.x, y: c.y, g, age: 0, life: great ? 1.7 : 1.15, r: 1700 };
    this.hold(great ? 0.2 : 0.14); this.linger(great ? 2.8 : 1.8, great ? 0.2 : 0.26); this.rock(12 * k, great ? 1.6 : 1.1); this.punch(0.07 * k);
    this.star(c.x, c.y, 150 * k, [g.paperShade, g.paperLit, IVORY, WHITE], 0.5, 13, 0.55); this.star(c.x, c.y, 230 * k, [g.paperLit, WHITE], 0.26, 4, 0.13);
    // The rings let go from the inside out, a beat apart, each cell in the shape it stood in.
    c.rings.forEach((r, i) => r.cells.forEach((q, j) => { if (q.hp > 0) this.crumble(c, i, j, g, c.rings.length > 3 ? 1 : 2, [230 * k, 640 * k], 1.9 * k, i * 0.075, q.power && j % 2 ? POWER_COLOR[q.power] : undefined); }));
    if (this.chunks.length < 30) for (let i = 0; i < 26; i++) { const r = i % c.rings.length; if (c.rings[r]) this.crumble(c, r, Math.floor(R() * c.rings[r].cells.length), g, 1, [230 * k, 620 * k], 1.8 * k, r * 0.075); }
    this.burst(c.x, c.y, { n: 60 * k, v: [160, 1050], life: [0.6, 1.5], size: [4, 10], colors: [g.paperLit, g.paper, IVORY, WHITE], drag: 1.9, off: 26 }); this.burst(c.x, c.y, { n: 30 * k, v: [500, 1500], life: [0.3, 0.6], size: [5, 9], colors: [WHITE, IVORY], shape: 5, drag: 2.4, off: 30 });
    this.ring(c.x, c.y, 30, 330 * k, 34, 0.75, WHITE, g.paperLit); this.ring(c.x, c.y, 24, 480 * k, 20, 1, g.paperLit, g.paper, true, 0.08);
  }
  private climax(q: Finale, f: Frame, dt: number): void {
    const { c, g, great } = q; const k = great ? 1.35 : 1; q.age += dt;
    while (q.stage < STAGES.length && q.age >= STAGES[q.stage]! * k) {
      const n = q.stage++; const a = n * 2.4 + 0.6; const p = at(c, a, 60 + n * 24); const s = n === 2 ? 1.4 : 1;
      this.star(p.x, p.y, 74 * s * k, n % 2 ? [g.paperLit, WHITE] : [g.paper, IVORY, WHITE], 0.32, 9, 0.42); this.ring(p.x, p.y, 10, (110 + n * 26) * s, 13, 0.5, n % 2 ? IVORY : g.paperLit, g.paper);
      this.burst(p.x, p.y, { n: 20, v: [120, 620], life: [0.5, 1.2], size: [3, 8], colors: [g.paperLit, g.paper, IVORY], drag: 2.2 }); this.rock(5 * s, 0.34, a); this.kick(a, 3);
    }
    if (q.age >= WAVE_AT * k && q.wave === 0) { q.wave = 1; this.flash = Math.max(this.flash, 0.05); this.rock(9 * k, 0.8); this.punch(-0.05); this.star(c.x, c.y, 190 * k, [IVORY, WHITE], 0.3, 16, 0.6); }
    if (q.wave > 0) { const was = this.waveR(q); q.wave += dt; const now = this.waveR(q); const n = f.calm ? 2 : 7 * k; if (now < 1500) for (let i = 0; i < n * (now - was) / 22; i++) { const a = R() * TAU; const p = at(c, a, now - 20); if (p.x > f.view.x0 - 40 && p.x < f.view.x1 + 40 && p.y > f.view.y0 - 40 && p.y < f.view.y1 + 40) this.bit(p.x, p.y, Math.sin(a) * 420, -Math.cos(a) * 420, span(6, 15), span(0.8, 1.8), pick([g.paperLit, g.paper, IVORY]), Math.floor(R() * 5), 2.4, 170); } }
    if (q.age > 1.6 && q.age < (great ? 6 : 3.6) && !f.calm && R() < dt * 16) this.leaf(f, g, 0.6); // afterwards, only a slow fall of scraps
    if (q.age > (great ? 6 : 3.6)) this.finale = undefined;
  }
  private waveR(q: Finale): number { return q.wave ? 40 + (1 - (1 - clamp((q.wave - 1) / (q.great ? 2 : 1.6), 0, 1)) ** 1.6) * 1650 : 0; }
  /** One scrap let go somewhere in view, to settle. */
  private leaf(f: Frame, g: Ground, k: number): void { const v = f.view; this.bit(span(v.x0, v.x1), span(v.y0, v.y1), span(-40, 40), span(20, 70) * k, span(4, 9), span(1.6, 2.8), pick([g.paperLit, g.paper, IVORY]), Math.floor(R() * 5), 0.4, 150); }

  under(f: Frame): void {
    const { c } = f; const q = this.burstAt;
    if (q) { // the impact frame: rays cut out of the ground, wide at first, closing like a fan
      const t = q.age / q.life; const n = 18; const w = TAU / n * 0.5 * (1 - out(t * 0.9)) + 0.004; const r0 = q.r * out(t) ** 2 * 0.9; const turn = t * 0.18 + 0.1; c.fillStyle = mix(q.g.near, q.g.paper, 0.34 * (f.calm ? 0.5 : 1)); c.beginPath();
      for (let i = 0; i < n; i++) { const a = turn + i * TAU / n; const ww = w * (i % 2 ? 0.6 : 1); const p = at(q, a - ww * 0.2, r0); const p1 = at(q, a - ww, q.r); const p2 = at(q, a + ww, q.r); c.moveTo(p.x, p.y); c.lineTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.closePath(); } c.fill();
    }
    for (const r of this.rings) if (r.low) this.drawRing(c, r, f);
  }
  over(f: Frame): void {
    const { c } = f; c.save(); c.globalAlpha = 1; c.lineJoin = 'miter';
    for (const r of this.rings) if (!r.low) this.drawRing(c, r, f);
    for (const b of this.beams) this.drawBeam(c, b);
    this.drawChunks(c, f); this.drawBits(c, f); for (const s of this.stars) this.drawStar(c, s, f); this.drawSheet(c, f); this.drawWave(c, f); c.restore();
  }
  /** Screen space, after everything: flashes and vignettes. */
  screen(c: Ctx, W: number, H: number, f: Frame): void {
    if (this.flash > 0 && !f.calm) { c.fillStyle = WHITE; c.globalAlpha = Math.min(0.75, this.flash * 12); c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (this.wound > 0.02) { // red paper torn in from the edges, never over the middle
      const k = this.wound ** 1.5 * Math.min(W, H) * 0.075 * (f.calm ? 0.6 : 1) + 1; const n = 13; c.fillStyle = RED;
      for (let layer = 0; layer < 2; layer++) { if (layer) c.fillStyle = RED_BACK; const d = layer ? 0.5 : 1; c.beginPath(); for (let i = 0; i < n; i++) { const j = (i * 7 + 3) % 5 / 5; const t0 = i / n; const t1 = (i + 1) / n; const m = (t0 + t1) / 2; const h = k * d * (0.45 + j); c.moveTo(t0 * W, 0); c.lineTo(m * W, h); c.lineTo(t1 * W, 0); c.moveTo(t0 * W, H); c.lineTo(t1 * W, H); c.lineTo(m * W, H - h); c.moveTo(0, t0 * H); c.lineTo(0, t1 * H); c.lineTo(h, m * H); c.moveTo(W, t0 * H); c.lineTo(W - h, m * H); c.lineTo(W, t1 * H); } c.fill(); }
    }
    if (this.iris > 0.02) { // the page folds shut round a fallen ship
      const z = W / (f.view.x1 - f.view.x0); const x = (f.w.ship.x - f.view.x0) * z; const y = (f.w.ship.y - f.view.y0) * z; const far = Math.hypot(W, H); const r = 60 * z + far * (1 - this.iris) ** 1.6; const n = 8;
      for (let i = 0; i < n; i++) { const a = i * TAU / n + this.iris * 0.5; const b = a + TAU / n; const o = far * 2; c.fillStyle = i % 2 ? f.g.ink : f.g.far; c.beginPath(); c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); c.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); c.lineTo(x + Math.cos(b) * o, y + Math.sin(b) * o); c.lineTo(x + Math.cos(a) * o, y + Math.sin(a) * o); c.closePath(); c.fill(); }
    }
  }

  /** An accordion of flat facets: alternate folds take the light and lose it. Width closes to nothing. */
  private facets(c: Ctx, x: number, y: number, r: number, w: number, n: number, turn: number, a: string, b: string, depth: number): void {
    const r0 = Math.max(0, r - w / 2); const r1 = r + w / 2;
    for (let side = 0; side < 2; side++) { c.fillStyle = side ? b : a; c.beginPath(); for (let i = side; i < n; i += 2) { const p = turn + i * TAU / n; const q = p + TAU / n; const i0 = i % 2 ? r0 : r0 + depth; const o0 = i % 2 ? r1 : r1 - depth; const i1 = i % 2 ? r0 + depth : r0; const o1 = i % 2 ? r1 - depth : r1; const cp = Math.cos(p); const sp = Math.sin(p); const cq = Math.cos(q); const sq = Math.sin(q); c.moveTo(x + cp * i0, y + sp * i0); c.lineTo(x + cp * o0, y + sp * o0); c.lineTo(x + cq * o1, y + sq * o1); c.lineTo(x + cq * i1, y + sq * i1); c.closePath(); } c.fill(); }
  }
  private drawRing(c: Ctx, r: Ring, f: Frame): void { if (r.age < 0) return; const t = r.age / r.life; const e = out(t); const q = r.from + (r.to - r.from) * e; const w = r.width * (1 - t) ** 0.8 * (f.calm ? 0.7 : 1); if (w < 0.4 || q < 2) return; this.facets(c, r.x, r.y, q, w, r.n, r.turn, r.a, r.b, w * 0.22); }
  private drawWave(c: Ctx, f: Frame): void {
    const q = this.finale; if (!q || !q.wave) return; const r = this.waveR(q); const t = clamp((q.wave - 1) / (q.great ? 2 : 1.6), 0, 1); const w = (q.great ? 130 : 92) * (1 - t) ** 0.7; if (w < 1 || r > 1640) return;
    const n = 56; c.globalAlpha = 0.4; this.facets(c, q.c.x + 16, q.c.y + 22, r, w, n, 0.1, q.g.shadow, q.g.shadow, w * 0.2); c.globalAlpha = 1;
    this.facets(c, q.c.x, q.c.y, r, w, n, 0.1, q.g.paperLit, q.g.paperShade, w * 0.2); this.facets(c, q.c.x, q.c.y, r + w * 0.46, w * 0.13, n, 0.1, WHITE, IVORY, 0); if (!f.calm) this.facets(c, q.c.x, q.c.y, r - w * 1.1, w * 0.3, n, 0.14, q.g.paper, q.g.paperShade, w * 0.08);
  }
  private drawBeam(c: Ctx, b: Beam): void {
    const t = b.age / b.life; const from = b.len * clamp(t * 1.5 - 0.5, 0, 1); const w = b.w * (1 - t) ** 0.7; const s = Math.sin(b.a); const k = -Math.cos(b.a);
    for (let i = 0; i < 2; i++) { const h = i ? w * 0.36 : w; if (i && t > 0.5) break; c.fillStyle = i ? b.core : b.color; c.beginPath(); c.moveTo(b.x + s * from, b.y + k * from); c.lineTo(b.x + s * (from + 60) - k * h, b.y + k * (from + 60) + s * h); c.lineTo(b.x + s * b.len, b.y + k * b.len); c.lineTo(b.x + s * (from + 60) + k * h, b.y + k * (from + 60) - s * h); c.fill(); }
  }
  /** A burst cut from card: it snaps open in layers, then the middle falls out of it. */
  private drawStar(c: Ctx, s: Star, f: Frame): void {
    const t = s.age / s.life; const pop = Math.min(1, 0.55 + t * 3); const hole = clamp((t - 0.35) / 0.65, 0, 1); const n = s.colors.length;
    for (let i = 0; i < n; i++) {
      const r = s.r * pop * (1 - i / (n + 0.35)); const h = clamp(hole * 1.15 - (n - 1 - i) * 0.12, 0, 1); if (h >= 0.9) continue;
      const trace = (k: number, dx: number, dy: number): void => { for (let j = 0; j <= s.n * 2; j++) { const a = s.a + j * Math.PI / s.n; const jag = j % 2 ? s.sharp : 1 - ((j * 5 + i) % 4) * 0.09; const l = s.lean ? 1 + s.lean * Math.max(0, Math.cos(a - s.dir)) ** 3 : 1; const q = r * k * jag * l; const px = s.x + Math.sin(a) * q + dx; const py = s.y - Math.cos(a) * q + dy; if (j) c.lineTo(px, py); else c.moveTo(px, py); } };
      if (!i && s.r > 16) { c.globalAlpha = 0.35; c.fillStyle = f.g.shadow; c.beginPath(); trace(1, 4, 6); trace(h, 4, 6); c.fill('evenodd'); c.globalAlpha = 1; }
      c.fillStyle = s.colors[i]!; c.beginPath(); trace(1, 0, 0); if (h > 0) trace(h, 0, 0); c.fill('evenodd');
    }
  }
  private drawChunks(c: Ctx, f: Frame): void {
    const v = f.view;
    for (const p of this.chunks) {
      if (p.age < 0 || p.x < v.x0 - 80 || p.x > v.x1 + 80 || p.y < v.y0 - 80 || p.y > v.y1 + 80) continue;
      const end = clamp((p.life - p.age) / (p.life * 0.35), 0, 1); const turn = Math.cos(p.flip); const sy = Math.sign(turn || 1) * Math.max(0.16, Math.abs(turn)); const k = (1 + p.z * 0.0022) * (0.25 + 0.75 * end) * (end < 0.05 ? end * 20 : 1); const face = turn > 0;
      const body = (): void => { c.beginPath(); if (p.pts) { for (let i = 0; i < p.pts.length; i += 2) c.lineTo(p.pts[i]!, p.pts[i + 1]!); } else { const r0 = p.arc - p.thick / 2; const r1 = p.arc + p.thick / 2; const s = p.half; c.moveTo(Math.sin(-s) * r1, p.arc - Math.cos(s) * r1); c.arc(0, p.arc, r1, -Math.PI / 2 - s, -Math.PI / 2 + s); c.lineTo(Math.sin(s * 0.86) * (p.arc + 2), p.arc - Math.cos(s * 0.86) * (p.arc + 2)); c.arc(0, p.arc, r0, -Math.PI / 2 + s * 0.96, -Math.PI / 2 - s * 1.06, true); } c.closePath(); };
      const place = (dx: number, dy: number): void => { c.save(); c.translate(p.x + dx, p.y + dy); c.rotate(p.a); c.scale(k, k * sy); body(); c.restore(); };
      c.globalAlpha = 0.4; c.fillStyle = f.g.shadow; place(4 + p.z * 0.28, 6 + p.z * 0.42); c.fill(); c.globalAlpha = 1;
      const deep = p.pts ? 1.6 : 4.5; c.fillStyle = under(p.side); place(deep * 0.35, deep); c.fill(); c.fillStyle = face ? p.top : p.side; place(0, 0); c.fill();
      if (face && !p.pts) { c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.scale(k, k * sy); c.beginPath(); const s = p.half * 0.9; c.arc(0, p.arc, p.arc + p.thick / 2 - 1.5, -Math.PI / 2 - s, -Math.PI / 2 + s); c.strokeStyle = p.lit; c.lineWidth = 2.6; c.lineCap = 'butt'; c.stroke(); c.restore(); }
    }
  }
  /** Every scrap in a few fills: one path per colour, and one shadow for the lot. */
  private drawBits(c: Ctx, f: Frame): void {
    if (!this.bits.length) return; const v = f.view; const pts = this.pts; const lots = this.lots; if (lots.size > 90) lots.clear(); for (const l of lots.values()) l.length = 0; const file = (color: string, i: number): void => { const l = lots.get(color); if (l) l.push(i); else lots.set(color, [i]); };
    c.fillStyle = f.g.shadow; c.globalAlpha = 0.34; c.beginPath();
    for (let n = 0; n < this.bits.length; n++) {
      const b = this.bits[n]!; if (b.x < v.x0 - 20 || b.x > v.x1 + 20 || b.y < v.y0 - 20 || b.y > v.y1 + 20) continue; const t = b.age / b.life; const k = b.size * Math.min(1, 0.4 + b.age * 14) * Math.min(1, (1 - t) * 2.4) * (1 + b.z * 0.004); const o = n * 9;
      if (b.shape === 5) { const s = Math.hypot(b.vx, b.vy); if (s < 8) continue; const ux = b.vx / s; const uy = b.vy / s; const l = Math.min(k * 9, 6 + s * 0.06) * (1 - t * 0.5); const h = k * 0.42; pts[o] = 8; pts[o + 1] = b.x + ux * h * 2; pts[o + 2] = b.y + uy * h * 2; pts[o + 3] = b.x - uy * h; pts[o + 4] = b.y + ux * h; pts[o + 5] = b.x - ux * l; pts[o + 6] = b.y - uy * l; pts[o + 7] = b.x + uy * h; pts[o + 8] = b.y - ux * h; file(b.color, o); continue; }
      const q = SHAPES[b.shape]!; const turn = Math.cos(b.flip); const fold = Math.sign(turn || 1) * Math.max(0.12, Math.abs(turn)); const s = Math.sin(b.a); const cs = Math.cos(b.a); const dx = 1.5 + b.z * 0.28; const dy = 2.5 + b.z * 0.42; pts[o] = q.length;
      for (let i = 0; i < q.length; i += 2) { const lx = q[i]! * k; const ly = q[i + 1]! * k * fold; const x = b.x + lx * cs - ly * s; const y = b.y + lx * s + ly * cs; pts[o + 1 + i] = x; pts[o + 2 + i] = y; if (i) c.lineTo(x + dx, y + dy); else c.moveTo(x + dx, y + dy); } file(turn > 0 ? b.color : under(b.color), o);
    }
    c.fill(); c.globalAlpha = 1;
    for (const [color, l] of lots) { if (!l.length) continue; c.fillStyle = color; c.beginPath(); for (const o of l) { const n = pts[o]!; c.moveTo(pts[o + 1]!, pts[o + 2]!); for (let i = 2; i < n; i += 2) c.lineTo(pts[o + 1 + i]!, pts[o + 2 + i]!); } c.fill(); }
  }
  /** A found scrap of map opens: one square, four flaps, each turning out over the last. */
  private drawSheet(c: Ctx, f: Frame): void {
    const q = this.sheet; if (!q) return; const t = q.age / 1.1; const s = 17; const end = clamp((1 - t) * 4, 0, 1); c.save(); c.translate(q.x, q.y - out(t) * 34); c.rotate(-0.12 + t * 0.2); c.scale(end, end); c.fillStyle = f.g.shadow; c.globalAlpha = 0.35; const o = out(t * 2.4); c.fillRect(-s * (1 + o * 0.98) + 5, -s * (1 + o * 0.98) + 9, s * 2 * (1 + o * 0.98), s * 2 * (1 + o * 0.98)); c.globalAlpha = 1;
    for (let i = 0; i < 4; i++) { const k = out(clamp(t * 2.8 - i * 0.22, 0, 1)); c.save(); c.rotate(i * Math.PI / 2); c.fillStyle = k < 0.5 ? IVORY_BACK : i % 2 ? '#f1e5c8' : IVORY; const h = s * 2 * (k * 2 - 1); c.fillRect(-s, s, s * 2, h > 0 ? h * 0.5 : h); if (k > 0.6) { c.fillRect(s, s, s * (k - 0.5) * 2, s * (k - 0.5) * 2); } c.restore(); }
    c.fillStyle = IVORY; c.fillRect(-s, -s, s * 2, s * 2); c.fillStyle = MINT; c.beginPath(); c.moveTo(-s * 0.6, s * 0.5); c.lineTo(-s * 0.1, -s * 0.5); c.lineTo(s * 0.55, s * 0.1); c.lineTo(s * 0.1, s * 0.05); c.closePath(); c.fill(); c.restore();
  }
}
