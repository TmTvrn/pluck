// OWNER: Warden. Shots that are not yours (mine === false), drones, and what they do to the ship.
import { TAU, angleOf, clamp, mod, turnTo } from '../types.ts';
import type { Castle, Drone, Shot, World } from '../types.ts';
import { cellAngle, damageCell, mindOf, moodOf, traceCastle } from './castles.ts';
import { hurtShip, piercing } from './ship.ts';
import { KITES } from './places.ts';
export const SHIP_R = 9;
/** How big each drone is to touch. */
export const DRONE_R = { spark: 9, kite: 13, blob: 14 } as const;
// Sparks: the old acceleration, turn and flank. A little faster, because the ship is.
const SPARK = { warn: 0.45, accel: 210, speed: 165, turn: 2.1, turnAccel: 5.2, flankFrom: 110, flankCone: 0.87, flank: 0.73, life: 9, clear: 110 };
const KITE = { sight: 330, warn: 0.5, swoop: 0.95, speed: 340, cruise: 62, orbit: 74, rest: 1.6, again: 50 };
const BLOB = { warn: 0.75, speed: 250, slowest: 80, drag: 0.24, accel: 210, turn: 2, life: 4.6, hp: 2, camp: 78, anchor: 1.9, cooldown: 4 };

interface Wit { ring: number; cell: number; wait: number; spin: number; heading: number; post: number; x: number; y: number; }
const wits = new WeakMap<Drone, Wit>();
interface Watch { sparkIn: number[]; kiteIn: number[]; ax: number; ay: number; camped: number; cool: number; }
const watches = new WeakMap<World, Watch>();
const watchOf = (w: World): Watch => { let q = watches.get(w); if (!q) { q = { sparkIn: w.castles.map(() => 4), kiteIn: KITES.map(() => 0), ax: w.ship.x, ay: w.ship.y, camped: 0, cool: 0 }; watches.set(w, q); } return q; };
const witOf = (d: Drone): Wit => { let q = wits.get(d); if (!q) { q = { ring: 0, cell: 0, wait: 1, spin: 0, heading: d.face, post: -1, x: d.x, y: d.y }; wits.set(d, q); } return q; };
function addDrone(w: World, kind: Drone['kind'], x: number, y: number, face: number, mode: Drone['mode'], wit: Partial<Wit>, home?: string): Drone {
  const d: Drone = { id: w.nextId++, kind, x, y, vx: 0, vy: 0, face, hp: kind === 'blob' ? BLOB.hp : 1, age: 0, mode, flash: 0, ...(home ? { home } : {}) };
  wits.set(d, { ring: 0, cell: 0, wait: 1, spin: 0, heading: face, post: -1, x, y, ...wit }); w.drones.push(d); return d;
}

/** Circle swept along a line against a still circle: 0..1, or undefined. */
export function sweepCircle(x0: number, y0: number, x1: number, y1: number, cx: number, cy: number, r: number): number | undefined {
  const px = x0 - cx; const py = y0 - cy; const c = px * px + py * py - r * r; if (c <= 0) return 0;
  const dx = x1 - x0; const dy = y1 - y0; const a = dx * dx + dy * dy; const b = px * dx + py * dy; const h = b * b - a * c; if (b >= 0 || h < 0) return undefined;
  const t = (-b - Math.sqrt(h)) / a; return t <= 1 ? t : undefined;
}
/** First drone a thrown shot meets. */
export function traceDrones(w: World, x0: number, y0: number, x1: number, y1: number, radius: number): { drone: Drone; t: number; x: number; y: number } | undefined {
  let best: Drone | undefined; let t = 2; for (const d of w.drones) { if (d.hp <= 0) continue; const q = sweepCircle(x0, y0, x1, y1, d.x, d.y, radius + DRONE_R[d.kind]); if (q !== undefined && q < t) { t = q; best = d; } }
  return best && { drone: best, t, x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t };
}
/** vx, vy is the way the blow travels; it shoves whatever survives it. */
export function damageDrone(w: World, d: Drone, amount: number, vx = 0, vy = 0): void {
  if (d.hp <= 0) return;
  d.hp = Math.max(0, d.hp - amount); d.flash = 1; const v = Math.hypot(vx, vy) || 1; d.vx += vx / v * 220; d.vy += vy / v * 220;
  if (d.hp > 0) { d.age += 0.9; w.events.push({ type: 'drone-hit', kind: d.kind, x: d.x, y: d.y }); } else w.events.push({ type: 'drone-die', kind: d.kind, x: d.x, y: d.y });
}

