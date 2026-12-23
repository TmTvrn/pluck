// OWNER: Pilot. The net, the five powers, and everything the ship throws.
import { angleOf, clamp, turnTo } from '../types.ts';
import type { Drone, Held, Intent, Power, Shot, Ship, Struck, Vec, World } from '../types.ts';
import { damageCell, damageEye, stunEye, traceCastle, traceCastles } from './castles.ts';
import { DRONE_R, damageDrone, traceDrones } from './hostiles.ts';
import { facing, kickBack, piercing } from './ship.ts';

export const NET = { reach: 26, hot: 0.14, capacity: 3, /** Seconds of breath, empty-handed and carrying. */ breath: 1.2, carrying: 2.4, recover: 0.85, rest: 0.22, open: 0.1, least: 0.14, gap: 0.07 } as const;
export const THROW = { speed: 600, hot: 780, life: 1.5, assist: 34 * Math.PI / 180, reach: 640, splinters: 3, splinterLife: 0.95 } as const;
export const BLAST = { r: 84, hot: 118 } as const;
export const WORN: Record<Power, number> = { slug: 30, split: 7, drill: 0.42, bomb: 0, mend: 0 };
export const BLADES = { r: 36, turn: 5.4, size: 11 } as const;
const CLEAR = 190;

interface Pocket { held: boolean; /** X has been pressed and the net has yet to answer. */ want: boolean; rest: number; toss: number; next: number; wear: number; caught: boolean; }
const pockets = new WeakMap<Ship, Pocket>();
const pocketOf = (s: Ship): Pocket => { let p = pockets.get(s); if (!p) { p = { held: false, want: false, rest: 0, toss: 0, next: 0, wear: 0, caught: false }; pockets.set(s, p); } return p; };

export function updatePowers(w: World, dt: number, i: Intent): void {
  const s = w.ship; const p = pocketOf(s); p.rest = Math.max(0, p.rest - dt); p.next = Math.max(0, p.next - dt); p.wear = i.wear ? 0.15 : Math.max(0, p.wear - dt);
  if (i.net && !p.held) p.want = true;
  if (!i.net && p.held) { p.toss = s.held.length; p.next = 0; }
  if (!i.net) p.want = false;
  p.held = i.net;
  if (s.net && (!i.net || s.breath <= 0)) { s.net = false; s.netFor = 0; p.rest = p.caught ? 0 : NET.rest; w.events.push({ type: 'net-close' }); }
  // Out of breath with X still down: what you carry stays in hand, but nothing new is caught until you press again.
  if (p.want && !s.net && s.breath > NET.least && s.lights > 0) { p.want = false; p.caught = false; s.net = true; s.netFor = 0; s.breath -= NET.open; w.events.push({ type: 'net-open' }); }
  if (s.net) { s.netFor += dt; s.breath = Math.max(0, s.breath - dt / (s.held.length ? NET.carrying : NET.breath)); gather(w, s, p); }
  else if (p.rest <= 0) s.breath = Math.min(1, s.breath + dt / NET.recover);
  if (p.toss > 0 && p.next <= 0) { const h = s.held.shift(); p.toss = h ? p.toss - 1 : 0; p.next = NET.gap; if (h) hurl(w, s, h); }
  if (p.wear > 0 && s.held.length) { p.wear = 0; wear(w, s, s.held.pop()!); p.toss = Math.min(p.toss, s.held.length); }
  wearing(w, s, dt);
}

/** Anything with a power in it that touches the net is yours. Red passes straight through. */
function gather(w: World, s: Ship, p: Pocket): void {
  for (let n = w.shots.length - 1; n >= 0 && s.held.length < NET.capacity; n--) {
    const q = w.shots[n]!; if (q.mine || !q.power || Math.hypot(q.x - s.x, q.y - s.y) > NET.reach + q.r) continue;
    const hot = s.netFor <= NET.hot; w.shots.splice(n, 1); s.held.push({ power: q.power, hot }); p.caught = true; s.breath = Math.min(1, s.breath + (hot ? 0.45 : 0.2));
    w.events.push({ type: 'catch', power: q.power, hot, count: s.held.length, x: q.x, y: q.y }); if (s.held.length === NET.capacity) w.events.push({ type: 'net-full' });
  }
}

