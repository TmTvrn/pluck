// OWNER: Papermaker. Parallax paper depth behind (and in front of) play, folds and unfolding country, grooves, spools, debris, scraps.
import { TAU, at, rng, turnTo } from '../types.ts';
import type { GameEvent, Groove, Region, RegionId, Vec, World } from '../types.ts';
import { DAWN, GROUND, ROLE, dawn, fade, mix, tone } from '../color.ts';
import type { Ground } from '../color.ts';
import { foldPress } from '../sim/world.ts';
import { LIGHT, grain, arc, cast, clamp01, cut, folded, inView, lift, poly, smooth, spring, torn } from './kit.ts';
import type { Folded, Frame } from './kit.ts';
import { Grid } from './grid.ts';
import { Sheets } from './sheets.ts';
import type { Sheet } from './sheets.ts';
import { SIDES, corner, flapLength, makeCountry, makeDeep } from './country.ts';
import type { Country } from './country.ts';

/** 0 while a region is folded, rising to 1 as things inside it stand up: castles, grooves and spools pop up last. */
export const risen = (w: World, id: RegionId): number => { const o = w.regions.find((r) => r.id === id)?.open ?? 1; return clamp01((o - 0.5) / 0.5); };
let spread = 0; let source: Vec = { x: 0, y: 0 };
const blend = new Map<string, Ground>();
/** The ground colours of the country a thing belongs to, there and now: its own by night, gold once morning has reached it. */
export function groundAt(id: RegionId, x: number, y: number): Ground {
  if (!spread) return GROUND[id]; const n = spread === Infinity ? 12 : Math.round(12 * smooth((spread - Math.hypot(x - source.x, y - source.y)) / 260)); if (!n) return GROUND[id]; if (n === 12) return DAWN;
  const key = id + n; let g = blend.get(key); if (!g) blend.set(key, g = dawn({ ...GROUND[id] }, n / 12)); return g;
}
const wheel = new Map<string, Folded>();
/** A crumpled ball of map: a ragged rim, one off-centre peak, a facet between every pair of folds. */
function crumple(seed: number): Folded { const key = `${seed % 9}`; let m = wheel.get(key); if (!m) { const r = rng((seed % 9) * 83 + 2); const n = 9; const v: [number, number, number][] = []; for (let i = 0; i < n; i++) { const a = (i + r() * 0.5) / n * TAU; const d = 0.8 + r() * 0.3; v.push([Math.sin(a) * d, -Math.cos(a) * d, 0]); } for (let i = 0; i < 3; i++) { const a = (i + r() * 0.6) / 3 * TAU; v.push([Math.sin(a) * 0.42, -Math.cos(a) * 0.42, 0.45 + r() * 0.25]); } const f: number[][] = []; for (let i = 0; i < n; i++) { const p = n + Math.floor(i / 3); f.push([i, (i + 1) % n, p]); if (i % 3 === 2) f.push([(i + 1) % n, n + (Math.floor(i / 3) + 1) % 3, p]); } f.push([n, n + 1, n + 2]); wheel.set(key, m = { v, f }); } return m; }

export class Sky {
  readonly grid = new Grid(); private sheets = new Sheets(); private deep: ReturnType<typeof makeDeep> | undefined; private lands: Country[] = []; private of: World | undefined; private n = 0; private spun = new Map<string, number>(); private near = 0; private wings = 0;
  /** How far morning has spread from the last Eye. */
  private morning = 0;
  constructor() { if (typeof document !== 'undefined') void document.fonts?.load('34px "Libre Caslon Text"').then(() => this.sheets.flush(), () => undefined); }
  resize(w: number, h: number): void { this.sheets.resize(w < h ? w / 760 : Math.min(w / 1100, h / 800)); }