export function updateHostiles(w: World, dt: number): void {
  const playing = w.phase === 'play'; for (const s of w.shots) if (!s.mine) moveShot(w, s, dt, playing);
  const watch = watchOf(w); if (playing) { spawnSparks(w, watch, dt); spawnKites(w, watch, dt); anticamp(w, watch, dt); }
  for (const d of w.drones) if (d.hp > 0) moveDrone(w, d, dt, playing);
  if (w.shots.some((s) => s.age >= s.life)) w.shots = w.shots.filter((s) => s.age < s.life);
  if (w.drones.some((d) => d.hp <= 0)) w.drones = w.drones.filter((d) => d.hp > 0);
}
function moveShot(w: World, s: Shot, dt: number, playing: boolean): void {
  if (s.age >= s.life) return;
  const x0 = s.x; const y0 = s.y; s.x += s.vx * dt; s.y += s.vy * dt; s.age += dt;
  // Its own castle's walls let it out. Anyone else's stop it, and red cracks them.
  for (const c of w.castles) {
    if (c.id === s.from || c.shutAt !== undefined || Math.abs(s.x - c.x) > 270 || Math.abs(s.y - c.y) > 270) continue;
    const hit = traceCastle(c, x0, y0, s.x, s.y, s.r); if (!hit) continue;
    s.age = s.life; w.events.push({ type: 'ricochet', x: hit.x, y: hit.y }); if (!s.power && hit.kind === 'cell') damageCell(w, c, hit.ring, hit.cell, 1); return;
  }
  const ship = w.ship; if (!playing || ship.hurt > 0 || ship.lights <= 0 || piercing(ship)) return;
  if (sweepCircle(x0, y0, s.x, s.y, ship.x, ship.y, s.r + SHIP_R) !== undefined) { s.age = s.life; hurtShip(w, s.power ?? 'red'); }
}

