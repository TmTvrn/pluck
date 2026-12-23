// OWNER: Warden. Walls, cells, the Eye.
import { TAU, angleOf, clamp, mod, rng, turnTo } from '../types.ts';
import type { Castle, Power, Ring, Shot, Struck, World } from '../types.ts';
import { WARDENS } from './wardens.ts';
import type { Mood, WardenSpec } from './wardens.ts';

// Red keeps the old cannon's numbers: fast, small, 13 degrees of spread, two shots 0.16 s apart, leading by 65 %.
export const CHARGE = 0.55; export const RED_SPEED = 460; export const RED_R = 7; export const POWER_R = 11;
const SPREAD = 13 * Math.PI / 180; const BURST_GAP = 0.16; const LEAD = 0.65; const COUNTER_STUN = 1.7; const REVERSE_WARN = 0.9; const HOSTILE_CAP = 48; const SLUMBER = 0.35;

export function makeCastle(spec: WardenSpec): Castle {
  return { id: spec.id, region: spec.region, name: spec.name, x: spec.x, y: spec.y, grooves: spec.grooves, awake: false, random: rng(spec.seed),
    eye: { r: spec.eye, hp: spec.hp, maxHp: spec.hp, phase: 0, gaze: Math.PI, lid: 0.9, stun: 0, hurt: 0, mood: 'asleep' },
    rings: spec.rings.map((q) => ({ r: q.r, thick: 24, angle: 0, speed: q.speed * SLUMBER, warn: 0, cells: Array.from({ length: q.n }, (_, i) => { const power = q.powers[i % q.powers.length]; return { hp: 2, maxHp: 2, ...(power ? { power } : {}), charge: 0, reload: 0, at: -9 }; }) })) };
}
export const makeCastles = (): Castle[] => WARDENS.map(makeCastle);

