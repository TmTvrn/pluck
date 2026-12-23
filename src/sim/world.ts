// OWNER: Cartographer. The map: regions, spools, debris, scraps, progress, checkpoints.
import { TAU, angleOf, at, clamp, rng } from '../types.ts';
import type { Castle, Debris, GameEvent, Groove, Region, RegionId, Ship, Vec, World } from '../types.ts';
import { makeCastles } from './castles.ts';
import { makeShip } from './ship.ts';
import { BANDS, LANDS, SCRAPS, SCRAPS_PER_LIGHT, SPOOLS } from './places.ts';

/** `at` and `time` are optional so an older save still loads. */
export interface Progress { shut: string[]; scraps: string[]; at?: string; time?: number; }

export const START = 'blink:1';
export const FALLEN = 1.6; export const UNFOLDING = 4.8;
/** After an Eye shuts, the castle gets this long to open flat before the sky moves. */
const FLOWER = 2.8;
/** Country starts turning you back this far outside a fold, and this far past the open sky. */
const FOLD_BAND = 175; const EDGE_FROM = 340; const EDGE_BAND = 460;
export const PICKUP = 48;

/** What the world remembers that no other module needs. */
interface Extra {
  seen: GameEvent[] | undefined; read: number; flower: number; opening: { id: RegionId; from: number }[];
  bands: Map<number, { about: Vec; r: number; speed: number }>; /** How hard folded country is pushing, 0..1. */ press: number;
}
const extras = new WeakMap<World, Extra>();
const extra = (w: World): Extra => { let e = extras.get(w); if (!e) extras.set(w, e = { seen: undefined, read: 0, flower: 0, opening: [], bands: new Map(), press: 0 }); return e; };
/** Events pushed since this cursor last looked. The list is replaced when the game drains it. */
export function fresh(w: World, cursor: { seen: GameEvent[] | undefined; read: number }): GameEvent[] {
  if (cursor.seen !== w.events) { cursor.seen = w.events; cursor.read = 0; }
  const out = w.events.slice(cursor.read); cursor.read = w.events.length; return out;
}
/** 0..1: how hard the ship is leaning on folded country. For words, sound and paint. */
export const foldPress = (w: World): number => extras.get(w)?.press ?? 0;

/** Regions swinging open in this unfolding. */
export const opening = (w: World): Region[] => { const o = extras.get(w)?.opening ?? []; return w.regions.filter((r) => o.some((q) => q.id === r.id)); };

export const grooveOf = (w: World, id: string | undefined): Groove | undefined => id === undefined ? undefined : w.grooves.find((g) => g.id === id);
const shut = (c: Castle | undefined): boolean => c?.shutAt !== undefined;
/** The region a place belongs to: the one whose edge is nearest. */
export function regionAt(w: World, x: number, y: number): Region { let best = w.regions[0]!; let near = Infinity; for (const r of w.regions) { const d = Math.hypot(x - r.x, y - r.y) - r.r; if (d < near) { near = d; best = r; } } return best; }
/** The unshut castle to go to next: nearest of those in open country. */
export function nextCastle(w: World): Castle | undefined { let best: Castle | undefined; let near = Infinity; for (const c of w.castles) { if (shut(c) || w.regions.find((r) => r.id === c.region)!.open < 1) continue; const d = Math.hypot(c.x - w.ship.x, c.y - w.ship.y); if (d < near) { near = d; best = c; } } return best; }

/** Every groove of one region. Folded country has none: they are added to the world when it opens. */
export const track = (castles: Castle[], region: RegionId): Groove[] => [...castles.filter((c) => c.region === region).flatMap((c) => c.grooves.map((r, lane) => ({ id: `${c.id}:${lane}`, x: c.x, y: c.y, r, lane, castle: c.id }))), ...SPOOLS.filter((s) => s.region === region).map((s) => ({ id: s.id, x: s.x, y: s.y, r: s.r, lane: 0 }))];