  update(f: Frame, events: readonly GameEvent[]): void {
    const { w, g } = f; if (this.of !== w) { this.of = w; if (!this.deep || this.lands.some((l, i) => l.region.x !== w.regions[i]!.x)) { this.deep = makeDeep(w); this.lidded.clear(); this.sheets.flush(); this.lands = w.regions.map((r) => makeCountry(r, w)); } else this.lands.forEach((l, i) => { l.region = w.regions[i]!; }); }
    const last = w.regions.find((r) => r.id === 'center')!; this.morning = w.phase === 'ending' ? 40 + w.since ** 2 * 130 : last.done ? Infinity : 0; spread = this.morning; source = last;
    if (this.morning) dawn(g, this.morning === Infinity ? 1 : smooth((this.morning - Math.hypot(f.cam.x - last.x, f.cam.y - last.y)) / 500));
    for (const e of events) this.feel(f, e);
    const s = w.ship; const v = Math.hypot(s.vx, s.vy);
    if (f.dt && w.phase === 'play') { if (v > 60) this.grid.comb(s.x, s.y, s.vx * f.dt * 3.4, s.vy * f.dt * 3.4, s.boost > 0 ? 88 : 58, 'you', s.boost > 0 ? 0.9 : 0.42); for (const q of w.shots) if (q.power && inView(f, q.x, q.y, 40)) this.grid.comb(q.x, q.y, q.vx * f.dt * 2, q.vy * f.dt * 2, q.hot ? 62 : 46, q.power, q.mine ? 0.75 : 0.5); }
    this.grid.update(f, w);
    // Paint what we are heading for before we get there.
    this.sheets.begin(3.5); if (++this.n % 7 === 0) { this.sheets.renew(); const lod = this.sheets.lod(f); const hw = (f.view.x1 - f.view.x0) / 2 + 60; const hh = (f.view.y1 - f.view.y0) / 2 + 60; const cx = f.cam.x + f.cam.vx * 1.3; const cy = f.cam.y + f.cam.vy * 1.3; for (const q of this.deep!.sheets) this.sheets.prepare(q, this.morning > 0, cx, cy, hw, hh, lod); for (const l of this.lands) if (Math.hypot(l.region.x - cx, l.region.y - cy) < l.region.r * 1.1 + hw) for (const q of l.region.open > 0 ? l.sheets : [this.lid(f, l.region)]) this.sheets.prepare(q, this.morning > 0, cx, cy, hw, hh, lod); }
    if (events.some((e) => e.type === 'shut')) for (const l of this.lands) if (l.region.open === 0) for (const q of l.sheets) this.sheets.prepare(q, false, l.region.x, l.region.y, l.region.r * 1.1, l.region.r * 1.1, 1, true);
    const riding = w.grooves.find((q) => q.id === s.groove); if (riding && !riding.castle) this.spun.set(riding.id, (this.spun.get(riding.id) ?? 0) + s.spin * f.dt);
    let close = 9999; if (s.mode === 'flight') for (const q of w.grooves) close = Math.min(close, Math.abs(Math.hypot(q.x - s.x, q.y - s.y) - q.r)); this.near = close;
  }
  /** Everything that happens leaves a mark in the lines. */
  private feel(f: Frame, e: GameEvent): void {
    const q = this.grid; const home = (id: string): Vec => f.w.castles.find((c) => c.id === id) ?? f.w.ship;
    switch (e.type) {
      case 'catch': q.wave(e.x, e.y, e.hot ? -9 : -6, 230, e.power); break;
      case 'throw': q.wave(e.x, e.y, e.hot ? 7 : 5, 200, e.power); break;
      case 'wear': q.wave(e.x, e.y, 9, 300, e.power); break;
      case 'fire': if (e.power) q.wave(e.x, e.y, 5, 170, e.power); break;
      case 'crack': q.wave(e.x, e.y, 4, 150, e.power ?? 'none'); break;
      case 'break': q.wave(e.x, e.y, 9, 300, e.power ?? 'none'); break;
      case 'regrow': q.wave(e.x, e.y, -5, 140); break;
      case 'eye-hit': q.wave(e.x, e.y, 12, 460, e.counter ? 'you' : 'none', 760); break;
      case 'blast': q.wave(e.x, e.y, 15, e.r * 3.4, 'bomb', 800); break;
      case 'clear-shots': q.wave(e.x, e.y, 10, e.r * 1.6, 'bomb', 760); break;
      case 'hit': case 'fall': q.wave(e.x, e.y, 15, 420); break;
      case 'latch': q.wave(e.x, e.y, 6, 220, 'you'); break;
      case 'castoff': q.wave(e.x, e.y, 8, 260, 'you'); break;
      case 'boost': q.wave(e.x, e.y, 6, 200, 'you'); break;
      case 'lane': q.wave(e.x, e.y, 3, 120); break;
      case 'scrap': q.wave(e.x, e.y, 9, 420, 'you', 480); break;
      case 'drone-die': q.wave(e.x, e.y, 7, 220); break;
      case 'ricochet': q.wave(e.x, e.y, 3, 110); break;
      case 'snipe': q.wave(e.x, e.y, 9, 260); break;
      case 'reverse': case 'wake': { const c = home(e.castle); q.wave(c.x, c.y, 8, 480); break; }
      case 'phase': { const c = home(e.castle); q.wave(c.x, c.y, 15, 760, 'none', 820); break; }
      case 'shut': { const c = home(e.castle); q.wave(c.x, c.y, 16, 1200, 'you', 560); break; }
      case 'unfold': { const r = f.w.regions.find((k) => k.id === e.region)!; q.wave(r.x, r.y, 16, 1500, 'none', 900); break; }
      default: break;
    }
  }