// ---- Geometry -------------------------------------------------------------------------------
// A circle swept along a line against an annular sector is a point swept against that sector grown
// by the radius: two arcs, two offset end faces and four round corners. All exact, no iteration.
let bestT = 0; let bestNx = 0; let bestNy = 0; let bestCell = -1; let bestRing = -1;
const offer = (t: number, nx: number, ny: number, ring: number, cell: number): void => { if (t < bestT) { bestT = t; bestNx = nx; bestNy = ny; bestRing = ring; bestCell = cell; } };
/** Which cell of a ring lies at a world angle. */
export const cellAt = (ring: Ring, angle: number): number => Math.floor(mod(angle - ring.angle + Math.PI / ring.cells.length, TAU) / TAU * ring.cells.length) % ring.cells.length;
export const cellAngle = (ring: Ring, cell: number): number => ring.angle + cell * TAU / ring.cells.length;
/** p is relative to the castle; d is the whole move. */
function sweepCell(px: number, py: number, dx: number, dy: number, rad: number, ring: Ring, ri: number, ci: number): void {
  const half = Math.PI / ring.cells.length; const mid = cellAngle(ring, ci); const inner = ring.r - ring.thick / 2; const outer = ring.r + ring.thick / 2;
  const mx = Math.sin(mid); const my = -Math.cos(mid); const ch = Math.cos(half); const reach = Math.hypot(ring.thick / 2, outer * Math.sin(half)) + rad + 1;
  // Cheap reject: distance from the cell's middle to the path.
  const cx = mx * ring.r; const cy = my * ring.r; const dd = dx * dx + dy * dy; const k = dd > 0 ? Math.min(1, Math.max(0, ((cx - px) * dx + (cy - py) * dy) / dd)) : 0;
  const qx = px + dx * k - cx; const qy = py + dy * k - cy; if (qx * qx + qy * qy > reach * reach) return;
  const within = (x: number, y: number): boolean => x * mx + y * my >= Math.hypot(x, y) * ch - 1e-9;
  const r0 = Math.hypot(px, py);
  const ends = [mid - half, mid + half];
  // Already touching at the start: a ring turned on to it, or it was made here.
  {
    let sep = Infinity; let nx = 0; let ny = 0; const inside = within(px, py);
    if (inside && r0 > 0) { const o = r0 - outer; const i = inner - r0; if (o >= i) { sep = o; nx = px / r0; ny = py / r0; } else { sep = i; nx = -px / r0; ny = -py / r0; } }
    const deep = inside && sep < 0;
    for (let e = 0; e < 2; e++) {
      const ux = Math.sin(ends[e]!); const uy = -Math.cos(ends[e]!); const s = e ? 1 : -1; const tx = -uy * s; const ty = ux * s; // outward tangent
      const along = px * ux + py * uy;
      if (deep) { const side = px * tx + py * ty; if (side > sep) { sep = side; nx = tx; ny = ty; } }
      else { const a = Math.min(outer, Math.max(inner, along)); const ex = px - ux * a; const ey = py - uy * a; const d = Math.hypot(ex, ey); if (d < sep || !inside && sep === Infinity) { sep = d; nx = d > 1e-9 ? ex / d : tx; ny = d > 1e-9 ? ey / d : ty; } }
    }
    if (deep) { offer(0, nx, ny, ri, ci); return; }
    if (sep < rad - 1e-7) { if (dx * nx + dy * ny < 0) offer(0, nx, ny, ri, ci); return; } // leaving after a bounce is not a hit
  }
  if (dd === 0) return;
  const pd = px * dx + py * dy; const pp = r0 * r0;
  const outerGrown = outer + rad; let disc = pd * pd - dd * (pp - outerGrown * outerGrown);
  if (disc >= 0 && r0 >= outerGrown - 1e-6) { const t = Math.max(0, (-pd - Math.sqrt(disc)) / dd); if (pd < 0 && t <= 1) { const x = px + dx * t; const y = py + dy * t; if (within(x, y)) offer(t, x / outerGrown, y / outerGrown, ri, ci); } }
  const innerGrown = inner - rad;
  if (innerGrown > 0) { disc = pd * pd - dd * (pp - innerGrown * innerGrown); if (disc >= 0) { const t = (-pd + Math.sqrt(disc)) / dd; if (t >= -1e-9 && t <= 1) { const x = px + dx * t; const y = py + dy * t; if (within(x, y)) offer(Math.max(0, t), -x / innerGrown, -y / innerGrown, ri, ci); } } }
  for (let e = 0; e < 2; e++) {
    const ux = Math.sin(ends[e]!); const uy = -Math.cos(ends[e]!); const s = e ? 1 : -1; const tx = -uy * s; const ty = ux * s;
    const speed = dx * tx + dy * ty; const from = px * tx + py * ty;
    if (speed < 0 && from >= rad - 1e-7) { const t = Math.max(0, (rad - from) / speed); if (t <= 1) { const a = (px + dx * t) * ux + (py + dy * t) * uy; if (a >= inner && a <= outer) offer(t, tx, ty, ri, ci); } }
    for (let q = 0; q < 2; q++) { const a = q ? outer : inner; const ox = px - ux * a; const oy = py - uy * a; const od = ox * dx + oy * dy; if (od >= 0) continue; const h = od * od - dd * (ox * ox + oy * oy - rad * rad); if (h < 0 || rad <= 0) continue; const t = (-od - Math.sqrt(h)) / dd; if (t >= 0 && t <= 1) offer(t, (ox + dx * t) / rad, (oy + dy * t) / rad, ri, ci); }
  }
}
/** First cell or eye of one castle on the way. skipWalls leaves only the eye. */
export function traceCastle(c: Castle, x0: number, y0: number, x1: number, y1: number, radius: number, skipWalls = false): Struck | undefined {
  if (c.shutAt !== undefined) return undefined; // it lies open and flat
  const px = x0 - c.x; const py = y0 - c.y; const dx = x1 - x0; const dy = y1 - y0; const dd = dx * dx + dy * dy;
  const k = dd > 0 ? Math.min(1, Math.max(0, -(px * dx + py * dy) / dd)) : 0; const near = Math.hypot(px + dx * k, py + dy * k); const far = Math.max(Math.hypot(px, py), Math.hypot(px + dx, py + dy));
  bestT = Infinity; bestRing = -1; bestCell = -1;
  if (!skipWalls) for (let ri = c.rings.length - 1; ri >= 0; ri--) {
    const ring = c.rings[ri]!; if (near > ring.r + ring.thick / 2 + radius || far < ring.r - ring.thick / 2 - radius) continue;
    for (let i = 0; i < ring.cells.length; i++) if (ring.cells[i]!.hp > 0) sweepCell(px, py, dx, dy, radius, ring, ri, i);
  }
  const grown = c.eye.r + radius;
  if (near <= grown) {
    const r0 = Math.hypot(px, py);
    if (r0 <= grown) { if (r0 < c.eye.r || px * dx + py * dy < 0) offer(0, r0 > 0 ? px / r0 : 0, r0 > 0 ? py / r0 : -1, -1, -1); }
    else { const pd = px * dx + py * dy; const h = pd * pd - dd * (r0 * r0 - grown * grown); if (pd < 0 && h >= 0) { const t = (-pd - Math.sqrt(h)) / dd; if (t <= 1) offer(t, (px + dx * t) / grown, (py + dy * t) / grown, -1, -1); } }
  }
  if (bestT > 1) return undefined;
  // x, y is where the surfaces meet, not the centre of the circle.
  const x = x0 + dx * bestT - bestNx * radius; const y = y0 + dy * bestT - bestNy * radius;
  return bestRing < 0 ? { kind: 'eye', castle: c, x, y, nx: bestNx, ny: bestNy, t: bestT } : { kind: 'cell', castle: c, ring: bestRing, cell: bestCell, x, y, nx: bestNx, ny: bestNy, t: bestT };
}
/** First cell or eye that a moving circle meets, or undefined. t is 0..1 along the move. */
export function traceCastles(w: World, x0: number, y0: number, x1: number, y1: number, radius: number): Struck | undefined {
  let first: Struck | undefined; const len = Math.hypot(x1 - x0, y1 - y0);
  for (const c of w.castles) {
    const outer = c.rings[c.rings.length - 1]; const reach = (outer ? outer.r + outer.thick : c.eye.r) + radius + len; const dx = x0 - c.x; const dy = y0 - c.y; if (dx * dx + dy * dy > reach * reach) continue;
    const hit = traceCastle(c, x0, y0, x1, y1, radius); if (hit && (!first || hit.t < first.t)) first = hit;
  }
  return first;
}