export function makeWorld(progress: Progress = { shut: [], scraps: [] }): World {
  const castles = makeCastles();
  for (const c of castles) if (progress.shut.includes(c.id)) { c.shutAt = -99; Object.assign(c.eye, { hp: 0, lid: 1, mood: 'shut' }); for (const r of c.rings) for (const q of r.cells) { q.hp = 0; q.at = -99; } }
  const done = (id: RegionId): boolean => castles.every((c) => c.region !== id || shut(c));
  const regions: Region[] = LANDS.map((l) => ({ id: l.id, name: l.name, x: l.x, y: l.y, r: l.r, castles: castles.filter((c) => c.region === l.id).map((c) => c.id), open: l.after.every(done) ? 1 : 0, done: done(l.id) }));
  const grooves = regions.filter((r) => r.open === 1).flatMap((r) => track(castles, r.id)); const start = grooves.find((g) => g.id === progress.at) ?? grooves.find((g) => g.id === START)!;
  const scraps = SCRAPS.map((s) => ({ ...s, got: progress.scraps.includes(s.id) }));
  const w: World = { phase: 'title', time: progress.time ?? 0, since: 0, ship: makeShip(start, Math.PI), castles, grooves, shots: [], drones: [], debris: [], scraps, regions, here: 'harbor', checkpoint: start.id, events: [], nextId: 1, random: rng(1980) };
  w.ship.maxLights += Math.floor(scraps.filter((s) => s.got).length / SCRAPS_PER_LIGHT); w.ship.lights = w.ship.maxLights; w.here = regionAt(w, start.x, start.y).id;
  scatter(w);
  return w;
}
export const progressOf = (w: World): Progress => ({ shut: w.castles.filter(shut).map((c) => c.id), scraps: w.scraps.filter((s) => s.got).map((s) => s.id), at: w.checkpoint, time: Math.round(w.time) });

// ---- Things adrift --------------------------------------------------------------------------
function scatter(w: World): void {
  const e = extra(w); const random = rng(77);
  for (const b of BANDS) for (let i = 0; i < b.n; i++) {
    const r = b.r + (random() * 2 - 1) * b.wide; const a = (i + random() * 0.7) * TAU / b.n; const p = at(b.about, a, r); const size = b.size[0] + (b.size[1] - b.size[0]) * random() ** 1.7;
    const d: Debris = { id: w.nextId++, r: size, angle: random() * TAU, spin: (random() * 2 - 1) * 14 / size, vx: Math.cos(a) * b.speed, vy: Math.sin(a) * b.speed, region: b.region, ...p };
    e.bands.set(d.id, { about: b.about, r, speed: b.speed }); w.debris.push(d);
  }
}
function drift(w: World, dt: number): void {
  const e = extra(w);
  for (const d of w.debris) {
    const b = e.bands.get(d.id); if (b) {
      // Each rock keeps to its own circle; a knock carries it off for a while and it wanders home.
      const dx = d.x - b.about.x; const dy = d.y - b.about.y; const r = Math.hypot(dx, dy) || 1; const nx = dx / r; const ny = dy / r; const home = (b.r - r) * 0.35; const k = Math.min(1, dt * 0.7);
      d.vx += (-ny * b.speed + nx * home - d.vx) * k; d.vy += (nx * b.speed + ny * home - d.vy) * k;
    }
    d.x += d.vx * dt; d.y += d.vy * dt; d.angle += d.spin * dt;
  }
  if (!w.debris.length) return;
  const s = w.ship;
  if (s.mode === 'flight' && s.worn?.power !== 'drill') for (const d of w.debris) {
    const dx = s.x - d.x; const dy = s.y - d.y; const reach = d.r * 0.92 + 11; const gap2 = dx * dx + dy * dy; if (gap2 >= reach * reach) continue;
    const gap = Math.sqrt(gap2) || 1; const nx = dx / gap; const ny = dy / gap; s.x = d.x + nx * reach; s.y = d.y + ny * reach;
    const vn = (s.vx - d.vx) * nx + (s.vy - d.vy) * ny; if (vn >= 0) continue;
    // Rock never costs a light: it takes your line away, not your life.
    s.vx -= nx * vn * 1.5; s.vy -= ny * vn * 1.5; const push = clamp(900 / (d.r * d.r), 0.12, 0.9); d.vx += nx * vn * push; d.vy += ny * vn * push; d.spin += (nx * s.vy - ny * s.vx) * 0.0012;
    if (vn < -45) w.events.push({ type: 'bump', x: d.x + nx * d.r, y: d.y + ny * d.r, speed: -vn });
  }
  if (w.shots.length) w.shots = w.shots.filter((q) => { if (q.mine) return true; for (const d of w.debris) if ((q.x - d.x) ** 2 + (q.y - d.y) ** 2 < (d.r * 0.92) ** 2) { w.events.push({ type: 'ricochet', x: q.x, y: q.y }); return false; } return true; });
}

