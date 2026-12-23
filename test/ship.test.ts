// OWNER: Pilot. The hands: every arrow, at every place on a ring, has one meaning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, angleOf, at, mod, turnTo } from '../src/types.ts';
import type { GameEvent, Groove, Intent, Power, Shot, World } from '../src/types.ts';
import { makeWorld, track } from '../src/sim/world.ts';
import { BOOST, FLY, RIDE, hurtShip, makeShip, updateShip } from '../src/sim/ship.ts';
import { NET, updatePowers, updateThrown } from '../src/sim/powers.ts';

const DT = 1 / 120; const K = Math.SQRT1_2;
const U = { x: 0, y: -1 }; const D = { x: 0, y: 1 }; const L = { x: -1, y: 0 }; const R = { x: 1, y: 0 }; const NONE = { x: 0, y: 0 };
const UR = { x: K, y: -K }; const DR = { x: K, y: K }; const DL = { x: -K, y: K }; const UL = { x: -K, y: -K };
const idle: Intent = { x: 0, y: 0, net: false, boost: false, wear: false };
/** A quiet sky: castles stand still and hold their fire unless a test says otherwise. */
function sky(groove: string, degrees: number): World { const w = makeWorld(); w.phase = 'play'; w.drones = []; w.debris = []; w.grooves = w.regions.flatMap((r) => { r.open = 1; return track(w.castles, r.id); }); for (const c of w.castles) for (const r of c.rings) r.angle = 0; w.ship = makeShip(ring(w, groove), degrees * TAU / 360); return w; }
const ring = (w: World, id: string): Groove => { const g = w.grooves.find((q) => q.id === id); assert.ok(g, id); return g; };
function run(w: World, seconds: number, i: Partial<Intent> = {}, each?: () => void): GameEvent[] {
  const from = w.events.length; let once = i; for (let n = Math.round(seconds / DT); n > 0; n--) { const q = { ...idle, ...once }; w.time += DT; updateShip(w, DT, q); updatePowers(w, DT, q); updateThrown(w, DT); once = { ...once, boost: false, wear: false }; each?.(); } return w.events.slice(from);
}
const has = (e: GameEvent[], type: GameEvent['type']): boolean => e.some((q) => q.type === type);
const shot = (w: World, x: number, y: number, vx: number, vy: number, power?: Power): Shot => { const q: Shot = { id: w.nextId++, x, y, vx, vy, r: 7, ...(power ? { power } : {}), mine: false, hot: false, strength: 1, age: 0, life: 9 }; w.shots.push(q); return q; };