// ---- The mind of a castle -------------------------------------------------------------------
interface Volley { t: number; mend: boolean; cells: [number, number][]; }
interface Mind {
  spec: WardenSpec; dir: number; woken: boolean; away: number; beat: number; step: number; hungry: number; quiet: number; volleys: Volley[]; folds: { at: number; ring: number; cell: number }[];
  reverse: number; mend: number; fold: number; blink: number; blinking: number; grief: number; grieving: boolean; burst: number; burstIn: number; burstAt: number; lead: boolean;
}
// What the picture does not need stays out of the contract.
const minds = new WeakMap<Castle, Mind>();
export function mindOf(c: Castle): Mind {
  let m = minds.get(c); if (m) return m;
  const spec = WARDENS.find((q) => q.id === c.id) ?? WARDENS[0]!;
  m = { spec, dir: 1, woken: false, away: 0, beat: 1, step: 0, hungry: 0, quiet: 0, volleys: [], folds: [], reverse: 6, mend: 4, fold: 8, blink: 1, blinking: 0, grief: 0, grieving: false, burst: 0, burstIn: 0, burstAt: 0, lead: true };
  minds.set(c, m); return m;
}
export const moodOf = (c: Castle): Mood => { const q = mindOf(c).spec.moods; return q[Math.min(q.length - 1, c.eye.phase)]!; };
/** Is the lid keeping shots out right now? */
export const guarded = (c: Castle): boolean => Boolean(moodOf(c).lidded) && !c.eye.aim && c.eye.stun <= 0 && mindOf(c).burst <= 0;
const siblingOf = (w: World, c: Castle): Castle | undefined => { const id = mindOf(c).spec.sibling; return id ? w.castles.find((q) => q.id === id) : undefined; };
const wake = (w: World, c: Castle, m: Mind): void => { c.awake = true; m.away = 0; m.beat = 1.5; m.step = 0; if (!m.woken) { m.woken = true; w.events.push({ type: 'wake', castle: c.id }); } };

