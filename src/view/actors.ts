// OWNER: Spark. The ship, shots both ways, drones, and every warning that harm is coming.
// Ivory and mint is you. Red is lethal. Yellow is about to happen. A round ivory backing means "catch me".
import { TAU, angleOf, at, clamp, turnTo } from '../types.ts';
import type { Castle, Drone, GameEvent, Power, Ship, Shot, Vec, World } from '../types.ts';
import { POWER_COLOR, ROLE, fade, mix } from '../color.ts';
import { BLADES, NET, bladesOf } from '../sim/powers.ts';
import { piercing } from '../sim/ship.ts';
import { mindOf } from '../sim/castles.ts';
import { clamp01, cut, drawPower, folded, inView, lift, poly, slab, spring } from './kit.ts';
import type { Folded, Frame } from './kit.ts';

const IVORY = ROLE.ship; const MINT = ROLE.shipAccent; const RED = ROLE.lethal; const DARK = '#7d1024'; const PUPIL = '#1d0710'; const WARN = ROLE.warn;
const SPREAD = 13 * Math.PI / 180; const SNIPE = 9;
/** How far the net's rim shows: where the edge of a coin meets it. */
const RIM = NET.reach + 13;
const FLY = 5; // height everything flies at: just enough to part it from its shadow
/** Chevrons along a lane sit in fixed slots and light in turn, so a still frame shows how much time is left. */
const SLOT = 27;
const star = (n: number, a: number, b: number): number[] => Array.from({ length: n * 4 }, (_, k) => { const i = k >> 1; const r = i % 2 ? b : a; const t = i * Math.PI / n; return k % 2 ? -Math.cos(t) * r : Math.sin(t) * r; });
const COIN = star(11, 1, 0.84); const HOT = star(8, 1, 0.66); const SPLINTER = [0, -1.3, 0.8, 0.8, -0.65, 0.5]; const BLADE = [0, -15, 6, 2, 0, 12, -4, 2];
const BARB = [0, -1.9, 0.42, -0.5, 1.15, -0.1, 0.5, 0.35, 0.85, 1.15, 0, 0.62, -0.85, 1.15, -0.5, 0.35, -1.15, -0.1, -0.42, -0.5]; const BARB_CORE = [0, -1.15, 0.28, -0.2, 0, 0.42, -0.28, -0.2];
const HULL = [0, -23, 21, 14, 8, 11, 0, 17, -8, 11, -21, 14];
/** Four crooked blades, folded along their spines. */
const SPARK: Folded = (() => { const v: [number, number, number][] = [[0, 0, 7]]; const f: number[][] = []; const tint: number[] = []; for (let i = 0; i < 4; i++) { const a = i * TAU / 4; v.push([Math.sin(a) * 17, -Math.cos(a) * 17, 1], [Math.sin(a + 0.95) * 6, -Math.cos(a + 0.95) * 6, 3]); } for (let i = 0; i < 4; i++) { const tip = 1 + i * 2; f.push([0, tip, tip + 1], [0, 2 + ((i + 3) % 4) * 2, tip]); tint.push(0, 1); } return { v, f, tint }; })();
const KITE: Folded = { v: [[0, -23, 2], [15, -5, 1], [0, 20, 2], [-15, -5, 1], [0, -5, 8]], f: [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]], tint: [0, 1, 0, 1] };
/** A crumpled ball: eight ragged corners round an off-centre peak. */
const BLOB: Folded = (() => { const v: [number, number, number][] = [[-3, -2, 15]]; const f: number[][] = []; const tint: number[] = []; for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + (i % 3) * 0.12; const r = 20 - (i * 5 % 4) * 1.4; v.push([Math.sin(a) * r, -Math.cos(a) * r, 0], [Math.sin(a + 0.3) * 11, -Math.cos(a + 0.3) * 11, 9 + (i * 3 % 4) * 1.6]); } for (let i = 0; i < 8; i++) { const o = 1 + i * 2; const m = o + 1; const o2 = 1 + ((i + 1) % 8) * 2; const m2 = o2 + 1; f.push([o, o2, m], [o2, m2, m], [0, m, m2]); tint.push(i % 2, 1 - i % 2, 0); } return { v, f, tint }; })();

interface Ghost extends Vec { a: number; k: string; }
interface Threat extends Vec { eta: number; }
interface Lane { a: number; from: Vec; q: number; }

export class Actors {
  private roll = 0; private stretch = 0; private spread = 0; private spreadV = 0; private fan = 0; private pvx = 0; private pvy = 0; private pop = 0; private popHue: string = IVORY; private loaded = 0; private struck = 0;
  private tail: Vec[] = []; private ghosts: Ghost[] = []; private ghostWait = 0; private open = new Map<number, number>(); private bows = new Map<number, Vec[]>(); private threats: Threat[] = []; private t = 0;