type Meaning = 'cw' | 'ccw' | 'in' | 'out';
function meaning(degrees: number, a: { x: number; y: number }, groove = 'blink:0'): Meaning | 'none' {
  const w = sky(groove, degrees); const e = run(w, 0.06, a); const s = w.ship; const hop = e.find((q) => q.type === 'lane'); if (has(e, 'castoff')) return 'out'; if (hop?.type === 'lane') return hop.out ? 'out' : 'in';
  return s.spin > 0.05 ? 'cw' : s.spin < -0.05 ? 'ccw' : 'none';
}
test('eight places, eight arrows, no doubt', () => {
  // up, right, down, left, up-right, down-right, down-left, up-left
  const table: [number, string][] = [[0, 'out cw in ccw cw cw ccw ccw'], [45, 'ccw cw cw ccw out cw in ccw'], [90, 'ccw out cw in ccw cw cw ccw'], [135, 'ccw ccw cw cw ccw out cw in'], [180, 'in ccw out cw ccw ccw cw cw'], [225, 'cw ccw ccw cw in ccw out cw'], [270, 'cw in ccw out cw ccw ccw cw'], [315, 'cw cw ccw ccw cw in ccw out']];
  const arrows = [U, R, D, L, UR, DR, DL, UL];
  // Read from the middle lane of three, where in and out are both possible.
  for (const [deg, row] of table) row.split(' ').forEach((want, n) => assert.equal(meaning(deg, arrows[n]!, 'great:1'), want, `${deg} degrees, arrow ${n}`));
});
test('small errors of position never change what an arrow means', () => {
  for (let q = 0; q < 4; q++) for (let off = -28; off <= 28; off += 4) { assert.equal(meaning(q * 90 + off, [U, R, D, L][q]!, 'great:1'), 'out', `${q * 90 + off}`); assert.equal(meaning(q * 90 + off, [D, L, U, R][q]!, 'great:1'), 'in', `${q * 90 + off}`); assert.equal(meaning(q * 90 + off, [R, D, L, U][q]!, 'great:1'), 'cw', `${q * 90 + off}`); }
});
test('a stick means exactly where it points, and keys struck one after the other mean both', () => {
  const push = (deg: number, to: number): World => { const w = sky('great:1', deg); const a = to * TAU / 360; for (let k = 0.1; k <= 1; k += 0.12) run(w, 1 / 60, { x: Math.sin(a) * k, y: -Math.cos(a) * k }); return w; };
  for (let deg = 0; deg < 360; deg += 15) for (const [turn, lane, way] of [[0, 'great:2', 0], [180, 'great:0', 0], [25, 'great:2', 0], [90, 'great:1', 1], [270, 'great:1', -1], [50, 'great:1', 1], [-50, 'great:1', -1]] as const) { const w = push(deg, deg + turn); assert.equal(w.ship.groove, lane, `${deg} + ${turn}`); if (way) assert.ok(w.ship.spin * way > 0.2, `${deg} + ${turn}: ${w.ship.spin}`); }
  const w = sky('great:1', 0); run(w, 0.2, R); run(w, 0.1, UR); assert.equal(w.ship.groove, 'great:2'); assert.ok(w.ship.spin > 0.5);
});
test('one held arrow goes all the way round, from anywhere, either way', () => {
  for (const [deg, a, way] of [[0, R, 1], [0, L, -1], [90, D, 1], [90, U, -1], [180, L, 1], [180, R, -1], [270, U, 1], [270, D, -1]] as const) {
    const w = sky('blink:0', deg); let turned = 0; let was = w.ship.angle; let stalled = false; const e = run(w, 5, a, () => { turned += turnTo(was, w.ship.angle); was = w.ship.angle; stalled ||= w.ship.spin * way < 0; }); assert.ok(turned * way > TAU * 1.2, `${deg}: ${turned}`); assert.ok(!stalled); assert.deepEqual(e, []);
  }
});
test('the opposite arrow reverses, whether or not the first is let go', () => {
  for (const gap of [0, 0.03, 0.12]) { const w = sky('blink:0', 0); while (mod(w.ship.angle, TAU) < Math.PI) run(w, DT, R); if (gap) run(w, gap, NONE); run(w, 0.25, L); assert.ok(w.ship.spin < -0.5, `gap ${gap}: ${w.ship.spin}`); }
  // Tapping back while still holding on: the first arrow takes over again.
  const w = sky('blink:0', 0); while (mod(w.ship.angle, TAU) < Math.PI) run(w, DT, R); run(w, 0.15, L); run(w, 0.3, R); assert.ok(w.ship.spin > 0.5);
});
test('rolling from arrow to arrow follows the ring, even when each comes early', () => {
  for (const early of [0, 20, 38]) { const w = sky('blink:1', 0); const e: GameEvent[] = []; const keys = [R, D, L, U]; for (let q = 0; q < 8; q++) { const a = keys[q % 4]!; const b = keys[(q + 1) % 4]!; const until = (q + 1) * 90 - early - 25; let go = 0; while (turnTo(until * TAU / 360, w.ship.angle) < 0 && go++ < 400) e.push(...run(w, DT, a)); e.push(...run(w, 0.05, { x: (a.x + b.x) * K, y: (a.y + b.y) * K })); assert.ok(w.ship.spin > 0.5, `early ${early}, quarter ${q}`); } assert.ok(!has(e, 'lane') && !has(e, 'castoff'), `early ${early}`); }
});
test('a hop is quick, buffered, and keeps its speed; inner lanes turn faster', () => {
  const w = sky('blink:0', 0); run(w, 0.5, R); const inner = w.ship.spin; const v = Math.hypot(w.ship.vx, w.ship.vy); const deg = w.ship.angle; const d = (): number => Math.hypot(w.ship.x, w.ship.y);
  const o = at({ x: 0, y: 0 }, deg, 1); const out = Math.abs(o.x) > Math.abs(o.y) ? R : U; assert.equal(out, U); // about 50 degrees round: near enough a corner to be worth stating
  void out; w.ship = makeShip(ring(w, 'blink:0'), 0); run(w, 0.02, U); assert.equal(w.ship.groove, 'blink:1'); run(w, RIDE.hop - 0.02, U); assert.ok(Math.abs(d() - 292) < 6, `${d()}`);
  run(w, 0.5, NONE); run(w, 0.5, R); assert.ok(w.ship.spin < inner * 0.9); assert.ok(Math.abs(Math.hypot(w.ship.vx, w.ship.vy) - v) < 12);
  // Two quick pushes outward from the inner lane: a hop, then away.
  w.ship = makeShip(ring(w, 'blink:0'), 0); run(w, 0.03, U); run(w, 0.03, NONE); run(w, 0.03, U); assert.equal(w.ship.mode, 'groove'); const e = run(w, 0.2, NONE); assert.ok(has(e, 'castoff'));
});
test('letting go: all of the swing and a shove outward', () => {
  const w = sky('blink:1', 0); w.ship.spin = 1.3; run(w, 0.05, R); const e = run(w, DT, UR); const c = e.find((q) => q.type === 'castoff'); assert.ok(c?.type === 'castoff' && c.speed > 440, JSON.stringify(e)); assert.ok(w.ship.vx > 380 && w.ship.vy < -200); assert.equal(w.ship.mode, 'flight');
  const f = run(w, 1, NONE); assert.ok(!has(f, 'latch')); assert.ok(Math.hypot(w.ship.x, w.ship.y) > 600);
});
test('a groove catches what flies past, keeps its speed and never yanks', () => {
  for (const miss of [-292, -250, -120, 0, 120, 250, 292]) {
    const w = sky('blink:1', 0); w.grooves = [ring(w, 'blink:1')]; w.castles = w.castles.filter((c) => c.id === 'blink'); Object.assign(w.ship, { mode: 'flight', groove: undefined, x: miss, y: 420, vx: 0, vy: -420 }); let ax = 0; let ay = -420; let jolt = 0; let hop = 0; let px = w.ship.x; let py = w.ship.y;
    const e = run(w, 1.2, NONE, () => { hop = Math.max(hop, Math.hypot(w.ship.x - px, w.ship.y - py)); px = w.ship.x; py = w.ship.y; jolt = Math.max(jolt, Math.hypot(w.ship.vx - ax, w.ship.vy - ay)); ax = w.ship.vx; ay = w.ship.vy; });
    const l = e.find((q) => q.type === 'latch'); assert.ok(l, `miss ${miss}`); assert.equal(w.ship.mode, 'groove'); assert.ok(hop < 6, `${miss}: moved ${hop} in a tick`); if (Math.abs(miss) > 240) assert.ok(jolt < 130, `${miss}: jolt ${jolt}`);
  }
});
test('landing with an arrow held keeps you going round', () => { const w = sky('blink:1', 0); Object.assign(w.ship, { mode: 'flight', groove: undefined, x: -600, y: -280, vx: 400, vy: 0, boostWait: 1 }); const e = run(w, 2.4, R); assert.ok(has(e, 'latch')); assert.ok(w.ship.spin * 292 > 350); assert.equal(w.ship.boostWait, 0); });
test('where two grooves touch, the arrow that points across carries you across: a figure of eight', () => {
  const w = sky('left:1', 0); const went: string[] = []; let low = Infinity; const note = (): void => { const g = w.ship.groove ?? 'none'; if (went.at(-1) !== g) went.push(g); if (w.time > 0.5) low = Math.min(low, Math.hypot(w.ship.vx, w.ship.vy)); };
  run(w, 2, R, note); assert.deepEqual(went, ['left:1', 'right:1']); assert.ok(w.ship.spin < 0); // under and round, the other way
  run(w, 4.2, L, note); // turned back, and over again
  assert.deepEqual(went, ['left:1', 'right:1', 'left:1']);
  const v = sky('left:1', 40); let least = Infinity; run(v, 0.5, D); run(v, 3.5, D, () => { least = Math.min(least, Math.hypot(v.ship.vx, v.ship.vy)); }); assert.equal(v.ship.groove, 'left:1'); assert.ok(least > 330); // Down points at neither: stay
  const p = sky('left:1', 90); const e = run(p, 0.3, R); assert.equal(p.ship.groove, 'right:1'); assert.ok(!has(e, 'castoff'));
});
test('crossing keeps its speed', () => { const w = sky('left:1', 0); run(w, 0.4, R); let least = Infinity; let jump = 0; let px = w.ship.x; let py = w.ship.y; run(w, 1.4, R, () => { least = Math.min(least, Math.hypot(w.ship.vx, w.ship.vy)); jump = Math.max(jump, Math.hypot(w.ship.x - px, w.ship.y - py)); px = w.ship.x; py = w.ship.y; }); assert.equal(w.ship.groove, 'right:1'); assert.ok(least > 370, `${least}`); assert.ok(jump < 5, `${jump}`); });
test('boost surges on a groove and in the open, then rests', () => {
  const w = sky('blink:1', 0); run(w, 0.5, R); const e = run(w, 0.05, { ...R, boost: true }); assert.ok(has(e, 'boost')); assert.ok(Math.hypot(w.ship.vx, w.ship.vy) > 640); assert.ok(has(run(w, 0.1, { ...R, boost: true }), 'no-boost')); run(w, 1, R); assert.ok(Math.hypot(w.ship.vx, w.ship.vy) < 480);
  Object.assign(w.ship, { mode: 'flight', groove: undefined, x: 9000, y: 9000, vx: -300, vy: 0, boostWait: 0 }); run(w, 0.05, { ...R, boost: true }); assert.ok(w.ship.vx > 330); assert.ok(Math.hypot(w.ship.vx, w.ship.vy) <= BOOST.cap);
});
test('flight drifts, turns, and has a soft ceiling', () => {
  const w = sky('blink:1', 0); w.grooves = []; Object.assign(w.ship, { mode: 'flight', groove: undefined, x: 9000, y: 9000, vx: 0, vy: 0 }); run(w, 1, R); const v = w.ship.vx; assert.ok(v > 420 && v <= FLY.cap + 15, `${v}`); run(w, 0.5, NONE); assert.ok(w.ship.vx > v * 0.85); run(w, 0.7, U); assert.ok(Math.abs(turnTo(angleOf(w.ship.vx, w.ship.vy), 0)) < 0.35, 'turned most of a right angle');
});
test('walls are solid at any speed, from any side, breached or not, and never stun-lock', () => {
  const w = sky('blink:1', 0); const c = w.castles[0]!; w.castles = [c]; w.grooves = []; const random = w.random; let bumps = 0;
  for (let n = 0; n < 300; n++) {
    for (const r of c.rings) { r.angle = random() * TAU; for (const q of r.cells) q.hp = random() < 0.6 ? 2 : 0; } w.ship = makeShip({ id: 'x', x: 0, y: 0, r: 200, lane: 0 }, random() * TAU); const a = random() * TAU; Object.assign(w.ship, { mode: 'flight', groove: undefined, vx: Math.sin(a) * 700, vy: Math.cos(a) * 700, worn: undefined });
    const e = run(w, 1, { x: -w.ship.x / 200, y: -w.ship.y / 200 }, () => {
      for (const r of c.rings) r.angle += r.speed * DT; const d = Math.hypot(w.ship.x, w.ship.y); const b = angleOf(w.ship.x, w.ship.y);
      for (const r of c.rings) { const k = Math.floor(mod(b - r.angle + Math.PI / r.cells.length, TAU) / TAU * r.cells.length) % r.cells.length; if (r.cells[k]!.hp > 0) assert.ok(Math.abs(d - r.r) > r.thick / 2 - 1, `inside a wall at ${d}`); } assert.ok(d > c.eye.r);
    }); const k = e.filter((q) => q.type === 'bump').length; bumps += k; assert.ok(k <= 2);
  }
  assert.ok(bumps > 100, `${bumps}`);
});
test('the net catches powers, is hot when it is late, and never touches red', () => {
  const w = sky('blink:1', 180); const s = w.ship; run(w, 0.3, { net: true }); assert.ok(s.net); shot(w, s.x, s.y - 20, 0, 0, 'slug'); const red = shot(w, s.x, s.y - 20, 0, 0); let e = run(w, DT, { net: true }); const c = e.find((q) => q.type === 'catch'); assert.ok(c?.type === 'catch' && !c.hot && c.count === 1); assert.ok(w.shots.includes(red)); w.shots = [];
  e = run(w, 0.3, {}); assert.equal(e.filter((q) => q.type === 'throw').length, 1); run(w, 1.5); shot(w, s.x, s.y - 25, 0, 0, 'drill'); e = run(w, DT, { net: true }); assert.ok(e.some((q) => q.type === 'catch' && q.hot));
  for (const p of ['slug', 'bomb', 'mend'] as const) { shot(w, s.x, s.y - 20, 0, 0, p); run(w, DT, { net: true }); } assert.equal(s.held.length, NET.capacity); assert.equal(w.shots.length, 1);
});
test('letting go throws everything in order, a beat apart, at the Eye', () => {
  const w = sky('blink:1', 90); w.castles[0]!.rings = []; w.ship.held = [{ power: 'slug', hot: false }, { power: 'drill', hot: true }, { power: 'split', hot: false }]; run(w, 0.05, { net: true }); const when: number[] = []; const what: string[] = []; const start = w.time;
  run(w, 0.3, {}, () => { for (const q of w.events.splice(0)) if (q.type === 'throw') { when.push(w.time - start); what.push(q.power); assert.ok(Math.abs(turnTo(q.angle, w.ship.angle + Math.PI)) < 0.01); } });
  assert.deepEqual(what, ['slug', 'drill', 'split']); assert.ok(when[0]! < 0.02 && Math.abs(when[2]! - when[0]! - 0.14) < 0.03, when.join()); assert.equal(w.ship.held.length, 0);
});
test('breath runs out, keeps what you carry, and comes back; an empty tap is harmless', () => {
  const w = sky('blink:1', 0); let e = run(w, 1.6, { net: true }); assert.ok(has(e, 'net-close')); assert.ok(!w.ship.net); w.ship.held = [{ power: 'slug', hot: false }]; run(w, 0.5, { net: true }); assert.equal(w.ship.held.length, 1); e = run(w, 0.1); assert.ok(has(e, 'throw')); run(w, 1.3); assert.equal(w.ship.breath, 1); e = run(w, 0.05, { net: true }); e.push(...run(w, 0.3)); assert.deepEqual(e.map((q) => q.type), ['net-open', 'net-close']);
});
function throwAt(power: Power, hot = false, setup: (w: World) => void = () => {}): { w: World; broken: number; cracked: number; e: GameEvent[] } {
  const w = sky('blink:0', 0); const c = w.castles[0]!; setup(w); run(w, 0.02, { net: true }); w.ship.held = [{ power, hot }]; const e = run(w, 1.4, {}); const all = c.rings.flatMap((r) => r.cells); return { w, e, broken: all.filter((q) => q.hp === 0).length, cracked: all.filter((q) => q.hp === 1).length };
}
test('the five powers, thrown', () => {
  assert.equal(throwAt('slug').broken, 1); assert.equal(throwAt('slug', true).broken, 2);
  const split = throwAt('split'); assert.equal(split.broken, 1); assert.equal(split.cracked, 2); assert.equal(throwAt('split', true).broken, 3);
  const drill = throwAt('drill'); assert.equal(drill.broken, 2); assert.ok(drill.e.some((q) => q.type === 'eye-hit' && q.damage === 1));
  const bomb = throwAt('bomb'); assert.ok(bomb.broken >= 3 && bomb.broken <= 5, `${bomb.broken}`); assert.ok(has(bomb.e, 'blast')); assert.ok(throwAt('bomb', true).broken > bomb.broken);
  const mend = throwAt('mend'); assert.equal(mend.broken + mend.cracked, 0); assert.ok(mend.w.castles[0]!.eye.stun > 0);
});
test('the five powers, worn', () => {
  const w = sky('blink:1', 0); const s = w.ship; const put = (power: Power): void => { s.held = [{ power, hot: false }]; run(w, DT, { net: true, wear: true }); assert.equal(s.held.length, 0); };
  put('slug'); assert.equal(hurtShip(w, 't'), false); assert.equal(s.lights, 4); assert.equal(s.worn, undefined); run(w, 0.6);
  put('drill'); run(w, DT); assert.equal(hurtShip(w, 't'), false); assert.equal(s.lights, 4); assert.ok(Math.hypot(s.vx, s.vy) > 800); run(w, 0.6); assert.equal(s.worn, undefined);
  assert.equal(hurtShip(w, 't'), true); assert.equal(s.lights, 3); put('mend'); assert.equal(s.lights, 4);
  const near = shot(w, s.x + 80, s.y, 0, 0); const far = shot(w, s.x + 900, s.y, 0, 0); put('bomb'); assert.ok(!w.shots.includes(near) && w.shots.includes(far));
  put('split'); w.shots = [shot(w, s.x + 36, s.y, 0, 0), shot(w, s.x - 36, s.y, 0, 0, 'slug')]; run(w, 1.2); assert.equal(w.shots.length, 1); assert.equal(w.shots[0]!.power, 'slug');
});
test('hurt: one light, a grace, and what you carried spills where a quick net can have it back', () => {
  const w = sky('blink:1', 0); const s = w.ship; s.held = [{ power: 'slug', hot: false }, { power: 'bomb', hot: false }]; assert.ok(hurtShip(w, 't')); assert.ok(!hurtShip(w, 't')); assert.equal(s.held.length, 0); assert.equal(w.shots.length, 2); assert.ok(w.shots.every((q) => q.life < s.hurt)); run(w, DT, { net: true }); assert.equal(s.held.length, 2);
  s.hurt = 0; s.lights = 1; hurtShip(w, 't'); assert.ok(w.events.some((q) => q.type === 'fall')); assert.equal(s.lights, 0); s.hurt = 0; assert.ok(!hurtShip(w, 't'));
});
test('ten minutes of mashing: never lost, never flung, never frozen', () => {
  const w = sky('left:1', 0); w.castles.forEach((c) => c.rings.forEach((r, n) => { r.speed = n % 2 ? 0.3 : -0.3; })); const r = w.random; const s = w.ship; let i: Intent = idle; let px = s.x; let py = s.y; const powers: Power[] = ['slug', 'split', 'drill', 'bomb', 'mend']; const seen = new Set<string>();
  for (let n = 0; n < 72000; n++) {
    if (r() < 0.05) i = { x: Math.round(r() * 2 - 1), y: Math.round(r() * 2 - 1), net: r() < 0.4, boost: r() < 0.3, wear: r() < 0.1 }; if (i.x && i.y) i = { ...i, x: i.x * K, y: i.y * K }; if (r() < 0.004) shot(w, s.x + 15, s.y, 0, 0, powers[Math.floor(r() * 5)]);
    for (const c of w.castles) for (const q of c.rings) { q.angle += q.speed * DT; if (r() < 0.002) for (const k of q.cells) k.hp = 2; } w.time += DT; updateShip(w, DT, i); updatePowers(w, DT, i); updateThrown(w, DT); i = { ...i, boost: false, wear: false }; for (const e of w.events.splice(0)) seen.add(e.type);
    assert.ok(Number.isFinite(s.x + s.y + s.vx + s.vy + s.face + s.spin + s.breath)); assert.ok(Math.hypot(s.x - px, s.y - py) < 30, `${n}: ${Math.hypot(s.x - px, s.y - py)}`); if (n % 600 === 0) w.shots = w.shots.filter((q) => q.mine); assert.ok(w.shots.length < 60);
    if (Math.hypot(s.x, s.y) > 4200) { s.vx = -s.x / 8; s.vy = -s.y / 8; } s.lights = 4; px = s.x; py = s.y;
  }
  for (const t of ['lane', 'castoff', 'latch', 'boost', 'catch', 'throw', 'wear', 'blast', 'break', 'net-close', 'net-full']) assert.ok(seen.has(t), t);
});