export function updateCastles(w: World, dt: number): void { for (const c of w.castles) updateCastle(w, c, dt); }
function updateCastle(w: World, c: Castle, dt: number): void {
  const e = c.eye; const m = mindOf(c); const mood = moodOf(c); const s = w.ship;
  e.hurt = Math.max(0, e.hurt - dt * 2.5);
  if (c.shutAt !== undefined) { c.awake = false; e.hp = 0; e.mood = 'shut'; delete e.aim; e.lid = Math.min(1, e.lid + dt * 4); for (const r of c.rings) { r.warn = 0; r.speed *= Math.exp(-dt * 2.5); r.angle = mod(r.angle + r.speed * dt, TAU); } return; }
  const dx = s.x - c.x; const dy = s.y - c.y; const dist = Math.hypot(dx, dy); const bearing = angleOf(dx, dy); const playing = w.phase === 'play';
  const sib = siblingOf(w, c); const riding = s.mode === 'groove' && s.groove !== undefined && s.groove.startsWith(c.id + ':');
  // Asleep until you are close; back to sleep when you have been gone a while, keeping its wounds.
  const reach = Math.max(520, (c.grooves[c.grooves.length - 1] ?? 0) + 160);
  if (playing) {
    if (!c.awake) { if ((riding || dist < reach) && (w.regions.find((r) => r.id === c.region)?.open ?? 1) > 0.5) { wake(w, c, m); if (sib && sib.shutAt === undefined && !sib.awake) wake(w, sib, mindOf(sib)); } }
    else if (riding || dist < reach + 200 || (sib?.awake && mindOf(sib).away === 0)) m.away = 0; else if ((m.away += dt) > 6) { c.awake = false; delete e.aim; dropVolleys(c, m); m.burst = 0; }
  }
  // Of two siblings, the nearer one leads and the other covers it.
  m.lead = !(c.awake && sib?.awake && sib.shutAt === undefined) || Math.hypot(s.x - sib.x, s.y - sib.y) >= dist;

  // Walls. A stunned eye lets its rings hang still: the lane you made stays put.
  e.stun = Math.max(0, e.stun - dt); m.quiet = Math.max(0, m.quiet - dt); m.grief = Math.max(0, m.grief - dt);
  const pace = m.dir * mood.turn * (m.grieving ? 1.35 : 1) * (c.awake ? 1 : SLUMBER) * (e.stun > 0 ? 0.1 : 1); const ease = 1 - Math.exp(-dt * 4);
  for (let i = 0; i < c.rings.length; i++) { const r = c.rings[i]!; r.speed += ((m.spec.rings[i]?.speed ?? 0) * pace - r.speed) * ease; r.angle = mod(r.angle + r.speed * dt, TAU); for (const q of r.cells) if (q.reload > 0) q.reload = Math.max(0, q.reload - dt); }
  for (let i = m.folds.length - 1; i >= 0; i--) { const f = m.folds[i]!; if ((f.at -= dt) <= 0) { m.folds.splice(i, 1); refold(w, c, f.ring, f.cell); } }

  // The gaze. While it aims it leads you; the rest of the time it simply looks.
  const aim = e.aim;
  if (c.awake && e.stun <= 0 && w.phase !== 'fallen') {
    let want = bearing; if (aim) { const flight = Math.min(0.85, Math.max(0, dist - e.r) / RED_SPEED); want = angleOf(dx + s.vx * flight * LEAD, dy + s.vy * flight * LEAD); }
    if (!aim || aim.t < aim.lock) { const rate = mood.gaze * (aim ? 1.35 : 1) * dt; e.gaze = mod(e.gaze + clamp(turnTo(e.gaze, want), -rate, rate), TAU); }
  } else if (!c.awake) e.gaze = mod(e.gaze + Math.sin(w.time * 0.4 + m.spec.seed) * 0.25 * dt, TAU);

  look(c, m, mood, dt);
  if (!playing || !c.awake) { delete e.aim; dropVolleys(c, m); m.burst = 0; return; }
  if (w.since < 1.4) return; // a breath after every start and every fall
  runVolleys(w, c, m, mood, dt);
  if (e.stun > 0) return;
  if (m.burst > 0 && (m.burstIn -= dt) <= 0) { m.burst--; m.burstIn = BURST_GAP; snipe(w, c, m.burstAt); }
  if (aim) {
    const before = aim.t; aim.t += dt; if (before < aim.lock) { aim.angle = e.gaze; if (aim.t >= aim.lock) w.events.push({ type: 'lock', castle: c.id }); }
    if (aim.t >= aim.total) { delete e.aim; snipe(w, c, aim.angle); if (aim.pattern === 'spread') { snipe(w, c, aim.angle - SPREAD); snipe(w, c, aim.angle + SPREAD); } else if (aim.pattern === 'burst') { m.burst = 1; m.burstIn = BURST_GAP; m.burstAt = aim.angle; } m.quiet = Math.max(m.quiet, 0.55); }
    return;
  }
  reversal(w, c, m, mood, dt); mending(w, c, m, mood, dt);
  if (m.quiet > 0) return;
  m.beat -= dt * (m.grieving ? 1.25 : 1);
  if (m.beat > 0) return;
  const phrase = m.lead ? mood.phrase : mood.cover ?? '.';
  if (act(w, c, m, mood, phrase[m.step % phrase.length]!, dist)) { m.step++; m.beat = mood.beat; m.hungry = 0; } else { m.beat = 0.05; m.hungry += 0.05; }
}
/** One mark of the phrase. False means nothing was ready: try again in a moment. */
function act(w: World, c: Castle, m: Mind, mood: Mood, mark: string, dist: number): boolean {
  if (mark === '.') return true;
  if (mark === 'l') mark = clearLine(c, c.eye.gaze) ? 'o' : '1';
  if (mark === 'o' || mark === 'b' || mark === 'w') {
    const total = mood.aim ?? 1; c.eye.aim = { angle: c.eye.gaze, t: 0, lock: total - (mood.lock ?? 0.33), total, pattern: mark === 'o' ? 'single' : mark === 'b' ? 'burst' : 'spread' };
    w.events.push({ type: 'aim', castle: c.id }); return true;
  }
  if (!m.lead && dist > 520) return true; // too far to be worth answering
  return swell(w, c, m, mood, Number(mark) || 1);
}
/** Nothing of its own walls between the eye and the sky along this angle. */
export function clearLine(c: Castle, angle: number): boolean { const r = (c.rings[c.rings.length - 1]?.r ?? c.eye.r) + 30; const x = Math.sin(angle); const y = -Math.cos(angle); const a = c.eye.r + RED_R + 1; return traceCastle(c, c.x + x * a, c.y + y * a, c.x + x * r, c.y + y * r, RED_R) === undefined; }
function swell(w: World, c: Castle, m: Mind, mood: Mood, n: number): boolean {
  // Cells the gaze is on, or will be on once they have swelled. A chord may reach a little wider, and so may a long wait.
  const e = c.eye; const cone = (n > 1 ? 0.85 : 0.55) + m.hungry * 0.7; const found: { d: number; at: [number, number]; power: Power }[] = []; let left = 0;
  c.rings.forEach((r, ri) => r.cells.forEach((q, ci) => { if (q.hp <= 0 || !q.power) return; left++; if (q.reload > 0 || q.charge > 0) return; const d = Math.abs(turnTo(e.gaze, cellAngle(r, ci) + r.speed * CHARGE)); if (d < cone) found.push({ d: d + c.random() * 0.25, at: [ri, ci], power: q.power }); }));
  if (!found.length && m.hungry < 0.7 && left > 0) return false;
  // A wounded castle still feeds you: whatever its walls cannot give, the eye spits itself.
  if (!found.length) { launch(w, c, c.x + Math.sin(e.gaze) * (e.r + 6), c.y - Math.cos(e.gaze) * (e.r + 6), 'slug', target(w, 0.9), mood.shot); if (!mood.lidded) e.lid = 0.55; return true; }
  found.sort((a, b) => a.d - b.d); const cells = found.slice(0, n);
  for (const f of cells) { c.rings[f.at[0]]!.cells[f.at[1]]!.charge = 0.001; w.events.push({ type: 'charge', castle: c.id, ring: f.at[0], cell: f.at[1], power: f.power }); }
  m.volleys.push({ t: 0, mend: false, cells: cells.map((f) => f.at) }); return true;
}
function dropVolleys(c: Castle, m: Mind): void { for (const v of m.volleys) for (const [r, i] of v.cells) c.rings[r]!.cells[i]!.charge = 0; m.volleys.length = 0; }
/** Where the ship will roughly be: along its groove if it rides one, straight on if it flies. */
function target(w: World, flight: number): { x: number; y: number } {
  const s = w.ship; const t = Math.min(0.9, flight) * LEAD; const g = s.mode === 'groove' ? w.grooves.find((q) => q.id === s.groove) : undefined;
  if (g) { const a = s.angle + s.spin * t; return { x: g.x + Math.sin(a) * g.r, y: g.y - Math.cos(a) * g.r }; }
  return { x: s.x + s.vx * t, y: s.y + s.vy * t };
}
function runVolleys(w: World, c: Castle, m: Mind, mood: Mood, dt: number): void {
  for (let i = m.volleys.length - 1; i >= 0; i--) {
    const v = m.volleys[i]!; v.t += dt; if (v.cells.some(([r, q]) => c.rings[r]!.cells[q]!.hp <= 0)) v.cells = v.cells.filter(([r, q]) => c.rings[r]!.cells[q]!.hp > 0); // a broken cell takes its attack with it
    for (const [r, q] of v.cells) c.rings[r]!.cells[q]!.charge = clamp(v.t / CHARGE, 0.001, 1);
    if (v.cells.length && v.t < CHARGE) continue;
    m.volleys.splice(i, 1);
    const alive = c.rings.reduce((n, r) => n + r.cells.reduce((k, q) => k + Number(q.hp > 0 && q.power !== undefined), 0), 0);
    for (const [r, q] of v.cells) { const cell = c.rings[r]!.cells[q]!; cell.charge = 0; cell.reload = alive <= 4 ? 1.8 : 3.2; }
    if (!v.cells.length) continue;
    if (v.mend) { const hole = nearestHole(c, v.cells[0]![0], v.cells[0]![1]); if (hole) refold(w, c, hole[0], hole[1]); continue; }
    // A chord arrives as one: slower from the outer wall, faster from the inner, fanned just wide enough to read as separate.
    const from = v.cells.map(([r, q]) => { const ring = c.rings[r]!; const a = cellAngle(ring, q); return { x: c.x + Math.sin(a) * (ring.r + 8), y: c.y - Math.cos(a) * (ring.r + 8), power: ring.cells[q]!.power!, side: 0 }; });
    const s = w.ship; const flight = Math.max(0.2, from.reduce((n, p) => n + Math.hypot(s.x - p.x, s.y - p.y), 0) / from.length / mood.shot); const aim = target(w, flight); const out = angleOf(aim.x - c.x, aim.y - c.y);
    for (const p of from) p.side = turnTo(out, angleOf(p.x - c.x, p.y - c.y));
    from.sort((a, b) => a.side - b.side);
    from.forEach((p, k) => { const side = (k - (from.length - 1) / 2) * 25; const to = { x: aim.x + Math.cos(out) * side, y: aim.y + Math.sin(out) * side }; launch(w, c, p.x, p.y, p.power, to, clamp(Math.hypot(to.x - p.x, to.y - p.y) / flight, mood.shot * 0.75, mood.shot * 1.35)); });
  }
}
function launch(w: World, c: Castle, x: number, y: number, power: Power, to: { x: number; y: number }, speed: number): void {
  // Never back across the castle: at most 55 degrees off straight out.
  const out = angleOf(x - c.x, y - c.y); const angle = mod(out + clamp(turnTo(out, angleOf(to.x - x, to.y - y)), -0.96, 0.96), TAU);
  shoot(w, c, x, y, angle, speed, power); w.events.push({ type: 'fire', castle: c.id, power, x, y, angle });
}
function shoot(w: World, c: Castle, x: number, y: number, angle: number, speed: number, power?: Power): void {
  let n = 0; for (const s of w.shots) if (!s.mine) n++; if (n >= HOSTILE_CAP) return;
  const s: Shot = { id: w.nextId++, x, y, vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed, r: power ? POWER_R : RED_R, mine: false, hot: false, strength: 1, age: 0, life: (power ? 760 : 900) / speed, from: c.id };
  if (power) s.power = power;
  w.shots.push(s);
}
function snipe(w: World, c: Castle, angle: number): void { const r = c.eye.r + 8; const x = c.x + Math.sin(angle) * r; const y = c.y - Math.cos(angle) * r; shoot(w, c, x, y, angle, RED_SPEED); w.events.push({ type: 'snipe', castle: c.id, x, y, angle }); }
function reversal(w: World, c: Castle, m: Mind, mood: Mood, dt: number): void {
  if (!mood.reverse) return;
  const warned = m.reverse <= REVERSE_WARN; m.reverse -= dt; const soon = m.reverse <= REVERSE_WARN;
  if (soon && !warned) w.events.push({ type: 'reverse-soon', castle: c.id });
  for (const r of c.rings) r.warn = soon ? Math.max(0, m.reverse) : 0;
  if (m.reverse <= 0) { m.dir = -m.dir; m.reverse = mood.reverse; w.events.push({ type: 'reverse', castle: c.id }); }
}
/** Green cells fold their neighbours back; the others only slowly close one hole at a time. */
function mending(w: World, c: Castle, m: Mind, mood: Mood, dt: number): void {
  if (mood.mend && (m.mend -= dt) <= 0) {
    m.mend = mood.mend; let best: [number, number] | undefined;
    for (let ri = 0; ri < c.rings.length; ri++) c.rings[ri]!.cells.forEach((q, ci) => { if (q.hp > 0 && q.power === 'mend' && q.charge === 0 && nearestHole(c, ri, ci) && (!best || c.random() < 0.4)) best = [ri, ci]; });
    if (best) { const [ri, ci] = best as [number, number]; c.rings[ri]!.cells[ci]!.charge = 0.001; w.events.push({ type: 'charge', castle: c.id, ring: ri, cell: ci, power: 'mend' }); m.volleys.push({ t: 0, mend: true, cells: [best] }); }
  }
  if (m.spec.fold && (m.fold -= dt) <= 0) { m.fold = m.spec.fold; const holes: [number, number][] = []; c.rings.forEach((r, ri) => r.cells.forEach((q, ci) => { if (q.hp <= 0 && w.time - q.at > 6) holes.push([ri, ci]); })); if (holes.length > 3) { const h = holes[Math.floor(c.random() * holes.length)]!; refold(w, c, h[0], h[1]); } }
}
function nearestHole(c: Castle, ring: number, cell: number): [number, number] | undefined {
  const a = cellAngle(c.rings[ring]!, cell); let best: [number, number] | undefined; let low = 1.1;
  for (let ri = Math.max(0, ring - 1); ri <= Math.min(c.rings.length - 1, ring + 1); ri++) { const r = c.rings[ri]!; for (let ci = 0; ci < r.cells.length; ci++) if (r.cells[ci]!.hp <= 0) { const d = Math.abs(turnTo(a, cellAngle(r, ci))); if (d < low) { low = d; best = [ri, ci]; } } }
  return best;
}
function refold(w: World, c: Castle, ring: number, cell: number): void {
  const r = c.rings[ring]; const q = r?.cells[cell]; if (!r || !q || q.hp > 0 || c.shutAt !== undefined) return;
  q.hp = q.maxHp; q.at = w.time; q.charge = 0; q.reload = 1.2; const angle = mod(cellAngle(r, cell), TAU);
  w.events.push({ type: 'regrow', castle: c.id, ring, cell, x: c.x + Math.sin(angle) * r.r, y: c.y - Math.cos(angle) * r.r, angle, ...(q.power ? { power: q.power } : {}) });
}
/** The lid and the mood are how you read it, so they say what it is about to do. */
function look(c: Castle, m: Mind, mood: Mood, dt: number): void {
  const e = c.eye; let lid = m.spec.lid; let rate = 9;
  if (!c.awake) lid = 0.9; else if (e.stun > 0) lid = 0.3 + 0.25 * Math.sin(e.stun * 19); else if (m.grief > 0) lid = 0.7; else if (e.aim) { lid = mood.lidded ? 0 : 0.38; rate = 16; } else if (mood.lidded) lid = m.burst > 0 ? 0 : 0.84; else if (e.hurt > 0.4) lid = 0.62; else if (e.phase > 0) lid = Math.min(lid, 0.05);
  if (c.awake && m.spec.blink > 0 && !mood.lidded && !e.aim && e.stun <= 0) { if ((m.blink -= dt) <= 0) { m.blink = m.spec.blink * (0.5 + c.random()); m.blinking = 0.13; } if (m.blinking > 0) { m.blinking -= dt; lid = 1; rate = 30; } }
  e.lid += (lid - e.lid) * (1 - Math.exp(-dt * rate));
  e.mood = !c.awake ? 'asleep' : e.aim ? 'aiming' : e.phase > 0 || m.grieving ? 'angry' : 'watching';
}