  update(f: Frame, events: readonly GameEvent[]): void {
    const { w } = f; const s = w.ship; const dt = Math.min(0.05, f.dt); this.t = f.t;
    for (const e of events) { if (e.type === 'catch') { this.pop = 1; this.popHue = POWER_COLOR[e.power]; } if (e.type === 'throw') this.loaded = 1; if (e.type === 'hit') this.struck = 1; if (e.type === 'respawn') this.tail.length = 0; }
    if (s.hurt <= 0) this.struck = 0; this.pop = Math.max(0, this.pop - dt * 5); this.loaded = Math.max(0, this.loaded - dt * 6);
    // Bank into the turn: sideways speed tips the wings, a change of speed tips them further.
    const cs = Math.cos(s.face); const sn = Math.sin(s.face); const side = s.vx * cs + s.vy * sn; const ahead = s.vx * sn - s.vy * cs; const push = dt ? ((s.vx - this.pvx) * cs + (s.vy - this.pvy) * sn) / dt : 0; this.pvx = s.vx; this.pvy = s.vy;
    const k = 1 - Math.exp(-dt * 11); this.roll += (clamp(side / 430 * 0.62 + push / 4200, -0.95, 0.95) - this.roll) * k; this.stretch += (clamp01(ahead / 460) * 0.12 + (s.boost > 0 ? 0.16 : 0) - this.stretch) * k;
    this.spreadV += ((s.net ? 1 : 0) - this.spread) * 420 * dt - this.spreadV * Math.min(1, 21 * dt); this.spread = clamp(this.spread + this.spreadV * dt, -0.15, 1.3); this.fan += ((s.net ? 1 : 0) - this.fan) * (1 - Math.exp(-dt * (s.net ? 26 : 20)));
    this.stream(s, dt); this.ghost(s, f, dt);
    const live = new Set(w.drones.map((d) => d.id)); for (const id of this.open.keys()) if (!live.has(id)) { this.open.delete(id); this.bows.delete(id); }
    for (const d of w.drones) { const o = this.open.get(d.id) ?? 0; this.open.set(d.id, o + ((d.mode === 'docked' ? 0 : d.mode === 'warning' ? 0.35 : 1) - o) * (1 - Math.exp(-dt * 13))); if (d.kind === 'kite') this.fly(d, dt); }
    this.seek(w);
  }
  /** A kite's tail: each point keeps its distance from the last and drifts back when you are still. */
  private stream(s: Ship, dt: number): void {
    const n = 22; const x = s.x - Math.sin(s.face) * 14; const y = s.y + Math.cos(s.face) * 14; const v = Math.hypot(s.vx, s.vy); const gap = 3 + Math.min(1, v / 420) * 1.5 + (s.boost > 0 ? 2.2 : 0);
    if (!this.tail.length || Math.hypot(this.tail[0]!.x - x, this.tail[0]!.y - y) > 160) this.tail = Array.from({ length: n }, (_, i) => ({ x: x - Math.sin(s.face) * i * gap, y: y + Math.cos(s.face) * i * gap }));
    let a = this.tail[0]!; a.x = x; a.y = y;
    for (let i = 1; i < n; i++) { const p = this.tail[i]!; const flap = Math.sin(this.t * 9 - i * 0.62) * (5 + i * 0.7) * (0.35 + v / 500); p.x += (-Math.sin(s.face) * 70 + Math.cos(s.face) * flap) * dt; p.y += (Math.cos(s.face) * 70 + Math.sin(s.face) * flap) * dt; const dx = p.x - a.x; const dy = p.y - a.y; const d = Math.hypot(dx, dy) || 1; p.x = a.x + dx / d * gap; p.y = a.y + dy / d * gap; a = p; }
  }
  private ghost(s: Ship, f: Frame, dt: number): void {
    const dash = piercing(s); this.ghostWait -= dt;
    if ((s.boost > 0 || dash) && this.ghostWait <= 0) { this.ghosts.unshift({ x: s.x, y: s.y, a: s.face, k: dash ? POWER_COLOR.drill : MINT }); this.ghostWait = 0.032; if (this.ghosts.length > (f.calm ? 3 : 7)) this.ghosts.pop(); }
    else if (this.ghostWait < -0.028 && this.ghosts.length) { this.ghosts.pop(); this.ghostWait = 0; }
  }
  private fly(d: Drone, dt: number): void {
    let p = this.bows.get(d.id); const x = d.x - Math.sin(d.face) * 20; const y = d.y + Math.cos(d.face) * 20; if (!p) this.bows.set(d.id, p = Array.from({ length: 8 }, (_, i) => ({ x: x - Math.sin(d.face) * i * 6, y: y + Math.cos(d.face) * i * 6 })));
    p[0] = { x, y }; for (let i = 1; i < p.length; i++) { const q = p[i]!; const a = p[i - 1]!; q.x += Math.sin(this.t * 7 + i) * 9 * dt; const dx = q.x - a.x; const dy = q.y - a.y; const l = Math.hypot(dx, dy) || 1; q.x = a.x + dx / l * 6.5; q.y = a.y + dy / l * 6.5; }
  }
  /** What will reach the ship first, soonest first. Only the first few ever get a mark. */
  private seek(w: World): void {
    const s = w.ship; const found: Threat[] = [];
    const add = (x: number, y: number, vx: number, vy: number, r: number): void => { const dx = s.x - x; const dy = s.y - y; const rx = vx - s.vx * 0.5; const ry = vy - s.vy * 0.5; const vv = rx * rx + ry * ry; if (vv < 100) return; const t = (dx * rx + dy * ry) / vv; if (t > 0 && t < 2.2 && Math.hypot(dx - rx * t, dy - ry * t) < r) found.push({ x, y, eta: t }); };
    for (const q of w.shots) if (!q.mine && !q.power) add(q.x, q.y, q.vx, q.vy, 46); for (const d of w.drones) if (d.mode === 'hunting' || d.mode === 'patrol') add(d.x, d.y, d.vx, d.vy, 70);
    this.threats = found.sort((a, b) => a.eta - b.eta).slice(0, 4);
  }