  behind(f: Frame): void {
    const { w, c } = f; const night = this.morning !== Infinity; const last = w.regions.find((r) => r.id === 'center')!;
    if (night) this.ground(f, false);
    if (this.morning > 0) { c.save(); if (night) { c.beginPath(); c.arc(last.x, last.y, this.morning, 0, TAU); c.clip(); } c.fillStyle = DAWN.far; c.fillRect(f.view.x0, f.view.y0, f.view.x1 - f.view.x0, f.view.y1 - f.view.y0); this.ground(f, true); c.restore(); if (night) { c.strokeStyle = DAWN.paperLit; c.lineWidth = 7; c.beginPath(); c.arc(last.x, last.y, this.morning, 0, TAU); c.stroke(); } }
    this.grid.draw(f); this.tracks(f); this.adrift(f);
  }
  private ground(f: Frame, day: boolean): void {
    const [stars, clouds] = this.deep!.sheets as [Sheet, Sheet]; const here = this.lands.filter((l) => inView(f, l.region.x, l.region.y, l.region.r * 1.35)); const open = here.filter((l) => l.region.open > 0); const lids = here.filter((l) => l.region.open === 0);
    this.sheets.draw(f, [stars, ...(day ? [] : [() => this.watch(f)]), clouds, () => { for (const l of here) if (l.region.open > 0) this.flaps(f, l.region, day, false); }, ...[0, 1, 2].flatMap((k) => open.map((l) => l.sheets[k]!)), ...lids.map((l) => this.lid(f, l.region))], day);
    for (const l of here) if (l.region.open < 1) this.flaps(f, l.region, day, true, l.region.open === 0);
  }
  private lidded = new Map<RegionId, Sheet>();
  /** A shut country does not move, so its lid is kept as tiles like any other sheet. */
  private lid(f: Frame, r: Region): Sheet {
    let s = this.lidded.get(r.id); if (s) return s; const { w } = f; const trace = (c: CanvasRenderingContext2D): void => { c.beginPath(); for (let i = 0; i < SIDES; i++) { const p = corner(r, i); c.lineTo(p.x, p.y); } c.closePath(); };
    s = { key: `${r.id}lid`, p: 1, x: r.x, y: r.y, reach: r.r * 1.12, fine: 0.8, fall: 26, thick: 3, paints: () => ({ face: '#000000', side: '#000000', lit: '#000000', shadow: '#000000', dark: 0, print: '#000000', ink: '#000000' }), mask: (c) => { trace(c); c.fill(); },
      raw: (c, day, x, y, q) => { const g = day ? DAWN : GROUND[r.id]; c.save(); c.translate(-LIGHT.x * 26, -LIGHT.y * 26); trace(c); c.fillStyle = fade(g.shadow, 0.55); c.fill(); c.restore(); c.translate(-r.x, -r.y); const still = { ...w, ship: { ...w.ship, x: r.x, y: r.y + 1 } }; const at0: Frame = { c, w: still, cam: { x: r.x, y: r.y, zoom: 1, vx: 0, vy: 0 }, g, t: 0, dt: 0, calm: true, px: 1, view: { x0: r.x + x - q, y0: r.y + y - q, x1: r.x + x + q, y1: r.y + y + q } }; this.flaps(at0, { ...r, open: 0 }, day, true); grain(c, 0.8); } };
    this.lidded.set(r.id, s); return s;
  }