// ---- Edges ----------------------------------------------------------------------------------
/** Bend flight toward (nx, ny). depth 0 is a suggestion, 1 is as far as it goes. Speed lost outward is kept sideways, so you curve along it. */
function turnBack(s: Ship, nx: number, ny: number, depth: number, dt: number): void {
  const most = -760 * (1 - depth) ** 1.6; const vn = s.vx * nx + s.vy * ny;
  if (vn < most) { const take = most - vn; let tx = -ny; let ty = nx; if (s.vx * tx + s.vy * ty < 0) { tx = -tx; ty = -ty; } s.vx += nx * take + tx * take * 0.45; s.vy += ny * take + ty * take * 0.45; }
  const push = 760 * depth * depth * dt; s.vx += nx * push; s.vy += ny * push;
}
function edges(w: World, dt: number): void {
  const e = extra(w); const s = w.ship; let press = 0;
  if (s.mode === 'flight') {
    let out = Infinity; let home: Region | undefined;
    for (const r of w.regions) {
      const dx = s.x - r.x; const dy = s.y - r.y; const d = Math.hypot(dx, dy) || 1;
      if (r.open >= 1) { if (d - r.r < out) { out = d - r.r; home = r; } continue; }
      const depth = clamp((r.r + FOLD_BAND - d) / (FOLD_BAND - 25), 0, 1); if (!depth) continue;
      press = Math.max(press, depth); turnBack(s, dx / d, dy / d, depth, dt);
      if (d < r.r) { s.x = r.x + dx / d * r.r; s.y = r.y + dy / d * r.r; }
    }
    if (home && out > EDGE_FROM) { const d = Math.hypot(home.x - s.x, home.y - s.y) || 1; turnBack(s, (home.x - s.x) / d, (home.y - s.y) / d, clamp((out - EDGE_FROM) / EDGE_BAND, 0, 1), dt); }
  }
  e.press += (press - e.press) * Math.min(1, dt * 6);
}

// ---- Falling and coming back ----------------------------------------------------------------
const danger = (w: World, p: Vec): number => { let d = 600; for (const s of w.shots) if (!s.mine) d = Math.min(d, Math.hypot(s.x - p.x, s.y - p.y) - s.r); for (const q of w.drones) if (q.mode !== 'docked') d = Math.min(d, Math.hypot(q.x - p.x, q.y - p.y)); return d; };
function respawn(w: World): void {
  w.shots = w.shots.filter((s) => s.mine); w.drones = w.drones.filter((d) => d.mode === 'patrol' || d.mode === 'docked');
  // The fight remembers most of what you did to it, but gets its breath back too.
  for (const c of w.castles) if (c.awake && !shut(c)) {
    const e = c.eye; e.hp = Math.min(e.maxHp, e.hp + Math.max(1, Math.round(e.maxHp * 0.15))); e.stun = 0; e.hurt = 0; e.mood = 'asleep'; delete e.aim; c.awake = false;
    for (const r of c.rings) { r.warn = 0; for (const q of r.cells) { q.charge = 0; if (q.hp <= 0 && w.random() < 0.4) { q.hp = 1; q.at = w.time; } } }
  }
  const g = grooveOf(w, w.checkpoint) ?? grooveOf(w, START)!; const c = w.castles.find((q) => q.id === g.castle && !shut(q)); const goal = nextCastle(w);
  const want = c ? c.eye.gaze + Math.PI : goal ? angleOf(goal.x - g.x, goal.y - g.y) : Math.PI; let angle = want; let best = -Infinity;
  for (let i = 0; i < 24; i++) { const a = want + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU / 24; const score = Math.min(260, danger(w, at(g, a, g.r))) - i * 3; if (score > best) { best = score; angle = a; } }
  const max = w.ship.maxLights; w.ship = { ...makeShip(g, angle), lights: max, maxLights: max, hurt: 2 };
  w.phase = 'play'; w.since = 0; w.events.push({ type: 'respawn', x: w.ship.x, y: w.ship.y });
}