  /** Lanes and aim lines: under castles and ships. */
  warnings(f: Frame): void {
    if (f.w.phase !== 'play' && f.w.phase !== 'title') return;
    for (const c of f.w.castles) { if (c.shutAt !== undefined || !inView(f, c.x, c.y, 1100)) continue; this.lanes(f, c); this.aimBed(f, c); }
    for (const d of f.w.drones) if (d.mode === 'warning' && d.kind !== 'spark' && inView(f, d.x, d.y, 300)) this.rush(f, d);
  }
  /** Where a charging cell will send its power: at where you will be, but never back across its own castle. */
  private heading(from: Vec, a: number, w: World): number { const s = w.ship; const t = Math.min(0.6, Math.hypot(s.x - from.x, s.y - from.y) / 260 * 0.6); return a + clamp(turnTo(a, angleOf(s.x + s.vx * t - from.x, s.y + s.vy * t - from.y)), -0.96, 0.96); }
  private lanes(f: Frame, c: Castle): void {
    const { w } = f; if (w.phase !== 'play') return; const s = w.ship; const all: Lane[] = []; const folding = new Set(mindOf(c).volleys.filter((v) => v.mend).flatMap((v) => v.cells.map(([r, i]) => r * 100 + i)));
    c.rings.forEach((r, n) => r.cells.forEach((q, i) => { if (q.hp <= 0 || !q.power || q.charge <= 0.02 || folding.has(n * 100 + i)) return; const rim = r.r + r.thick / 2; const a0 = r.angle + i * TAU / r.cells.length; const from = at(c, a0, rim); all.push({ a: this.heading(from, a0, w), from, q: clamp01(q.charge) }); }));
    all.sort((a, b) => b.q - a.q).slice(0, 3).forEach((l) => this.lane(f, l, clamp(Math.hypot(s.x - l.from.x, s.y - l.from.y) - 26, 60, 420)));
  }
  /** The cell itself shows what is coming; the lane shows where and when. */
  private lane(f: Frame, l: Lane, len: number): void {
    const { c } = f; const half = 11; const open = half + (1 - l.q) * 17; c.save(); c.translate(l.from.x, l.from.y); c.rotate(l.a);
    c.fillStyle = fade(WARN, 0.07 + 0.07 * l.q); c.beginPath(); c.moveTo(-half, 0); c.lineTo(-open, -len); c.lineTo(open, -len); c.lineTo(half, 0); c.fill();
    c.strokeStyle = fade(WARN, 0.3 + 0.55 * l.q); c.lineWidth = 1.5 + l.q; c.lineCap = 'butt'; c.setLineDash([9, 7]); c.beginPath(); for (const k of [-1, 1]) { c.moveTo(k * (open + half) / 2, -34); c.lineTo(k * open, -len); } c.stroke(); c.setLineDash([]);
    const n = Math.max(0, Math.floor((len - 34) / SLOT)); const lit = l.q * (n + 0.001); // lit chevrons run outward; the shot leaves as the last one lights
    for (let i = 0; i < n; i++) { const y = -40 - i * SLOT; const h = 7; c.fillStyle = i < lit ? WARN : fade(WARN, 0.22); c.beginPath(); c.moveTo(0, y - 6); c.lineTo(h, y + 1); c.lineTo(h, y + 5.5); c.lineTo(0, y - 1.5); c.lineTo(-h, y + 5.5); c.lineTo(-h, y + 1); c.fill(); }
    c.restore();
  }
  /** A kite about to swoop, a blob about to roll: the way it will come. */
  private rush(f: Frame, d: Drone): void { const { c } = f; const k = clamp01(d.flash); const half = (d.kind === 'blob' ? 15 : 14) + (1 - k) * 12; const len = 250; c.save(); c.translate(d.x, d.y); c.rotate(d.face); c.fillStyle = fade(WARN, 0.06 + 0.1 * k); c.beginPath(); c.moveTo(-half, -18); c.lineTo(-half * 0.4, -len); c.lineTo(half * 0.4, -len); c.lineTo(half, -18); c.fill(); for (let i = 0; i < 7; i++) { const y = -46 - i * SLOT; const h = 10 - i * 0.8; c.fillStyle = i < k * 7 ? WARN : fade(WARN, 0.22); c.beginPath(); c.moveTo(0, y - 7); c.lineTo(h, y + 2); c.lineTo(h, y + 7); c.lineTo(0, y - 2); c.lineTo(-h, y + 7); c.lineTo(-h, y + 2); c.fill(); } c.restore(); }
  private prongs(c: Castle): number[] { const a = c.eye.aim; return a ? a.pattern === 'spread' ? [a.angle, a.angle - SPREAD, a.angle + SPREAD] : [a.angle] : []; }
  private aimBed(f: Frame, k: Castle): void {
    const aim = k.eye.aim; if (!aim) return; const { c } = f; const locked = aim.t >= aim.lock; const rack = locked ? 1 : clamp01(aim.t / aim.lock); const half = SNIPE + (1 - rack) ** 1.5 * 26; const lock = locked ? clamp01((aim.t - aim.lock) / (aim.total - aim.lock)) : 0;
    for (const a of this.prongs(k)) { c.save(); c.translate(k.x, k.y); c.rotate(a); c.fillStyle = locked ? fade(DARK, 0.5 + 0.35 * lock) : fade(WARN, 0.05 + 0.08 * rack); c.beginPath(); c.moveTo(-3, -k.eye.r); c.lineTo(-half, -k.eye.r - 60); c.lineTo(-half, -1500); c.lineTo(half, -1500); c.lineTo(half, -k.eye.r - 60); c.lineTo(3, -k.eye.r); c.fill(); c.restore(); }
  }

  draw(f: Frame): void {
    const { c, w } = f; c.save(); c.lineJoin = 'round';
    for (const k of w.castles) if (k.shutAt === undefined && inView(f, k.x, k.y, 1500)) { this.reversal(f, k); this.aimLine(f, k); }
    for (const d of w.drones) if (inView(f, d.x, d.y, 90)) this.drone(f, d);
    for (const s of w.shots) if (inView(f, s.x, s.y, 60)) { if (s.mine) this.thrown(f, s); else if (s.power) this.token(f, s, s.power); else this.barb(f, s); }
    if (w.phase !== 'fallen') { this.net(f, w.ship); this.ship(f, w.ship); }
    this.alarms(f); c.restore();
  }