// ---- Throwing -------------------------------------------------------------------------------
const STRENGTH: Record<Power, [number, number]> = { slug: [1, 2], split: [1, 1], drill: [3, 5], bomb: [1, 1], mend: [1, 1] };
const SIZE: Record<Power, number> = { slug: 7, split: 7, drill: 6, bomb: 9, mend: 8 };
function hurl(w: World, s: Ship, h: Held): void {
  const c = facing(w); const a = c ? angleOf(c.x - s.x, c.y - s.y) : aim(w, s); const v = h.hot ? THROW.hot : THROW.speed; const x = s.x + Math.sin(a) * 14; const y = s.y - Math.cos(a) * 14;
  w.shots.push({ id: w.nextId++, x, y, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, r: SIZE[h.power], power: h.power, mine: true, hot: h.hot, strength: STRENGTH[h.power][h.hot ? 1 : 0], age: 0, life: THROW.life });
  s.recoil = 1; kickBack(s, a, 260); w.events.push({ type: 'throw', power: h.power, hot: h.hot, x, y, angle: a });
}
/** In the open the nose does the aiming, and a target nearly in line finishes the job. */
function aim(w: World, s: Ship): number {
  let best = s.face; let least = Infinity;
  const offer = (x: number, y: number, bias: number): void => {
    const dx = x - s.x; const dy = y - s.y; const d = Math.hypot(dx, dy); if (d > THROW.reach || d < 1) return; const a = angleOf(dx, dy); const off = Math.abs(turnTo(s.face, a)); if (off > THROW.assist) return;
    const cost = off * 260 + d + bias; if (cost < least) { least = cost; best = a; }
  };
  for (const d of w.drones) if (d.mode !== 'docked') offer(d.x, d.y, 0);
  for (const c of w.castles) {
    if (c.shutAt !== undefined || Math.hypot(c.x - s.x, c.y - s.y) > THROW.reach + 260) continue; const clear = traceCastle(c, s.x, s.y, c.x, c.y, 7)?.kind === 'eye'; offer(c.x, c.y, clear ? -300 : 60);
    for (const r of c.rings) for (let n = 0; n < r.cells.length; n++) if (r.cells[n]!.hp > 0) { const a = r.angle + n * Math.PI * 2 / r.cells.length; offer(c.x + Math.sin(a) * r.r, c.y - Math.cos(a) * r.r, 40); }
  }
  return best;
}