// ---- Damage ---------------------------------------------------------------------------------
/** amount is in hp; a cell has 2. */
export function damageCell(w: World, c: Castle, ring: number, cell: number, amount: number): void {
  const r = c.rings[ring]; const q = r?.cells[cell]; if (!r || !q || q.hp <= 0 || amount <= 0 || c.shutAt !== undefined) return;
  const angle = mod(cellAngle(r, cell), TAU); const x = c.x + Math.sin(angle) * r.r; const y = c.y - Math.cos(angle) * r.r;
  q.hp = Math.max(0, q.hp - amount); if (q.hp === 0) { q.charge = 0; q.at = w.time; }
  w.events.push({ type: q.hp ? 'crack' : 'break', castle: c.id, ring, cell, x, y, angle, ...(q.power ? { power: q.power } : {}) });
}
/** Green, and counter-shots: it loses its aim, its rings hang still, and a guarded lid falls open. */
export function stunEye(_w: World, c: Castle, seconds: number): void { if (c.shutAt !== undefined) return; delete c.eye.aim; const m = mindOf(c); m.burst = 0; dropVolleys(c, m); c.eye.stun = Math.max(c.eye.stun, seconds); }
export function damageEye(w: World, c: Castle, amount: number, x: number, y: number): void {
  const e = c.eye; const m = mindOf(c); if (c.shutAt !== undefined || amount <= 0) return;
  // Knock on a shut lid, and he looks sooner: skip to the next aim in the phrase.
  if (guarded(c)) { m.beat = Math.min(m.beat, 0.35); const p = moodOf(c).phrase; for (let i = 0; i < p.length; i++) if ('obw'.includes(p[(m.step + i) % p.length]!)) { m.step += i; break; } w.events.push({ type: 'ricochet', x, y }); return; }
  const counter = e.aim !== undefined; const damage = counter ? Math.min(3, amount * 2) : amount;
  if (!c.awake) wake(w, c, m);
  e.hp = Math.max(0, e.hp - damage); e.hurt = 1; if (counter) stunEye(w, c, COUNTER_STUN);
  w.events.push({ type: 'eye-hit', castle: c.id, x, y, damage, hp: e.hp, counter });
  if (e.hp <= 0) { shut(w, c); return; }
  let phase = 0; m.spec.moods.forEach((q, i) => { if (e.hp <= q.hp) phase = i; });
  if (phase > e.phase) enrage(w, c, m, phase);
}
/** A new mood starts with a breath, and with part of the wall folding back, outermost first. */
function enrage(w: World, c: Castle, m: Mind, phase: number): void {
  const e = c.eye; e.phase = phase; delete e.aim; dropVolleys(c, m); m.burst = 0; m.step = 0; m.beat = 0.2; m.quiet = 1.3; m.reverse = moodOf(c).reverse ?? 6; m.folds.length = 0;
  let k = 0; for (let ri = c.rings.length - 1; ri >= 0; ri--) c.rings[ri]!.cells.forEach((q, i) => { if (q.hp <= 0 && c.random() < (ri === c.rings.length - 1 ? 0.6 : 0.4)) m.folds.push({ at: 0.35 + 0.07 * k++, ring: ri, cell: i }); });
  w.events.push({ type: 'phase', castle: c.id, phase });
}
/** It closes. Nothing it made may hurt you afterwards. */
function shut(w: World, c: Castle): void {
  const m = mindOf(c); c.shutAt = w.time; c.eye.mood = 'shut'; c.eye.stun = 0; delete c.eye.aim; dropVolleys(c, m); m.folds.length = 0; m.burst = 0; for (const r of c.rings) r.warn = 0;
  for (const s of w.shots) if (!s.mine && s.from === c.id) s.life = 0; // swept away at the end of the tick, never mid-loop
  for (const d of w.drones) if (d.home === c.id && d.hp > 0) { d.hp = 0; w.events.push({ type: 'drone-die', kind: d.kind, x: d.x, y: d.y }); }
  w.events.push({ type: 'shut', castle: c.id });
  const sib = siblingOf(w, c); if (sib && sib.shutAt === undefined) { const g = mindOf(sib); g.grieving = true; g.grief = g.quiet = 2.2; dropVolleys(sib, g); delete sib.eye.aim; g.burst = 0; g.step = 0; }
}