  // ---- warnings that must stay on top -------------------------------------
  private aimLine(f: Frame, k: Castle): void {
    const aim = k.eye.aim; if (!aim) return; const { c, w } = f; const s = w.ship; const locked = aim.t >= aim.lock; const rack = locked ? 1 : clamp01(aim.t / aim.lock); const lock = locked ? clamp01((aim.t - aim.lock) / (aim.total - aim.lock)) : 0; const slam = locked ? clamp01(1 - (aim.t - aim.lock) / 0.09) : 0;
    const from = k.eye.r + 40; const end = 1500; let inside = false;
    for (const a of this.prongs(k)) {
      const sn = Math.sin(a); const cs = Math.cos(a); const dx = s.x - k.x; const dy = s.y - k.y; const along = dx * sn - dy * cs; const off = dx * cs + dy * sn; if (along > 0 && Math.abs(off) < SNIPE + 16) inside = true;
      const half = SNIPE + (1 - rack) ** 1.5 * 26 + slam * 5; const reach = clamp(along, from + 130, 900); const front = from + (reach - from) * lock;
      // Rails part round the ship, so you are never hidden by your own warning.
      const rails = (to: number): void => { c.beginPath(); for (const q of [-1, 1]) { const x = q * half; const d = Math.abs(off - x); const gap = d < 26 && along > 0 ? Math.sqrt(26 * 26 - d * d) : 0; c.moveTo(x, -from); if (gap && along - gap < to) { c.lineTo(x, -Math.max(from, along - gap)); if (along + gap < to) { c.moveTo(x, -(along + gap)); c.lineTo(x, -to); } } else c.lineTo(x, -to); } };
      c.save(); c.translate(k.x, k.y); c.rotate(a); c.lineCap = 'butt';
      if (!locked) { c.setLineDash([12, 9]); c.lineDashOffset = f.calm ? 0 : f.t * 70; c.strokeStyle = fade(WARN, 0.35 + 0.6 * rack); c.lineWidth = 1.6 + rack; rails(end); c.stroke(); c.setLineDash([]); }
      else { c.strokeStyle = f.g.ink; c.lineWidth = 6; rails(end); c.stroke(); c.strokeStyle = RED; c.lineWidth = 3 + slam * 2; c.stroke(); c.strokeStyle = WARN; c.lineWidth = 3.4; rails(front); c.stroke(); }
      const n = Math.floor((Math.min(end, reach + 320) - from) / SLOT); const two = aim.pattern === 'burst' ? 2 : 1; const h = SNIPE - 3.5;
      if (locked) for (let i = 0; i < n; i++) { const d = from + 10 + i * SLOT; if (Math.abs(d - along) < 30 && Math.abs(off) < 34) continue; c.fillStyle = d <= front ? WARN : DARK; for (let b = 0; b < two; b++) { const y = -d - b * 8; c.beginPath(); c.moveTo(0, y - 5); c.lineTo(h, y + 2); c.lineTo(h, y + 6); c.lineTo(0, y - 0.5); c.lineTo(-h, y + 6); c.lineTo(-h, y + 2); c.fill(); } }
      c.restore();
    }
    // The muzzle dial: six teeth, one for each sixth of the wait. It fires as the ring closes.
    const m = at(k, aim.angle, k.eye.r + 20); const done = clamp01(aim.t / aim.total) * 6; const r = 15 + (1 - rack) * 9; const hot = lock > 0.7 && !f.calm && f.t * 14 % 1 < 0.5; c.save(); c.translate(m.x, m.y); c.rotate(aim.angle); c.lineCap = 'butt';
    for (let i = 0; i < 6; i++) { const a0 = i * TAU / 6 + 0.12; const a1 = (i + 1) * TAU / 6 - 0.12; const q = clamp01(done - i); const seg = (to: number, width: number, color: string): void => { c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.arc(0, 0, r, a0, to); c.stroke(); }; seg(a1, 9, f.g.ink); seg(a1, 5, DARK); if (q > 0) seg(a0 + (a1 - a0) * q, 5, hot ? RED : WARN); } c.restore();
    if (inside && w.phase === 'play') this.brackets(f, s, locked ? 36 - 9 * lock : 52 - 14 * rack, locked ? RED : WARN);
  }
  private brackets(f: Frame, p: Vec, r: number, color: string): void { const { c } = f; c.save(); c.translate(p.x, p.y); c.lineCap = 'butt'; c.lineJoin = 'miter'; for (let pass = 0; pass < 2; pass++) { c.strokeStyle = pass ? color : f.g.ink; c.lineWidth = pass ? 3 : 6; c.beginPath(); for (const x of [-1, 1]) for (const y of [-1, 1]) { c.moveTo(x * r, y * (r - 10)); c.lineTo(x * r, y * r); c.lineTo(x * (r - 10), y * r); } c.stroke(); } c.restore(); }
  /** U-turn arrows riding just outside each ring: a dim leg the way it runs now, a bright one the way it is about to. */
  private reversal(f: Frame, k: Castle): void {
    const { c } = f;
    k.rings.forEach((r, n) => {
      if (r.warn <= 0) return; const near = clamp01(1 - r.warn / 0.9); const dir = Math.sign(r.speed || 1); const r0 = r.r + r.thick / 2 + 5; const r1 = r0 + 10; const span = 46;
      for (let i = 0; i < 3; i++) {
        const mid = n * 0.9 + 0.35 + i * TAU / 3 - (f.calm ? 0 : near * 0.3 * dir); const bend = mid + dir * span / 2 / r0; const back = mid - dir * span / 2 / r0; const head = bend - dir * span * (0.5 + 0.55 * near) / r1; const hx = Math.cos(head); const hy = Math.sin(head); const tx = hy * dir; const ty = -hx * dir;
        c.save(); c.translate(k.x, k.y); c.lineCap = 'butt'; c.lineJoin = 'miter';
        for (let pass = 0; pass < 2; pass++) {
          const w = pass ? 0 : 3.5; const s = pass ? 1 : 1.45; c.strokeStyle = pass ? fade(WARN, 0.5 - 0.3 * near) : fade(f.g.ink, 0.6); c.lineWidth = 3 + w; c.setLineDash([5, 4]); c.beginPath(); c.arc(0, 0, r0, back, bend, dir < 0); c.stroke(); c.setLineDash([]);
          c.strokeStyle = c.fillStyle = pass ? WARN : f.g.ink; c.lineWidth = 4 + w; c.beginPath(); c.arc(Math.cos(bend) * (r0 + r1) / 2, Math.sin(bend) * (r0 + r1) / 2, (r1 - r0) / 2, bend + Math.PI, bend, dir > 0); c.arc(0, 0, r1, bend, head, dir > 0); c.stroke();
          c.beginPath(); c.moveTo(hx * r1 + tx * 12 * s, hy * r1 + ty * 12 * s); c.lineTo(hx * (r1 + 7.5 * s) - tx * 2 * s, hy * (r1 + 7.5 * s) - ty * 2 * s); c.lineTo(hx * (r1 - 7.5 * s) - tx * 2 * s, hy * (r1 - 7.5 * s) - ty * 2 * s); c.fill();
        }
        c.restore();
      }
    });
  }
  /** Close: a red wedge beside the ship, on the side it comes from. Out of sight: a tick at the edge of the view. */
  private alarms(f: Frame): void {
    const { w, view: v } = f; const s = w.ship; if (w.phase !== 'play') return; let near = 0;
    for (const t of this.threats) {
      const a = angleOf(t.x - s.x, t.y - s.y); const k = clamp01(1 - t.eta / 1.5);
      if (!inView(f, t.x, t.y, -6)) { const m = 31 * f.px; const x = clamp(t.x, v.x0 + m, v.x1 - m); const y = clamp(t.y, v.y0 + m, v.y1 - m); this.wedge(f, x, y, angleOf(t.x - x, t.y - y), 11 + 8 * k); }
      else if (t.eta < 0.85 && near++ < 2) { const p = at(s, a, 44 - 8 * k); this.wedge(f, p.x, p.y, a, 6 + 5 * k); }
    }
  }
  private wedge(f: Frame, x: number, y: number, a: number, r: number): void { const { c } = f; c.save(); c.translate(x, y); c.rotate(a); for (let i = 0; i < 2; i++) { const q = i ? r : r + 3.5; c.fillStyle = i ? RED : f.g.ink; c.beginPath(); c.moveTo(0, -q); c.lineTo(q * 1.05, q * 0.62); c.lineTo(0, q * 0.2); c.lineTo(-q * 1.05, q * 0.62); c.fill(); } c.restore(); }