/** Moves shots with mine === true and resolves what they hit. */
export function updateThrown(w: World, dt: number): void {
  const made: Shot[] = []; let spent = false;
  for (const q of w.shots) { if (!q.mine) continue; if (!fly(w, q, dt, made)) { q.life = -1; spent = true; } }
  if (spent) w.shots = w.shots.filter((q) => !q.mine || q.life >= 0);
  for (const q of made) w.shots.push(q);
}
/** Returns false once it is spent. */
function fly(w: World, q: Shot, dt: number, made: Shot[]): boolean {
  q.age += dt; if (q.age >= q.life) return false;
  // Splinters are thrown up off the wall and fall back on to the cells beside it.
  if (q.splinter && q.from) { const c = w.castles.find((k) => k.id === q.from); if (c) { const dx = c.x - q.x; const dy = c.y - q.y; const d = Math.hypot(dx, dy) || 1; q.vx += dx / d * 1000 * dt; q.vy += dy / d * 1000 * dt; } }
  let left = 1;
  for (let n = 0; n < 8 && left > 1e-6; n++) {
    const x1 = q.x + q.vx * dt * left; const y1 = q.y + q.vy * dt * left; const wall = q.power === 'mend' ? eyeOnly(w, q, x1, y1) : traceCastles(w, q.x, q.y, x1, y1, q.r); const drone = traceDrones(w, q.x, q.y, x1, y1, q.r);
    if (drone && (!wall || drone.t <= wall.t)) { if (!strikeDrone(w, q, drone.drone, drone, made)) return false; q.x += (x1 - q.x) * drone.t; q.y += (y1 - q.y) * drone.t; left *= 1 - drone.t; continue; }
    if (!wall) { q.x = x1; q.y = y1; return true; }
    q.x += (x1 - q.x) * wall.t; q.y += (y1 - q.y) * wall.t; left *= 1 - wall.t; if (!strike(w, q, wall, made)) return false;
  }
  return true;
}
/** Mending leaves slip between the cells: they are not there to break anything. */
function eyeOnly(w: World, q: Shot, x1: number, y1: number): Struck | undefined { for (const c of w.castles) { const hit = traceCastle(c, q.x, q.y, x1, y1, q.r, true); if (hit) return hit; } return undefined; }
function strike(w: World, q: Shot, hit: Struck, made: Shot[]): boolean {
  const c = hit.castle; const power = q.power;
  if (power === 'bomb') { blast(w, hit, q.hot, hit); return false; }
  if (hit.kind === 'eye') {
    if (power === 'mend') { stunEye(w, c, q.hot ? 2.6 : 1.7); return false; }
    damageEye(w, c, q.hot ? 2 : 1, hit.x, hit.y); if (power === 'split' && !q.splinter) shatter(w, q, hit, undefined, made); return false;
  }
  // A splinter chips. Everything else goes through one cell for each point of strength it has.
  if (q.splinter) { damageCell(w, c, hit.ring, hit.cell, q.strength); w.events.push({ type: 'ricochet', x: hit.x, y: hit.y }); return false; }
  if (power === 'split') { damageCell(w, c, hit.ring, hit.cell, 1); shatter(w, q, hit, c.id, made); return false; }
  damageCell(w, c, hit.ring, hit.cell, 2); q.strength--; return q.strength > 0;
}
/** One generation only: splinters never split. Reflected off the face they struck, as in Star Castle. */
function shatter(w: World, q: Shot, hit: Vec & { nx: number; ny: number }, from: string | undefined, made: Shot[]): void {
  const v = Math.hypot(q.vx, q.vy) || 1; const dx = q.vx / v; const dy = q.vy / v; const dot = dx * hit.nx + dy * hit.ny; const normal = angleOf(hit.nx, hit.ny); const mirror = dot < 0 ? angleOf(dx - 2 * dot * hit.nx, dy - 2 * dot * hit.ny) : normal; const lean = clamp(turnTo(normal, mirror), -0.35, 0.35);
  for (let n = 0; n < THROW.splinters; n++) {
    const k = n - (THROW.splinters - 1) / 2; const a = normal + lean + k * (from ? 0.82 : 0.62); const speed = from ? (k ? 265 : 190) : 440;
    made.push({ id: w.nextId++, x: hit.x + hit.nx * 7, y: hit.y + hit.ny * 7, vx: Math.sin(a) * speed, vy: -Math.cos(a) * speed, r: 5, power: 'split', mine: true, hot: q.hot, strength: q.hot ? 2 : 1, age: 0, life: from ? THROW.splinterLife : 0.32, splinter: true, ...(from ? { from } : {}) });
  }
}
function blast(w: World, p: Vec, hot: boolean, struck?: Struck): void {
  const R = hot ? BLAST.hot : BLAST.r; w.events.push({ type: 'blast', x: p.x, y: p.y, r: R });
  if (struck?.kind === 'cell') damageCell(w, struck.castle, struck.ring, struck.cell, 2);
  for (const c of w.castles) {
    if (c.shutAt !== undefined) continue; const outer = c.rings[c.rings.length - 1]; const d = Math.hypot(p.x - c.x, p.y - c.y); if (d > R + (outer ? outer.r + outer.thick : c.eye.r)) continue;
    c.rings.forEach((r, n) => r.cells.forEach((q, m) => { if (q.hp <= 0) return; const a = r.angle + m * Math.PI * 2 / r.cells.length; const x = c.x + Math.sin(a) * r.r; const y = c.y - Math.cos(a) * r.r; if (Math.hypot(x - p.x, y - p.y) <= R) damageCell(w, c, n, m, 2); }));
    // An Eye behind standing paper is shielded; one the blast can see is not.
    if (d - c.eye.r <= R * 0.6 || (struck?.kind === 'eye' && struck.castle === c)) damageEye(w, c, hot ? 2 : 1, c.x + (p.x - c.x) / (d || 1) * c.eye.r, c.y + (p.y - c.y) / (d || 1) * c.eye.r);
  }
  shove(w, p, R + 24, 2, 420);
}
function shove(w: World, p: Vec, R: number, amount: number, force: number): void {
  for (const d of [...w.drones]) { const dx = d.x - p.x; const dy = d.y - p.y; const far = Math.hypot(dx, dy) || 1; if (d.mode === 'docked' || far > R) continue; const k = force * (1 - 0.5 * far / R); damageDrone(w, d, amount, dx / far * k, dy / far * k); }
}
function strikeDrone(w: World, q: Shot, d: Drone, hit: Vec, made: Shot[]): boolean {
  if (q.power === 'bomb') { blast(w, hit, q.hot); return false; }
  const v = Math.hypot(q.vx, q.vy) || 1; const nx = q.x - d.x; const ny = q.y - d.y; const l = Math.hypot(nx, ny) || 1; damageDrone(w, d, q.splinter || q.power === 'mend' ? 1 : q.hot ? 3 : 2, q.vx / v * 90, q.vy / v * 90);
  if (q.power === 'split' && !q.splinter) shatter(w, q, { x: hit.x, y: hit.y, nx: nx / l, ny: ny / l }, undefined, made);
  // Only what is left standing stops a drill; it goes on through the rest.
  return (q.power === 'drill' || q.power === 'slug') && --q.strength > 0 && d.hp <= 0;
}