// ---- Drones ---------------------------------------------------------------------------------
/** Would it be on top of you within a moment if it let go now? Then it waits. */
function safe(w: World, d: Drone, clear: number): boolean {
  const s = w.ship; const x = d.x - s.x; const y = d.y - s.y; if (Math.hypot(x, y) < clear) return false;
  const vx = d.vx - s.vx; const vy = d.vy - s.vy; const t = clamp(-(x * vx + y * vy) / (vx * vx + vy * vy || 1), 0, 0.6); return Math.hypot(x + vx * t, y + vy * t) > 40;
}
function spawnSparks(w: World, watch: Watch, dt: number): void {
  w.castles.forEach((c, i) => {
    const plan = c.awake && c.shutAt === undefined ? moodOf(c).sparks : undefined; if (!plan) return;
    if ((watch.sparkIn[i] = (watch.sparkIn[i] ?? 4) - dt) > 0) return;
    let n = 0; for (const d of w.drones) if (d.kind === 'spark' && d.home === c.id) n++; if (n >= plan[0]) { watch.sparkIn[i] = 1.5; return; }
    // On the outer wall, on a living cell, away from you.
    const ri = c.rings.length - 1; const r = c.rings[ri]!; const away = angleOf(c.x - w.ship.x, c.y - w.ship.y); let best = -1; let low = 9;
    r.cells.forEach((q, ci) => { if (q.hp <= 0) return; const off = Math.abs(turnTo(away, cellAngle(r, ci))) + c.random() * 1.6; if (off < low) { low = off; best = ci; } });
    watch.sparkIn[i] = plan[1]; if (best < 0) return;
    const a = cellAngle(r, best); const d = addDrone(w, 'spark', c.x + Math.sin(a) * (r.r + 20), c.y - Math.cos(a) * (r.r + 20), a, 'docked', { ring: ri, cell: best, wait: 1.6 }, c.id); w.events.push({ type: 'drone-out', kind: 'spark', x: d.x, y: d.y });
  });
}
function spawnKites(w: World, watch: Watch, dt: number): void {
  for (let i = 0; i < KITES.length; i++) {
    const k = KITES[i]!; if (w.drones.some((d) => wits.get(d)?.post === i)) { watch.kiteIn[i] = KITE.again; continue; } // counts down from when it was cut
    if ((watch.kiteIn[i] = (watch.kiteIn[i] ?? 0) - dt) > 0 || (w.regions.find((r) => r.id === k.region)?.open ?? 0) < 1) continue;
    if (Math.hypot(k.x - w.ship.x, k.y - w.ship.y) < 1000) continue; // never out of thin air
    addDrone(w, 'kite', k.x + KITE.orbit, k.y, Math.PI, 'patrol', { post: i, wait: 0, x: k.x, y: k.y });
  }
}
/** Sit still under a waking eye and it sends something you cannot sit still for. */
function anticamp(w: World, watch: Watch, dt: number): void {
  const s = w.ship; const f = 1 - Math.exp(-dt / BLOB.anchor); const dx = s.x - watch.ax; const dy = s.y - watch.ay; const far = Math.hypot(dx, dy); const k = far > BLOB.camp * 2 ? 1 - BLOB.camp * 2 / far : f; watch.ax += dx * k; watch.ay += dy * k;
  watch.cool = Math.max(0, watch.cool - dt); let c: Castle | undefined; let near = 620; for (const q of w.castles) if (q.awake && q.shutAt === undefined) { const d = Math.hypot(q.x - s.x, q.y - s.y); if (d < near) { near = d; c = q; } }
  if (!c || c.eye.stun > 0 || watch.cool > 0 || far > BLOB.camp) { watch.camped = Math.max(0, watch.camped - dt * 1.5); return; }
  if ((watch.camped += dt) < mindOf(c).spec.patience) return;
  if (w.drones.some((d) => d.kind === 'blob')) return;
  watch.camped = 0; watch.cool = BLOB.cooldown; const a = angleOf(s.x - c.x, s.y - c.y); const r = c.eye.r + 14;
  const d = addDrone(w, 'blob', c.x + Math.sin(a) * r, c.y - Math.cos(a) * r, a, 'warning', { wait: BLOB.warn }, c.id); w.events.push({ type: 'drone-out', kind: 'blob', x: d.x, y: d.y });
}
function moveDrone(w: World, d: Drone, dt: number, playing: boolean): void {
  const q = witOf(d); const s = w.ship; d.age += dt; d.flash = Math.max(0, d.flash - dt * 5);
  if (d.kind === 'spark') spark(w, d, q, dt, playing); else if (d.kind === 'kite') kite(w, d, q, dt, playing); else blob(w, d, q, dt, playing);
  if (d.hp <= 0 || !playing || s.hurt > 0 || s.lights <= 0 || d.mode === 'docked' || piercing(s)) return;
  if (Math.hypot(d.x - s.x, d.y - s.y) < DRONE_R[d.kind] + SHIP_R) { hurtShip(w, d.kind); d.hp = 0; w.events.push({ type: 'drone-die', kind: d.kind, x: d.x, y: d.y }); }
}
const crumple = (w: World, d: Drone): void => { d.hp = 0; w.events.push({ type: 'drone-die', kind: d.kind, x: d.x, y: d.y }); };
function spark(w: World, d: Drone, q: Wit, dt: number, playing: boolean): void {
  const s = w.ship; const c = w.castles.find((o) => o.id === d.home);
  if (d.mode === 'docked' || d.mode === 'warning') {
    const r = c?.rings[q.ring]; if (!c || !r || c.shutAt !== undefined) { crumple(w, d); return; }
    const a = cellAngle(r, q.cell); const R = r.r + 20; d.x = c.x + Math.sin(a) * R; d.y = c.y - Math.cos(a) * R; d.face = q.heading = mod(a, TAU); d.vx = Math.cos(a) * r.speed * R; d.vy = Math.sin(a) * r.speed * R;
    if (!playing) return;
    if (r.cells[q.cell]!.hp <= 0) { crumple(w, d); return; } // break the cell under it and it goes too
    q.wait -= dt; if (d.mode === 'docked') { if (q.wait <= SPARK.warn) d.mode = 'warning'; return; }
    d.flash = clamp(1 - q.wait / SPARK.warn, 0, 1);
    if (q.wait <= 0) { if (!safe(w, d, SPARK.clear)) { d.mode = 'docked'; q.wait = 0.95; d.flash = 0; } else { d.mode = 'hunting'; d.age = 0; d.vx += Math.sin(a) * 90; d.vy -= Math.cos(a) * 90; } }
    return;
  }
  const dx = s.x - d.x; const dy = s.y - d.y; const dist = Math.hypot(dx, dy); let want = angleOf(dx, dy);
  // It arcs around your nose instead of flying down it.
  if (dist > SPARK.flankFrom) { const cone = Math.max(0, 1 - Math.abs(turnTo(s.face, angleOf(-dx, -dy))) / SPARK.flankCone); want += (d.id % 2 ? 1 : -1) * SPARK.flank * cone * Math.min(1, (dist - SPARK.flankFrom) / 60); }
  const err = turnTo(d.face, want); const spin = Math.sign(err) * Math.min(SPARK.turn, Math.sqrt(2 * SPARK.turnAccel * Math.abs(err))); q.spin += clamp(spin - q.spin, -SPARK.turnAccel * dt, SPARK.turnAccel * dt); d.face = mod(d.face + q.spin * dt, TAU);
  d.vx += Math.sin(d.face) * SPARK.accel * dt; d.vy -= Math.cos(d.face) * SPARK.accel * dt; const v = Math.hypot(d.vx, d.vy); if (v > SPARK.speed) { const k = 1 - (1 - SPARK.speed / v) * Math.min(1, dt * 6); d.vx *= k; d.vy *= k; }
  d.x += d.vx * dt; d.y += d.vy * dt; if (d.age > SPARK.life || dist > 1100) crumple(w, d);
}
function kite(w: World, d: Drone, q: Wit, dt: number, playing: boolean): void {
  const s = w.ship; const post = Math.hypot(d.x - q.x, d.y - q.y); const dx = s.x - d.x; const dy = s.y - d.y; const dist = Math.hypot(dx, dy); q.wait = Math.max(0, q.wait - dt);
  let vx: number; let vy: number;
  if (d.mode === 'warning') { // it stops, turns its face to you, and trembles; the line is fixed for the last third
    if (q.wait > KITE.warn / 3) d.face = mod(d.face + clamp(turnTo(d.face, angleOf(dx + s.vx * 0.35, dy + s.vy * 0.35)), -7 * dt, 7 * dt), TAU);
    d.flash = 1 - q.wait / KITE.warn; vx = vy = 0; if (q.wait <= 0) { d.mode = 'hunting'; q.wait = KITE.swoop; d.vx = Math.sin(d.face) * KITE.speed; d.vy = -Math.cos(d.face) * KITE.speed; }
  } else if (d.mode === 'hunting') { const k = 0.35 + 0.65 * q.wait / KITE.swoop; vx = Math.sin(d.face) * KITE.speed * k; vy = -Math.cos(d.face) * KITE.speed * k; if (q.wait <= 0) { d.mode = 'patrol'; q.wait = KITE.rest; } }
  else {
    const a = angleOf(d.x - q.x, d.y - q.y) + 0.6; const tx = q.x + Math.sin(a) * KITE.orbit - d.x; const ty = q.y - Math.cos(a) * KITE.orbit - d.y; const l = Math.hypot(tx, ty) || 1; const v = post > 160 ? KITE.cruise * 2 : KITE.cruise; vx = tx / l * v; vy = ty / l * v;
    if (d.vx || d.vy) d.face = mod(d.face + clamp(turnTo(d.face, angleOf(d.vx, d.vy)), -3 * dt, 3 * dt), TAU);
    const riding = s.mode === 'groove' && w.castles.some((c) => s.groove!.startsWith(c.id + ':')); // a castle's grooves belong to its Eye
    if (playing && !riding && q.wait <= 0 && dist < KITE.sight && post < 260 && s.hurt <= 0) { d.mode = 'warning'; q.wait = KITE.warn; }
  }
  const e = 1 - Math.exp(-dt * (d.mode === 'hunting' ? 14 : 5)); d.vx += (vx - d.vx) * e; d.vy += (vy - d.vy) * e; d.x += d.vx * dt; d.y += d.vy * dt;
}
function blob(w: World, d: Drone, q: Wit, dt: number, playing: boolean): void {
  const s = w.ship; const c = w.castles.find((o) => o.id === d.home); const want = angleOf(s.x - d.x, s.y - d.y);
  if (d.mode === 'warning') {
    if (!c || c.shutAt !== undefined || !playing) { crumple(w, d); return; }
    q.wait -= dt; d.flash = clamp(1 - q.wait / BLOB.warn, 0, 1); if (q.wait > 0.4) d.face = mod(d.face + clamp(turnTo(d.face, angleOf(s.x - c.x, s.y - c.y)), -2.4 * dt, 2.4 * dt), TAU);
    const r = c.eye.r + 14; d.x = c.x + Math.sin(d.face) * r; d.y = c.y - Math.cos(d.face) * r;
    if (q.wait <= 0) { d.mode = 'hunting'; d.age = 0; d.vx = Math.sin(d.face) * BLOB.speed; d.vy = -Math.cos(d.face) * BLOB.speed; }
    return;
  }
  // It slides through walls, tires as it goes, and can be shoved.
  d.face = mod(d.face + clamp(turnTo(d.face, want), -BLOB.turn * dt, BLOB.turn * dt), TAU); const v = Math.max(BLOB.slowest, BLOB.speed * Math.exp(-BLOB.drag * d.age)); const ax = Math.sin(d.face) * v - d.vx; const ay = -Math.cos(d.face) * v - d.vy; const l = Math.hypot(ax, ay) || 1; const k = Math.min(l, BLOB.accel * dt) / l;
  d.vx += ax * k; d.vy += ay * k; d.x += d.vx * dt; d.y += d.vy * dt; if (d.age > BLOB.life) crumple(w, d);
}