// ---- The tick -------------------------------------------------------------------------------
export function updateWorld(w: World, dt: number): void {
  const e = extra(w); const s = w.ship;
  for (const v of fresh(w, e)) {
    if (v.type === 'latch') { const g = grooveOf(w, v.groove); if (g && (!g.castle || shut(w.castles.find((c) => c.id === g.castle)))) w.checkpoint = g.id; }
    // The light an Eye was holding comes back to you; closing a whole country gives back the lot.
    if (v.type === 'shut' && s.lights > 0) { const id = w.castles.find((c) => c.id === v.castle)?.region; s.lights = w.castles.every((c) => c.region !== id || shut(c)) ? s.maxLights : Math.min(s.maxLights, s.lights + 1); }
  }
  drift(w, dt);
  if (w.phase === 'play') {
    if (s.lights <= 0) { w.phase = 'fallen'; w.since = 0; s.net = false; if (!w.events.some((v) => v.type === 'fall')) w.events.push({ type: 'fall', x: s.x, y: s.y }); return; }
    edges(w, dt);
    for (const q of w.scraps) if (!q.got && (q.x - s.x) ** 2 + (q.y - s.y) ** 2 < PICKUP * PICKUP) {
      q.got = true; const count = w.scraps.filter((p) => p.got).length; if (count % SCRAPS_PER_LIGHT === 0) { s.maxLights++; s.lights = s.maxLights; }
      w.events.push({ type: 'scrap', id: q.id, count, x: q.x, y: q.y });
    }
    const here = regionAt(w, s.x, s.y); if (here.id !== w.here && here.open >= 1 && Math.hypot(s.x - here.x, s.y - here.y) < here.r) { w.here = here.id; w.events.push({ type: 'enter', region: here.id }); }
    finish(w, dt);
  } else if (w.phase === 'fallen') { if (w.since >= FALLEN) respawn(w); }
  else if (w.phase === 'unfolding') {
    w.shots = w.shots.filter((q) => q.mine); s.hurt = Math.max(s.hurt, 0.8);
    for (const o of e.opening) {
      const r = w.regions.find((q) => q.id === o.id)!; const t = clamp((w.since - o.from) / 1.7, 0, 1); if (r.open === 0 && t > 0) { w.events.push({ type: 'unfold', region: r.id }); w.grooves.push(...track(w.castles, r.id)); }
      r.open = t * t * (3 - 2 * t);
    }
    if (w.since >= UNFOLDING) { for (const o of e.opening) w.regions.find((q) => q.id === o.id)!.open = 1; e.opening = []; w.phase = 'play'; w.since = 0; }
  }
}
/** A region whose Eyes are all shut lets the next country open; the last one lets everything. */
function finish(w: World, dt: number): void {
  const e = extra(w); const r = w.regions.find((q) => !q.done && q.castles.every((id) => shut(w.castles.find((c) => c.id === id)))); if (!r) return;
  // A good ending is not lost to a stray shot while the castle is still opening.
  w.ship.hurt = Math.max(w.ship.hurt, 0.5); e.flower += dt; if (e.flower < FLOWER) return;
  e.flower = 0; r.done = true;
  if (r.id === 'center') { w.shots = []; w.drones = []; w.phase = 'ending'; w.since = 0; w.events.push({ type: 'ending' }); return; }
  const next = LANDS.filter((l) => w.regions.find((q) => q.id === l.id)!.open === 0 && l.after.every((id) => w.regions.find((q) => q.id === id)!.done));
  if (next.length) { e.opening = next.map((l, i) => ({ id: l.id, from: 0.8 + i * 0.45 })); w.phase = 'unfolding'; w.since = 0; w.shots = w.shots.filter((q) => q.mine); }
}