// ---- Wearing --------------------------------------------------------------------------------
function wear(w: World, s: Ship, h: Held): void {
  if (s.worn) w.events.push({ type: 'worn-out', power: s.worn.power }); s.worn = undefined;
  const left = WORN[h.power] * (h.hot ? 1.5 : 1); if (left > 0) s.worn = { power: h.power, left };
  w.events.push({ type: 'wear', power: h.power, x: s.x, y: s.y });
  if (h.power === 'mend') { if (s.lights < s.maxLights) s.lights++; s.breath = 1; s.boostWait = 0; }
  else if (h.power === 'bomb') { const R = h.hot ? CLEAR * 1.4 : CLEAR; w.shots = w.shots.filter((q) => q.mine || Math.hypot(q.x - s.x, q.y - s.y) > R); shove(w, s, R, 1, 380); w.events.push({ type: 'clear-shots', x: s.x, y: s.y, r: R }); }
  else if (h.power === 'drill' && s.mode === 'flight') { s.vx = Math.sin(s.face) * 900; s.vy = -Math.cos(s.face) * 900; }
}
/** Where the two worn blades are, for whoever draws them. */
export const bladesOf = (w: World): Vec[] => w.ship.worn?.power === 'split' ? [0, Math.PI].map((k) => ({ x: w.ship.x + Math.sin(w.time * BLADES.turn + k) * BLADES.r, y: w.ship.y - Math.cos(w.time * BLADES.turn + k) * BLADES.r })) : [];
const cut = new WeakMap<Drone, number>();
function slice(w: World, p: Vec, reach: number, amount: number, push: number): void {
  for (const d of [...w.drones]) { if (d.mode === 'docked' || Math.hypot(d.x - p.x, d.y - p.y) > reach + DRONE_R[d.kind] || w.time - (cut.get(d) ?? -9) < 0.3) continue; cut.set(d, w.time); const a = angleOf(d.x - w.ship.x, d.y - w.ship.y); damageDrone(w, d, amount, Math.sin(a) * push, -Math.cos(a) * push); }
}
function wearing(w: World, s: Ship, dt: number): void {
  const q = s.worn; if (!q) return; q.left -= dt;
  if (q.left <= 0) { s.worn = undefined; w.events.push({ type: 'worn-out', power: q.power }); return; }
  if (piercing(s)) slice(w, s, 24, 3, 200);
  else if (q.power === 'split') for (const b of bladesOf(w)) {
    slice(w, b, BLADES.size, 1, 160);
    // Blades cut red out of the air. Powers they leave alone: those are for catching.
    for (let n = w.shots.length - 1; n >= 0; n--) { const k = w.shots[n]!; if (!k.mine && !k.power && Math.hypot(k.x - b.x, k.y - b.y) < BLADES.size + k.r) { w.shots.splice(n, 1); w.events.push({ type: 'ricochet', x: k.x, y: k.y }); } }
  }
}