  /** Eyes among the stars. They open as you pass, follow you, and shut for good with their country's Eye. */
  private watch(f: Frame): void {
    const { c, g, w, cam } = f; c.lineWidth = 1.6;
    for (const q of this.deep!.watchers) {
      const x = q.x + cam.x * 0.8; const y = q.y + cam.y * 0.8; if (!inView(f, x, y, 30)) continue; const done = w.regions.find((r) => r.id === q.region)!.done; const d = Math.hypot(x - w.ship.x, y - w.ship.y);
      const wink = f.calm ? 1 : Math.min(1, Math.abs(Math.sin(f.t * 0.33 + q.seed * 1.7)) * 9); const open = done ? 0 : smooth((520 - d) / 260) * wink; const s = q.s;
      c.strokeStyle = g.paper; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x, y + s * 0.95, x + s, y); if (open > 0.05) c.quadraticCurveTo(x, y - s * 1.05 * open, x - s, y); c.stroke();
      if (open > 0.05) { c.fillStyle = g.paper; const a = Math.atan2(w.ship.y - y, w.ship.x - x); c.globalAlpha = 0.6; c.beginPath(); c.arc(x + Math.cos(a) * s * 0.3, y + Math.sin(a) * s * 0.12 + s * 0.06, s * 0.3 * Math.sqrt(open), 0, TAU); c.fill(); } else { c.beginPath(); for (let i = -1; i < 2; i++) { c.moveTo(x + i * s * 0.5, y + s * (0.5 - Math.abs(i) * 0.12)); c.lineTo(x + i * s * 0.68, y + s * (0.8 - Math.abs(i) * 0.15)); } c.stroke(); }
    } c.globalAlpha = 1;
  }

  /** The panels that hold a country shut. Closed, they lie inward and overlap like the lid of a box; opening, each swings up over
   *  its hinge toward you and falls flat outside, tip tucked under. inward picks the ones still over the country. */
  private flaps(f: Frame, r: Region, day: boolean, inward: boolean, leaning = false): void {
    const { c, w } = f; const g: Ground = day ? DAWN : GROUND[r.id]; const from = Math.atan2(w.ship.x - r.x, r.y - w.ship.y); const press = leaning ? foldPress(w) : 0; if (leaning && press < 0.02) return; // at rest, the tiles have it
    for (let n = 0; n < SIDES; n++) {
      const i = n; const a = corner(r, i); const b = corner(r, i + 1); const m = Math.hypot(a.x + b.x, a.y + b.y); const nx = -(a.x + b.x) / m; const ny = -(a.y + b.y) / m; const mid = (i + 1) / SIDES * TAU; const turn = Math.abs(turnTo(from, mid)) / Math.PI;
      if (leaning && turn > 0.2) continue; const t = clamp01(r.open * 1.75 - turn * 0.75); const e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2; const lean = press * Math.max(0, 1 - turn * 5) * (0.1 + 0.02 * Math.sin(f.t * 17)); const th = Math.PI * Math.max(e, lean * 0.6);
      const over = th < Math.PI / 2; if (over !== inward) continue; const flap = flapLength(r, i); const long = m / 2 * 0.985; const cs = Math.cos(th); const sn = Math.sin(th); const tuck = smooth(th / Math.PI * 2 - 1);
      const pt = (u: number, d0: number): [number, number, number] => { const d = d0 + (Math.min(d0, flap) - d0) * tuck; return [r.x + a.x + (b.x - a.x) * u + nx * d * cs, r.y + a.y + (b.y - a.y) * u + ny * d * cs, d * sn * 0.42 + 3]; };
      if (!inView(f, r.x + (a.x + b.x) / 2 + nx * long * cs / 2, r.y + (a.y + b.y) / 2 + ny * long * cs / 2, long * 0.62 + 120)) continue;
      const k = 1 - tuck; const outline = [pt(0, 0), pt(1, 0), pt(1 - 0.16 * tuck + 0.34 * k, long * 0.62), pt(1 - 0.16 * tuck - 0.02 * k, long), pt(0.16 * tuck + 0.62 * k, long), pt(0.16 * tuck + 0.22 * k, long * 0.62)];
      const up = outline.map(([x, y, h]) => lift(f, x, y, h)); const flat = up.flatMap((q) => [q.x, q.y]);
      const shade = outline.flatMap(([x, y, h]) => { const q = cast(x, y, h * 0.7 + 12); return [q.x, q.y]; }); c.fillStyle = fade(g.shadow, 0.42); poly(c, shade); c.fill();
      // Outside of the map while shut, inside once it has turned over.
      const facing = over ? (nx * LIGHT.x + ny * LIGHT.y) * 0.22 * (1 + sn) + 0.04 : -(nx * LIGHT.x + ny * LIGHT.y) * 0.3 * sn - 0.06; const face = tone(over ? mix(g.mid, g.paperShade, 0.3 + (i % 2) * 0.1) : mix(g.near, g.mid, 0.35), facing);
      c.save(); c.translate(-LIGHT.x * 3, -LIGHT.y * 3); c.fillStyle = tone(face, -0.55); poly(c, flat); c.fill(); c.restore(); c.fillStyle = tone(face, 0.42); poly(c, flat); c.fill(); c.save(); c.clip(); c.translate(-LIGHT.x * 1.4, -LIGHT.y * 1.4); c.fillStyle = face; poly(c, flat); c.fill();
      // Creases, alternately valley and ridge.
      const line = (u0: number, d0: number, u1: number, d1: number, light: boolean): void => { const p = pt(u0, d0); const q = pt(u1, d1); const p2 = lift(f, ...p); const q2 = lift(f, ...q); c.strokeStyle = tone(face, light ? 0.3 : -0.38); c.lineWidth = Math.max(1.4, f.px); c.beginPath(); c.moveTo(p2.x, p2.y); c.lineTo(q2.x, q2.y); c.stroke(); };
      if (over) { // facets between the creases, alternately valley and ridge, and on each the mark of who shut it
        const left = (d: number): number => { const v = d / long; return v < 0.62 ? v / 0.62 * 0.22 : 0.22 + (v - 0.62) / 0.38 * 0.4; }; const right = (d: number): number => { const v = d / long; return v < 0.62 ? 1 + v / 0.62 * 0.34 : 1.34 - (v - 0.62) / 0.38 * 0.36; };
        for (let q = 0; q < 5; q++) { const d0 = long * q * 0.2; const d1 = d0 + long * 0.2; const m0 = (left(d0) + right(d0)) / 2; const m1 = (left(d1) + right(d1)) / 2; for (const h of [0, 1]) { const u0 = h ? m0 : left(d0); const u1 = h ? right(d0) : m0; const u2 = h ? right(d1) : m1; const u3 = h ? m1 : left(d1); const p = [pt(u0, d0), pt(u1, d0), pt(u2, d1), pt(u3, d1)].map((z) => lift(f, ...z)); c.fillStyle = tone(face, (q + h) % 2 ? 0.09 : -0.1); c.beginPath(); for (const z of p) c.lineTo(z.x, z.y); c.closePath(); c.fill();
          const z = pt((u0 + u1 + u2 + u3) / 4, (d0 + d1) / 2); const o = lift(f, ...z); if (th < 0.3 && inView(f, o.x, o.y, 40)) { const e2 = 26 - q * 2; c.strokeStyle = tone(face, -0.34); c.lineWidth = 2.2; c.beginPath(); c.moveTo(o.x - e2, o.y); c.quadraticCurveTo(o.x, o.y + e2 * 0.8, o.x + e2, o.y); for (let l = -1; l < 2; l++) { c.moveTo(o.x + l * e2 * 0.45, o.y + e2 * (0.4 - Math.abs(l) * 0.09)); c.lineTo(o.x + l * e2 * 0.62, o.y + e2 * (0.72 - Math.abs(l) * 0.12)); } c.stroke(); } }
          line(left(d1), d1, right(d1), d1, q % 2 === 0); } line(0.5, 0, 0.8, long, false);
      } else line(0, flap * 0.5, 1, flap * 0.5, true);
      c.restore();
    }
    if (inward && !leaning && r.open < 0.12) this.seal(f, r, g, 1 - r.open / 0.12);
  }
  /** A shut Eye holds the lid down. */
  private seal(f: Frame, r: Region, g: Ground, k: number): void {
    const { c } = f; if (!inView(f, r.x, r.y, 200)) return; const s = 118 * k; const face = mix(g.near, g.paper, 0.42);
    cut(f, torn(s * 1.12, r.r, 22, 0.07), { x: r.x, y: r.y, h: 12, z: 6, color: face }); const p = lift(f, r.x, r.y, 18); c.save(); c.translate(p.x, p.y); c.strokeStyle = g.ink; c.lineWidth = 7 * k; c.beginPath(); c.moveTo(-s * 0.68, -s * 0.05); c.quadraticCurveTo(0, s * 0.62, s * 0.68, -s * 0.05); c.stroke(); c.lineWidth = 5 * k; c.beginPath(); for (let i = -2; i <= 2; i++) { const x = i * s * 0.25; const y = s * (0.28 - Math.abs(i) * 0.075); c.moveTo(x, y); c.lineTo(x * 1.35, y + s * (0.27 - Math.abs(i) * 0.03)); } c.stroke(); c.lineWidth = 2; c.globalAlpha = 0.5; c.beginPath(); c.moveTo(-s * 0.6, -s * 0.34); c.quadraticCurveTo(0, s * 0.02, s * 0.6, -s * 0.34); c.stroke(); c.restore(); c.globalAlpha = 1;
  }

  /** Grooves: rings of card carried over the wells, with a slot cut down the middle for the ship. Drawn in passes so touching rings become one road. */
  private tracks(f: Frame): void {
    const { c, w } = f; const s = w.ship; const list: { q: Groove; k: number; g: Ground; face: string }[] = []; for (const q of w.grooves) if (inView(f, q.x, q.y, q.r + 40)) { const id = q.castle ? w.castles.find((k) => k.id === q.castle)!.region : q.id.split(':')[0] as RegionId; const k = spring(risen(w, id)); if (k > 0.01) { const g = groundAt(id, q.x, q.y); list.push({ q, k, g, face: mix(g.near, g.paper, 0.34) }); } } if (!list.length) return;
    const wide = 31; const ring = (dx: number, dy: number, width: number, color: (n: typeof list[0]) => string, dr = 0): void => { for (const n of list) { c.strokeStyle = color(n); c.lineWidth = width * Math.min(1, n.k); c.beginPath(); c.arc(n.q.x + dx, n.q.y + dy, (n.q.r + dr) * (0.7 + 0.3 * n.k), 0, TAU); c.stroke(); } };
    ring(-LIGHT.x * 15, -LIGHT.y * 15, wide, (n) => fade(n.g.shadow, 0.5));
    for (const { q, k, g } of list) if (!q.castle) this.spool(f, q, k, g);
    ring(1.8, 2.8, wide, (n) => tone(n.face, -0.5)); ring(0, 0, wide, (n) => tone(n.face, 0.45)); ring(0.8, 1.2, wide - 1.6, (n) => n.face);
    c.setLineDash([1.5, 8.5]); c.lineCap = 'butt'; ring(0, 0, 5, (n) => tone(n.face, -0.32), 11); c.setLineDash([]); c.lineCap = 'round';
    ring(1, 1.5, 12, (n) => tone(n.face, 0.5)); ring(0, 0, 11.5, (n) => mix(n.g.ink, n.g.far, 0.3));
    // Your groove warms behind you; in flight, the one you could catch lights its lip.
    const mine = list.find(({ q }) => q.id === s.groove); if (mine && s.mode === 'groove') { const way = Math.sign(s.spin) || 1; const long = Math.min(1.5, Math.abs(s.spin) * 0.55); c.strokeStyle = ROLE.shipAccent; c.lineCap = 'butt'; for (let i = 0; i < 7; i++) { c.globalAlpha = 0.42 * (1 - i / 7); c.lineWidth = 7 - i * 0.6; c.beginPath(); arc(c, mine.q.x, mine.q.y, mine.q.r, s.angle - way * long * i / 7, s.angle - way * long * (i + 1) / 7); c.stroke(); } c.globalAlpha = 1; c.lineCap = 'round'; }
    if (s.mode === 'flight' && this.near < 130) for (const { q } of list) { const d = Math.hypot(q.x - s.x, q.y - s.y); if (Math.abs(d - q.r) > 130) continue; const a = Math.atan2(s.x - q.x, q.y - s.y); const k = 1 - Math.abs(d - q.r) / 130; c.strokeStyle = ROLE.shipAccent; c.globalAlpha = k * 0.8; c.lineWidth = 2.5; c.beginPath(); arc(c, q.x, q.y, q.r + 7, a - 0.12 - k * 0.3, a + 0.12 + k * 0.3); c.stroke(); c.globalAlpha = 1; }
  }
  /** A small paper wheel on a pin. It turns with whoever rides it, and idles otherwise. */
  private spool(f: Frame, q: Groove, k: number, g: Ground): void {
    const { c } = f; const r = (q.r - 10) * k; const a = (this.spun.get(q.id) ?? 0) + (f.calm ? 0 : f.t * 0.1); const face = mix(g.mid, g.paper, 0.3);
    const path = (dx: number, dy: number): void => { c.beginPath(); arc(c, q.x + dx, q.y + dy, r, 0, TAU); for (let i = 0; i < 6; i++) { const b = a + i / 6 * TAU; const p = at(q, b, r * 0.3); c.moveTo(p.x + dx, p.y + dy); arc(c, q.x + dx, q.y + dy, r * 0.8, b + 0.36, b - 0.36); c.closePath(); } };
    path(-LIGHT.x * 15, -LIGHT.y * 15); c.fillStyle = fade(g.shadow, 0.4); c.fill('evenodd'); path(1.6, 2.4); c.fillStyle = tone(face, -0.5); c.fill('evenodd'); path(0, 0); c.fillStyle = tone(face, 0.34); c.fill('evenodd'); path(0.7, 1); c.fillStyle = face; c.fill('evenodd');
    const p = lift(f, q.x, q.y, 6); c.fillStyle = tone(face, -0.45); c.beginPath(); c.arc(p.x + 1.5, p.y + 2.5, r * 0.15, 0, TAU); c.fill(); c.fillStyle = g.paper; c.beginPath(); c.arc(p.x, p.y, r * 0.14, 0, TAU); c.fill(); c.fillStyle = g.ink; c.beginPath(); c.arc(p.x, p.y, r * 0.045, 0, TAU); c.fill();
  }
  private adrift(f: Frame): void {
    const { w } = f; for (const d of w.debris) { if (!inView(f, d.x, d.y, d.r + 20)) continue; const k = risen(w, d.region); const g = groundAt(d.region, d.x, d.y); if (k > 0) folded(f, crumple(d.id), { x: d.x, y: d.y, a: d.angle, scale: d.r * k, z: 5, color: mix(g.paperShade, g.paper, 0.25 + (d.id % 4) * 0.14) }); }
    for (const q of w.scraps) {
      if (q.got || !inView(f, q.x, q.y, 60)) continue; const k = risen(w, q.region); if (k <= 0) continue; const seed = Number(q.id.replace(/\D/g, '')) || 1; const bob = f.calm ? 0 : Math.sin(f.t * 1.7 + seed); const a = f.t * (f.calm ? 0 : 0.35) + seed;
      cut(f, torn(1, seed, 11, 0.32), { x: q.x, y: q.y, a, scale: 21 * k, h: 3, z: 13 + bob * 5, color: ROLE.ship }); const { c } = f; const p = lift(f, q.x, q.y, 16 + bob * 5); c.save(); c.translate(p.x, p.y); c.rotate(a); c.strokeStyle = tone(ROLE.shipAccent, -0.35); c.lineWidth = 2; c.setLineDash([0.1, 5]); c.beginPath(); c.moveTo(-11, 6); c.quadraticCurveTo(0, -9, 11, -2); c.stroke(); c.setLineDash([]); c.rotate(-a);
      const gl = Math.max(0, Math.sin(f.t * 2.1 + seed * 2)) ** 6; if (gl > 0.02) { c.fillStyle = ROLE.impact; c.beginPath(); for (let i = 0; i < 8; i++) { const b = i / 8 * TAU; const d = i % 2 ? 2 : 17 * gl; c.lineTo(9 + Math.sin(b) * d, -9 - Math.cos(b) * d); } c.closePath(); c.fill(); } c.restore();
      if (Math.hypot(q.x - w.ship.x, q.y - w.ship.y) < 420) { c.strokeStyle = ROLE.shipAccent; c.globalAlpha = 0.4; c.lineWidth = 1.5; const u = (f.t * 0.5 + seed * 0.3) % 1; c.globalAlpha = 0.45 * (1 - u); c.beginPath(); c.arc(q.x, q.y, 24 + u * 34, 0, TAU); c.stroke(); c.globalAlpha = 1; }
    }
  }

  /** Nearest layer: the wings of the paper theatre. A dark cut edge runs along the glass in the shape of the country you are in and slides
   *  past faster than the ground, so speed is something you see. It draws back in a fight. */
  front(f: Frame): void {
    const { c, w, cam, view: v } = f; const g = f.g; const s = w.ship; const fight = w.castles.some((k) => k.shutAt === undefined && Math.hypot(k.x - s.x, k.y - s.y) < 640); const want = w.phase === 'unfolding' ? 0.6 : fight || w.phase === 'title' ? 0 : 1; this.wings += (want - this.wings) * Math.min(1, f.dt * 2.2); if (this.wings < 0.02) return;
    const id = w.here; const wave = (q: number, n: number): number => { const h = (i: number): number => rng(i * 379 + n * 7001 + 5)(); // height of the edge at a place along it, 0..1
      if (id === 'harbor') { const u = q / 74; const i = Math.floor(u); const t = u - i; return Math.sqrt(Math.max(0, 1 - (t * 2 - 1) ** 2)) * (0.45 + 0.4 * h(i)); }
      const wide = id === 'loom' ? 26 : id === 'belt' ? 52 : id === 'twins' ? 190 : 150; const u = q / wide; const i = Math.floor(u); const t = u - i; if (id === 'loom') return (i & 1 ? t : 1 - t) * 0.35 + 0.3 + 0.2 * Math.sin(q / 210); const a = h(i); const b = h(i + 1); return 0.2 + 0.8 * (a + (b - a) * (id === 'twins' ? t * t * (3 - 2 * t) : t)); };
    const step = id === 'twins' || id === 'harbor' ? 9 : id === 'loom' ? 26 : id === 'belt' ? 52 : 150; const deep = 30; const back = 42 * (1 - this.wings); const x0 = v.x0; const x1 = v.x1; const y0 = v.y0; const y1 = v.y1; const pan = 1.45; const px = cam.x * pan - cam.x; const py = cam.y * pan - cam.y;
    const day = spread > Math.hypot(cam.x - source.x, cam.y - source.y) + 200; const dark = day ? mix(g.paperShade, g.ink, 0.12) : g.ink; const next = day ? mix(g.paperShade, g.near, 0.45) : tone(g.ink, 0.1);
    const strip = (a: number, b: number, shift: number, side: number, color: string, more: number, n: number, put: (q: number, h: number) => void, close: () => void): void => { c.fillStyle = color; c.beginPath(); for (let q = Math.floor((a + shift) / step) * step; q <= b + shift + step; q += step) put(q - shift, wave(q, side + n * 10) * deep + more - back); close(); c.closePath(); c.fill(); };
    for (const [n, color, more] of [[1, next, 8], [0, dark, 0]] as const) {
      const sx = px * (n ? 1 : 1.25) + n * 333; const sy = py * (n ? 1 : 1.25) + n * 333; const e = 60;
      strip(x0, x1, sx, 0, color, more, n, (x, h) => c.lineTo(x, y0 + h), () => { c.lineTo(x1 + e, y0 - e); c.lineTo(x0 - e, y0 - e); }); strip(x0, x1, sx, 2, color, more, n, (x, h) => c.lineTo(x, y1 - h), () => { c.lineTo(x1 + e, y1 + e); c.lineTo(x0 - e, y1 + e); });
      strip(y0, y1, sy, 1, color, more, n, (y, h) => c.lineTo(x1 - h * 0.7, y), () => { c.lineTo(x1 + e, y1 + e); c.lineTo(x1 + e, y0 - e); }); strip(y0, y1, sy, 3, color, more, n, (y, h) => c.lineTo(x0 + h * 0.7, y), () => { c.lineTo(x0 - e, y1 + e); c.lineTo(x0 - e, y0 - e); });
    }
  }
}