  // ---- shots ---------------------------------------------------------------
  /** Something you can have. A pale scalloped coin, turning slowly, with the power standing on it. */
  private token(f: Frame, s: Shot, power: Power): void {
    const hue = POWER_COLOR[power]; const pop = spring(clamp01(s.age / 0.28)); const r = Math.max(9, s.r) * 0.98 * pop; const ship = f.w.ship; const { c } = f; const d = Math.hypot(ship.x - s.x, ship.y - s.y); const v = Math.hypot(s.vx, s.vy);
    if (v > 20 && !f.calm) { const ux = s.vx / v; const uy = s.vy / v; const l = Math.min(34, s.age * v * 0.5); c.fillStyle = fade(hue, 0.5); c.beginPath(); c.moveTo(s.x - uy * r, s.y + ux * r); c.lineTo(s.x - ux * (r + l), s.y - uy * (r + l)); c.lineTo(s.x + uy * r, s.y - ux * r); c.fill(); }
    cut(f, COIN, { x: s.x, y: s.y, a: f.calm ? 0 : f.t * 1.3 + s.id, scale: r * 1.62, h: 3, z: FLY, color: IVORY });
    drawPower(f, power, s.x, s.y, r * 0.92, { h: 4, z: FLY + 3, shadow: 0, a: power === 'drill' ? angleOf(s.vx, s.vy) : Math.sin(f.t * 5 + s.id) * 0.18 });
    // A mint ring closes on it as it nears. When the ring lands and turns white, opening the net now would catch it hot.
    const vx = s.vx - ship.vx * 0.6; const vy = s.vy - ship.vy * 0.6; const closing = d ? ((ship.x - s.x) * vx + (ship.y - s.y) * vy) / d : 0; const away = d - NET.reach - s.r; if (closing < 40 || away < 0 || f.w.phase !== 'play') return;
    const eta = away / closing; if (eta > 0.75) return; const now = eta < NET.hot; const k = clamp01((eta - NET.hot) / 0.58); const p = lift(f, s.x, s.y, FLY + 4); const q = r * 1.78 + k * 26; c.lineCap = 'butt';
    for (let pass = 0; pass < 2; pass++) { c.strokeStyle = pass ? now ? ROLE.impact : MINT : f.g.ink; c.lineWidth = (now ? 4 : 2.8) + (pass ? 0 : 3); c.beginPath(); if (now) c.arc(p.x, p.y, q, 0, TAU); else for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + k * 1.4 + 0.35; c.moveTo(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q); c.arc(p.x, p.y, q, a, a + 0.95); } c.stroke(); }
  }
  /** Something that will hurt you: sharp, dark at the heart, nothing round about it. */
  private barb(f: Frame, s: Shot): void {
    const { c } = f; const a = angleOf(s.vx, s.vy); const r = Math.max(6, s.r) * 1.15; const v = Math.hypot(s.vx, s.vy); const l = Math.min(90, v * 0.13, s.age * v); c.save(); c.translate(s.x, s.y); c.rotate(a);
    for (let i = 0; i < 2; i++) { c.fillStyle = i ? RED : DARK; const h = r * (i ? 0.4 : 0.85); c.beginPath(); c.moveTo(-h, r * 0.5); c.lineTo(-h * 0.3, r + l * (i ? 0.45 : 0.7)); c.lineTo(0, r * 1.2 + l * (i ? 0.4 : 0.5)); c.lineTo(h * 0.3, r + l * (i ? 0.6 : 1)); c.lineTo(h, r * 0.5); c.fill(); } c.restore();
    const p = lift(f, s.x, s.y, FLY + 4); c.save(); c.translate(p.x, p.y); c.rotate(a); c.scale(r, r); c.strokeStyle = f.g.ink; c.lineWidth = 5 / r; c.lineJoin = 'miter'; poly(c, BARB); c.stroke(); c.restore();
    cut(f, BARB, { x: s.x, y: s.y, a, scale: r, h: 4, z: FLY, color: RED, rim: 0.3 }); c.save(); c.translate(p.x, p.y); c.rotate(a); c.scale(r, r); c.fillStyle = PUPIL; poly(c, BARB_CORE); c.fill(); c.restore();
  }
  /** Yours now: bigger, faster, dragging a long strip of its own colour with an ivory edge. */
  private thrown(f: Frame, s: Shot): void {
    const { c } = f; const hue = s.power ? POWER_COLOR[s.power] : IVORY; const a = angleOf(s.vx, s.vy); const v = Math.hypot(s.vx, s.vy) || 1; const ux = s.vx / v; const uy = s.vy / v; const strip = (h: number, l: number, wob: number, color: string): void => { c.fillStyle = color; c.beginPath(); c.moveTo(s.x - uy * h, s.y + ux * h); c.lineTo(s.x - ux * l - uy * wob, s.y - uy * l + ux * wob); c.lineTo(s.x + uy * h, s.y - ux * h); c.fill(); };
    if (s.splinter) { const k = clamp01(1 - s.age / s.life); const r = Math.max(5, s.r) * (0.8 + 0.5 * k); strip(r * 0.5, 24 * k, 0, fade(hue, 0.75)); cut(f, SPLINTER, { x: s.x, y: s.y, a: s.id * 2.4 + (f.calm ? 0 : f.t * 22 * (s.id % 2 ? 1 : -1)), scale: r, h: 3, z: FLY, color: hue }); return; }
    const r = Math.max(9, s.r) * (s.hot ? 1.45 : 1.18); const l = Math.min(s.hot ? 120 : 78, s.age * v); const wob = f.calm ? 0 : Math.sin(f.t * 40 + s.id) * 2.5; strip(r * 0.95, l * 0.72, wob, s.hot ? MINT : IVORY); strip(r * 0.66, l, wob, hue); strip(r * 0.2, l * 0.5, wob, IVORY);
    const spin = f.calm ? a : s.power === 'split' ? f.t * 13 : s.power === 'bomb' ? f.t * 5 : a; if (s.power !== 'drill') { const p = lift(f, s.x, s.y, FLY + 3); c.fillStyle = f.g.ink; c.beginPath(); c.arc(p.x, p.y, r * 1.22, 0, TAU); c.fill(); }
    drawPower(f, s.power ?? 'slug', s.x, s.y, r, { a: spin, h: 7, z: FLY, hot: s.hot });
  }

  // ---- drones --------------------------------------------------------------
  private drone(f: Frame, d: Drone): void {
    const { c, w, g } = f; const open = this.open.get(d.id) ?? 0; const warn = d.mode === 'warning'; const flash = clamp01(d.flash); const hunting = d.mode === 'hunting'; const v = Math.hypot(d.vx, d.vy);
    const awake = d.mode === 'docked' ? 0 : warn ? 0.55 : 1; const lit = !warn && flash > 0.55 ? ROLE.impact : undefined; const main = lit ?? mix(g.paper, RED, awake); const dark = lit ?? mix(g.paperShade, DARK, awake); const color = [main, dark]; const a = angleOf(w.ship.x - d.x, w.ship.y - d.y);
    if (warn) this.brace(f, d, d.kind === 'blob' ? 30 : 21, flash);
    if (hunting && v > 40 && !f.calm) for (let i = d.kind === 'blob' ? 1 : 2; i > 0; i--) { const k = i * 0.045; const s = d.kind === 'blob' ? 14 : 11; c.fillStyle = mix(g.back, DARK, 0.75 - i * 0.25); c.save(); c.translate(d.x - d.vx * k, d.y - d.vy * k); c.rotate(d.face + d.age * (d.kind === 'spark' ? 9 : 0) - i * 0.3); poly(c, d.kind === 'kite' ? [0, -20, 13, -4, 0, 17, -13, -4] : star(d.kind === 'spark' ? 4 : 7, s * 1.35, s * (d.kind === 'spark' ? 0.5 : 1))); c.fill(); c.restore(); }
    if (d.kind === 'spark') { // jumpy: a folded throwing star. Docked, it is only one more bit of wall.
      const s = (0.74 + 0.36 * open) * (warn ? 1 - 0.22 * flash : 1); folded(f, SPARK, { x: d.x, y: d.y, a: d.face + (hunting && !f.calm ? d.age * 9 : 0), scale: s, z: FLY, color }); this.peer(f, d, a, 4.4, awake);
    } else if (d.kind === 'kite') { // aloof: long, level, trailing bows
      const tail = this.bows.get(d.id); if (tail) { c.strokeStyle = dark; c.lineWidth = 1.8; c.beginPath(); for (const p of tail) c.lineTo(p.x, p.y); c.stroke(); for (let i = 2; i < tail.length; i += 2) { const p = tail[i]!; const q = tail[i - 1]!; c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.y - q.y, p.x - q.x)); c.fillStyle = i % 4 ? main : dark; c.beginPath(); for (const e of [-1, 1]) { c.moveTo(0, 0); c.lineTo(3.4, 6.5 * e); c.lineTo(-3.4, 6.5 * e); c.closePath(); } c.fill(); c.restore(); } }
      folded(f, KITE, { x: d.x, y: d.y, a: d.face, scale: 0.85 + 0.2 * open, roll: f.calm ? 0 : Math.sin(d.age * 2.6) * 0.5, z: FLY + 6, color }); this.peer(f, d, a, 4.8, awake);
    } else { // sulky: a crumpled ball that breathes, and gets smaller and rougher as you hurt it
      const hp = Math.min(3, d.hp); const s = (0.72 + 0.1 * hp) * (0.7 + 0.3 * open) * (1 + (f.calm ? 0 : 0.045 * Math.sin(d.age * (12 - hp * 2)))) * (1 + (warn ? 0.16 * flash : 0) - (lit ? 0.12 : 0)); folded(f, BLOB, { x: d.x, y: d.y, a: d.id + Math.sin(d.age * 1.7) * 0.25, scale: s, z: FLY + 2, color }); this.peer(f, d, a, 7.2 * s, awake);
    }
  }
  /** Everything of theirs has an eye, and it is on you. */
  private peer(f: Frame, d: Drone, a: number, r: number, awake: number): void { const { c } = f; const p = lift(f, d.x, d.y, FLY + 9); c.save(); c.translate(p.x, p.y); const dot = (x: number, y: number, q: number, color: string): void => { c.fillStyle = color; c.beginPath(); c.arc(x, y, q, 0, TAU); c.fill(); }; dot(0, 0, r + 1.6, PUPIL); if (awake < 0.2) { c.fillStyle = f.g.paperLit; c.fillRect(-r * 0.8, -0.9, r * 1.6, 1.8); } else { dot(0, 0, r, IVORY); dot(Math.sin(a) * r * 0.42, -Math.cos(a) * r * 0.42, r * 0.5, PUPIL); } c.restore(); }
  /** About to leap: yellow ticks closing in on it. */
  private brace(f: Frame, d: Drone, r: number, k: number): void { const { c } = f; c.save(); c.translate(d.x, d.y); c.rotate(Math.PI / 4); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); for (let p = 0; p < 2; p++) { const s = p ? 0.72 : 1.15; const y = -(r + (1 - k) * 16); c.fillStyle = p ? WARN : f.g.ink; c.beginPath(); c.moveTo(0, y + 6 * s); c.lineTo(6.5 * s, y - 4 * s); c.lineTo(-6.5 * s, y - 4 * s); c.fill(); } } c.restore(); }

  // ---- you -----------------------------------------------------------------
  /** The net is a paper fan that swings right round you. Breath is how many of its pleats are still lit; white edges mean anything caught now is hot. */
  private net(f: Frame, s: Ship): void {
    const k = this.fan; if (k < 0.04) return; const { c } = f; const n = 18; const half = Math.PI * clamp(0.25 + k * 0.85, 0, 1); const r = RIM * (0.45 + 0.55 * clamp(this.spread, 0, 1.2)) * (1 + this.pop * 0.16); const p = lift(f, s.x, s.y, FLY); const lit = Math.ceil(clamp01(s.breath) * n); const low = s.breath < 0.3 && !f.calm && f.t * 10 % 1 < 0.5; const hot = s.net && s.netFor <= NET.hot; const from = 13; const edge = hot ? ROLE.impact : MINT;
    c.save(); c.translate(p.x, p.y); c.rotate(s.face); c.lineCap = 'butt'; const to = (a: number, q: number, first = false): void => { if (first) c.moveTo(Math.sin(a) * q, -Math.cos(a) * q); else c.lineTo(Math.sin(a) * q, -Math.cos(a) * q); };
    for (let pass = 0; pass < 2; pass++) { // odd pleats lean to the light, even ones away
      c.fillStyle = this.pop > 0.35 ? fade(this.popHue, pass ? 0.6 : 0.42) : pass ? fade(IVORY, 0.34) : fade('#b9ad8c', 0.3); c.beginPath(); for (let i = pass; i < n; i += 2) { const a0 = -half + i * 2 * half / n; const a1 = a0 + 2 * half / n; to(a0, from, true); to(a0, r); to((a0 + a1) / 2, r * 1.09); to(a1, r); to(a1, from); c.closePath(); } c.fill();
    }
    for (let pass = 0; pass < 3; pass++) { c.strokeStyle = pass === 0 ? fade(f.g.ink, 0.7) : pass === 1 ? fade(IVORY, 0.4) : low ? IVORY : edge; c.lineWidth = pass === 0 ? 6 : pass === 1 ? 2 : hot ? 4.5 : 3.4; c.beginPath(); for (let i = 0; i < n; i++) { if (pass === 2 && Math.abs(i - (n - 1) / 2) > lit / 2) continue; const a0 = -half + i * 2 * half / n; const a1 = a0 + 2 * half / n; to(a0, r, true); to((a0 + a1) / 2, r * 1.09); to(a1, r); } c.stroke(); }
    c.restore();
  }
  private ribbon(f: Frame, s: Ship): void {
    const { c } = f; const p = this.tail; const n = p.length; if (n < 2) return; const fast = s.boost > 0; const wide = fast ? 6.5 : 4;
    for (let pass = 0; pass < 3; pass++) { // its shadow, then the folds that take the light, then the ones that lose it
      c.fillStyle = pass === 0 ? fade(f.g.shadow, 0.4) : pass === 1 ? IVORY : fast ? MINT : mix(MINT, IVORY, 0.35); const o = pass ? 0 : 6; c.beginPath();
      for (let i = pass === 2 ? 1 : 0; i < n - 1; i += pass ? 2 : 1) { const a = p[i]!; const b = p[i + 1]!; const dx = b.x - a.x; const dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1; const w0 = wide * (1 - i / n); const w1 = wide * (1 - (i + 1) / n); const nx = -dy / d; const ny = dx / d; c.moveTo(a.x + nx * w0 + o, a.y + ny * w0 + o * 1.5); c.lineTo(b.x + nx * w1 + o, b.y + ny * w1 + o * 1.5); c.lineTo(b.x - nx * w1 + o, b.y - ny * w1 + o * 1.5); c.lineTo(a.x - nx * w0 + o, a.y - ny * w0 + o * 1.5); c.closePath(); } c.fill();
    }
    // Caught powers are tied on like bows, next to go nearest the ship.
    s.held.forEach((h, i) => { const q = p[Math.min(n - 1, 5 + i * 6)]!; const b = p[Math.min(n - 1, 6 + i * 6)]!; const size = (h.hot ? 8.6 : 7.4) * (1 + (i === s.held.length - 1 ? this.pop * 0.7 : 0)) * (1 - (i === 0 ? this.loaded * 0.35 : 0)); if (h.hot) cut(f, HOT, { x: q.x, y: q.y, a: f.calm ? 0 : f.t * 2.2 + i, scale: size * 1.75, h: 2, z: FLY, color: ROLE.impact }); else { c.fillStyle = f.g.ink; c.beginPath(); c.arc(q.x, q.y, size * 1.35, 0, TAU); c.fill(); } drawPower(f, h.power, q.x, q.y, size, { h: 3, z: FLY + 2, hot: h.hot, shadow: 0, a: angleOf(q.x - b.x, q.y - b.y) }); });
  }
  private ship(f: Frame, s: Ship): void {
    const { c } = f; const lost = clamp(s.maxLights - s.lights, 0, 4); const last = s.lights <= 1; const spread = this.spread; const rec = s.recoil * s.recoil; const x = s.x - Math.sin(s.face) * rec * 6; const y = s.y + Math.cos(s.face) * rec * 6;
    for (let i = this.ghosts.length - 1; i >= 0; i--) { const q = this.ghosts[i]!; const k = 1 - (i + 1) / 8; c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.scale(0.6 + k * 0.4, 0.6 + k * 0.4); c.fillStyle = mix(f.g.back, q.k, 0.12 + 0.55 * k * k); poly(c, HULL); c.fill(); c.restore(); }
    this.ribbon(f, s);
    const wob = last && !f.calm ? Math.sin(f.t * 23) * 0.09 : 0; const st = this.stretch; const tx = 21 + 6 * spread - st * 26; const ty = 14 - 10 * spread + st * 20; const tl = lost > 0 ? 0.72 : 1; const tr = lost > 2 ? 0.66 : 1; const nose = -23 - st * 34;
    // The hull is six folds round a raised spine. Each light lost bends or tears one of them.
    const v: [number, number, number][] = [[0, nose, 2], [0, 1, 10], [0, 17 + st * 16, 3], [tx * tr, ty - (lost > 2 ? 5 : 0), lost > 2 ? 6 : 1], [-tx * tl, ty - (lost > 0 ? 4 : 0), lost > 0 ? 7 : 1], [5.5, 6, 5], [-5.5, 6, 5], [9, 13, 2], [-9, 13, 2]];
    const faces: number[][] = [[0, 3, 5], [0, 6, 4], [5, 3, 7], [6, 8, 4], [1, 5, 2], [1, 2, 6], [0, 5, 1], [0, 1, 6]]; const tint = [0, 0, 0, 0, 1, 1, 0, 0]; if (lost > 1) { faces.splice(3, 1); tint.splice(3, 1); } if (lost > 3) { faces.splice(2, 1); tint.splice(2, 1); }
    const p = lift(f, x, y, FLY + 5); const roll = f.calm ? this.roll * 0.4 : this.roll;
    c.save(); c.translate(p.x, p.y); c.rotate(s.face + wob); c.strokeStyle = f.g.ink; c.lineWidth = 7; c.lineJoin = 'round'; c.beginPath(); for (const i of [0, 3, 7, 2, 8, 4]) { const q = v[i]!; c.lineTo(q[0] * Math.cos(roll) + q[2] * Math.sin(roll), q[1]); } c.closePath(); c.stroke(); c.restore();
    const blink = this.struck > 0 && s.hurt > 0 && !f.calm && f.t * 9 % 1 < 0.42; const dash = piercing(s);
    folded(f, { v, f: faces, tint }, { x, y, a: s.face + wob, roll, z: FLY, color: blink ? [mix(IVORY, f.g.back, 0.55), mix(MINT, f.g.back, 0.55)] : dash ? [mix(IVORY, POWER_COLOR.drill, 0.6), POWER_COLOR.drill] : [IVORY, MINT] });
    if (lost > 0) { c.save(); c.translate(p.x, p.y); c.rotate(s.face + wob); c.strokeStyle = '#7c6f52'; c.lineWidth = 1.3; c.lineCap = 'butt'; c.beginPath(); c.moveTo(-3, -9); c.lineTo(-7, 0); c.lineTo(-5, 4); if (lost > 1) { c.moveTo(3, -6); c.lineTo(8, 1); c.lineTo(6, 5); c.lineTo(11, 8); } if (lost > 2) { c.moveTo(0, -17); c.lineTo(-3, -11); c.lineTo(2, -8); } c.stroke(); c.restore(); }
    if (s.worn) this.worn(f, s, s.worn, p);
  }
  private worn(f: Frame, s: Ship, w: { power: Power; left: number }, p: Vec): void {
    const { c } = f; const hue = POWER_COLOR[w.power]; if (w.left < 0.8 && w.power !== 'slug' && !f.calm && f.t * 12 % 1 < 0.4) return; c.lineCap = 'butt';
    if (w.power === 'slug') for (let i = 0; i < 3; i++) { slab(c, p.x + (i ? 0 : 4), p.y + (i ? 0 : 7), 33, i === 2 ? 3 : 9, s.face, i === 2 ? 0.85 : 0.95); c.fillStyle = i === 0 ? fade(f.g.shadow, 0.45) : i === 1 ? hue : mix(hue, IVORY, 0.6); c.fill(); }
    else if (w.power === 'split') bladesOf(f.w).forEach((q, i) => { const a = f.w.time * BLADES.turn + i * Math.PI; cut(f, BLADE, { ...q, a: a + Math.PI / 2 + 0.5, h: 4, z: FLY, color: hue }); c.strokeStyle = fade(hue, 0.6); c.lineWidth = 4; c.beginPath(); c.arc(s.x, s.y, BLADES.r, a - Math.PI / 2 - 1.1, a - Math.PI / 2 - 0.25); c.stroke(); });
    else if (w.power === 'drill') { c.save(); c.translate(p.x, p.y); c.rotate(s.face); c.fillStyle = hue; for (const k of [-1, 1]) { c.beginPath(); c.moveTo(k * 3, -40); c.lineTo(k * 21, -6); c.lineTo(k * 14, -10); c.closePath(); c.fill(); } c.restore(); }
  }
}
