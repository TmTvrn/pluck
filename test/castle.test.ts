// OWNER: Warden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TAU, rng, turnTo, angleOf } from '../src/types.ts';
import type { Castle } from '../src/types.ts';
import { cellAngle, damageCell, damageEye, guarded, makeCastles, moodOf, stunEye, traceCastle } from '../src/sim/castles.ts';
import { DRONE_R, damageDrone, traceDrones } from '../src/sim/hostiles.ts';
import { WARDENS } from '../src/sim/wardens.ts';
import { Game, STILL, TICK } from '../src/game.ts';
import { Bot, SKILLS, fight } from './bot.ts';
import type { GameEvent, World } from '../src/types.ts';

/** Distance from a point to a solid cell, by plain projection. */
function gap(c: Castle, ri: number, ci: number, x: number, y: number): number {
  const ring = c.rings[ri]!; const half = Math.PI / ring.cells.length; const a = cellAngle(ring, ci); const px = x - c.x; const py = y - c.y; const inner = ring.r - ring.thick / 2; const outer = ring.r + ring.thick / 2; const r = Math.hypot(px, py);
  const seg = (q: number): number => { const ux = Math.sin(q); const uy = -Math.cos(q); const l = Math.max(inner, Math.min(outer, px * ux + py * uy)); return Math.hypot(px - ux * l, py - uy * l); };
  return Math.abs(turnTo(a, angleOf(px, py))) <= half ? Math.max(0, inner - r, r - outer) : Math.min(seg(a - half), seg(a + half));
}
test('a swept circle meets exactly what a fine march meets', () => {
  const random = rng(77); const castles = makeCastles(); let hits = 0; let ends = 0;
  for (let n = 0; n < 3000; n++) {
    const c = castles[Math.floor(random() * castles.length)]!; for (const r of c.rings) { r.angle = random() * TAU; for (const q of r.cells) q.hp = random() < 0.45 ? 2 : 0; }
    const R = c.rings.at(-1)!.r + 30; const radius = 3 + random() * 12; const a = random() * TAU; const r0 = Math.sqrt(random()) * R; const b = random() * TAU; const len = random() < 0.5 ? 6 : 220;
    const x0 = c.x + Math.sin(a) * r0; const y0 = c.y - Math.cos(a) * r0; const dx = Math.sin(b) * len; const dy = -Math.cos(b) * len;
    const free = (x: number, y: number): number => { let d = Math.hypot(x - c.x, y - c.y) - c.eye.r; for (let i = 0; i < c.rings.length; i++) for (let j = 0; j < c.rings[i]!.cells.length; j++) if (c.rings[i]!.cells[j]!.hp > 0) d = Math.min(d, gap(c, i, j, x, y)); return d - radius; };
    if (free(x0, y0) < 1e-3) continue; // starts in contact: covered below
    const hit = traceCastle(c, x0, y0, x0 + dx, y0 + dy, radius); let t = 0; let low = Infinity; while (t < 1) { const d = free(x0 + dx * t, y0 + dy * t); low = Math.min(low, d); if (d < 1e-4) break; t += Math.max(d, 0.01) / len; }
    if (t >= 1) { if (hit) assert.ok(free(x0 + dx * hit.t, y0 + dy * hit.t) < 1e-3, 'phantom hit'); continue; }
    assert.ok(hit, `missed at t=${t}`); hits++;
    assert.ok(Math.abs(hit.t - t) * len < 0.12, `${hit.t} vs ${t} of ${len}`); assert.ok(Math.abs(Math.hypot(hit.nx, hit.ny) - 1) < 1e-6); assert.ok(hit.nx * dx + hit.ny * dy <= 1e-6, 'normal faces the mover');
    if (hit.kind === 'cell' && Math.abs((hit.x - c.x) * hit.nx + (hit.y - c.y) * hit.ny) < 1) ends++;
    // Stepping out along the normal really leaves the surface it names.
    const d = hit.kind === 'eye' ? Math.hypot(hit.x + hit.nx - c.x, hit.y + hit.ny - c.y) - c.eye.r : gap(c, hit.ring, hit.cell, hit.x + hit.nx, hit.y + hit.ny); assert.ok(d > 0.9, `normal leads out: ${d}`);
  }
  assert.ok(hits > 400 && ends > 60, `${hits} hits, ${ends} on end faces`);
});
test('touching while leaving is not a hit, and buried always is', () => {
  const c = makeCastles()[0]!; const r = c.rings.at(-1)!; const edge = r.r + r.thick / 2 + 5;
  assert.equal(traceCastle(c, c.x, c.y - edge + 0.5, c.x, c.y - edge - 5, 5), undefined);
  assert.equal(traceCastle(c, c.x, c.y - edge + 0.5, c.x, c.y - edge + 5, 5)?.t, 0);
  assert.equal(traceCastle(c, c.x, c.y - r.r, c.x, c.y - r.r - 5, 5)?.kind, 'cell');
  c.shutAt = 1; assert.equal(traceCastle(c, c.x, c.y - r.r, c.x, c.y, 5), undefined);
});

// ---- The fights -----------------------------------------------------------------------------
const OTHERS = ['blink', 'left', 'right', 'squint', 'sleepless'];
/** The ship set down on a castle's outer groove, every light on, all country open. */
function at(id: string, angle = Math.PI): { game: Game; w: World; c: Castle; run(seconds: number, each?: (e: GameEvent[]) => void): GameEvent[] } {
  const game = new Game({ shut: id === 'great' ? OTHERS : id === 'blink' ? [] : ['blink'], scraps: [] }); const w = game.w; game.start(); const c = w.castles.find((q) => q.id === id)!; const g = w.grooves.filter((q) => q.castle === id).at(-1)!;
  Object.assign(w.ship, { mode: 'groove', groove: g.id, angle, x: g.x + Math.sin(angle) * g.r, y: g.y - Math.cos(angle) * g.r });
  return { game, w, c, run(seconds, each) { const all: GameEvent[] = []; for (let t = 0; t < seconds; t += TICK) { game.tick(STILL); const e = game.drain(); each?.(e); all.push(...e); } return all; } };
}
const immortal = (w: World) => (): void => { w.ship.hurt = 1; };
test('a castle sleeps until you come, wakes once, and says so once', () => {
  const { w, run } = at('blink'); assert.equal(run(0.1).filter((e) => e.type === 'wake').length, 1); const far = w.castles.find((c) => c.id === 'squint')!; assert.equal(far.awake, false);
  const c = w.castles[0]!; damageCell(w, c, 1, 3, 2); Object.assign(w.ship, { mode: 'flight', groove: undefined, x: 0, y: 800, vx: 0, vy: 0 }); for (let i = 0; i < 9; i++) { w.ship.x = 0; w.ship.y = 1000; w.ship.vx = w.ship.vy = 0; run(1); }
  assert.equal(c.awake, false); assert.equal(c.rings[1]!.cells[3]!.hp, 0, 'keeps its wounds');
});
test('every power is telegraphed, and there is always something to catch', () => {
  for (const spec of WARDENS) {
    const { w, c, run } = at(spec.id); const last = new Map<string, number>(); let fired = 0; let gap = 0; let quiet = 0;
    // Break every cell that holds anything, for good.
    for (const wall of [true, false]) {
      if (!wall) for (const r of c.rings) for (const q of r.cells) if (q.power) { q.hp = 0; q.at = 1e9; }
      const n = fired; gap = quiet = 0;
      run(24, (es) => { immortal(w)(); gap += TICK; for (const e of es) { if (e.type === 'charge' && e.castle === c.id && e.power) last.set(e.castle, w.time); if (e.type === 'fire' && e.castle === c.id) { fired++; quiet = Math.max(quiet, gap); gap = 0; if (wall) assert.ok(w.time - (last.get(e.castle) ?? w.time) > 0.45, `${spec.id} fired without a swell`); } } });
      assert.ok(fired - n >= 5, `${spec.id} fired ${fired - n}`); assert.ok(quiet < 8, `${spec.id} went ${quiet.toFixed(1)} s without a gift`);
    }
  }
});
test('red is always aimed, locked and only then fired; Blink never aims until it is angry', () => {
  for (const spec of WARDENS) {
    const { w, c, run } = at(spec.id); let aim = -9; let lock = -9; let n = 0;
    for (let k = 0; k < spec.moods.length; k++) {
      c.eye.phase = k; c.eye.hp = spec.moods[k]!.hp;
      const es = run(16, (list) => { immortal(w)(); for (const e of list) if ('castle' in e && e.castle === c.id) { if (e.type === 'aim') aim = w.time; else if (e.type === 'lock') { assert.ok(w.time - aim > 0.3); lock = w.time; } else if (e.type === 'snipe') { n++; assert.ok(w.time - lock >= 0.28 && w.time - lock < 0.7, `${spec.id} ${w.time - lock}`); assert.ok(w.time - aim >= 0.75); } } });
      if (spec.id === 'blink' && k === 0) assert.ok(!es.some((e) => e.type === 'aim' && e.castle === 'blink'));
    }
    assert.ok(n >= 2, `${spec.id} fired ${n}`);
  }
});
test('counter-shots double, stun and spoil the shot; a shut lid keeps everything out', () => {
  const { w, c, run } = at('squint'); run(1.6, immortal(w)); assert.ok(guarded(c)); damageEye(w, c, 1, c.x, c.y); assert.equal(c.eye.hp, c.eye.maxHp); let waited = 0;
  while (!c.eye.aim && waited < 3) { run(TICK, immortal(w)); waited += TICK; } assert.ok(waited < 1.2, 'a knock makes him look');
  w.events = []; damageEye(w, c, 1, c.x, c.y); assert.equal(c.eye.hp, c.eye.maxHp - 2); assert.ok(!c.eye.aim && c.eye.stun > 1); const hit = w.events.find((e) => e.type === 'eye-hit'); assert.ok(hit && hit.type === 'eye-hit' && hit.counter);
  assert.ok(!guarded(c)); assert.ok(!run(1.5, immortal(w)).some((e) => (e.type === 'snipe' || e.type === 'fire') && e.castle === 'squint'));
  stunEye(w, c, 2); assert.ok(c.eye.stun >= 2);
});
test('a wounded castle folds part of its wall back, and a shut one can hurt nobody', () => {
  const { w, c, run } = at('sleepless'); run(1.6, immortal(w)); for (const r of c.rings) for (let i = 0; i < r.cells.length; i++) damageCell(w, c, c.rings.indexOf(r), i, 2);
  c.eye.hp = 8; damageEye(w, c, 1, c.x, c.y); assert.equal(c.eye.phase, 1); assert.ok(run(3, immortal(w)).filter((e) => e.type === 'regrow').length >= 6);
  run(20, immortal(w)); assert.ok(w.drones.some((d) => d.home === c.id)); damageEye(w, c, 99, c.x, c.y); assert.ok(c.shutAt !== undefined); run(TICK); assert.ok(!w.drones.some((d) => d.home === c.id)); assert.ok(!w.shots.some((s) => !s.mine && s.from === c.id)); assert.equal(c.eye.mood, 'shut');
  const lights = w.ship.lights; w.ship.hurt = 0; assert.ok(!run(6).some((e) => 'castle' in e && e.castle === c.id)); assert.equal(w.ship.lights, lights);
});
test('siblings: one covers the other, and grieves for it', () => {
  const { w, c, run } = at('left', -Math.PI / 2); const right = w.castles.find((q) => q.id === 'right')!; const es = run(14, immortal(w)); assert.ok(right.awake); assert.ok(es.some((e) => e.type === 'snipe' && e.castle === 'right'));
  const before = Math.abs(right.rings[0]!.speed); damageEye(w, c, 99, c.x, c.y); const after = run(2, immortal(w)); assert.ok(!after.some((e) => (e.type === 'aim' || e.type === 'charge') && e.castle === 'right'), 'a moment of silence'); run(3, immortal(w)); assert.ok(Math.abs(right.rings[0]!.speed) > before * 1.2);
});
test('sitting still brings a blob; moving does not', () => {
  const { w, run } = at('squint'); let out = 0; run(12, (e) => { immortal(w)(); out += e.filter((q) => q.type === 'drone-out' && q.kind === 'blob').length; }); assert.ok(out >= 1);
  const d = w.drones.find((q) => q.kind === 'blob'); if (d) { const t = traceDrones(w, d.x - 60, d.y, d.x, d.y, 5); assert.equal(t?.drone, d); assert.ok(Math.abs(t.t * 60 - (60 - 5 - DRONE_R.blob)) < 0.01); damageDrone(w, d, 5); assert.equal(d.hp, 0); }
  const q = at('squint'); let still = 0; for (let t = 0; t < 12; t += TICK) { immortal(q.w)(); q.game.tick({ ...STILL, x: 1, y: 0 }); if (Math.floor(t * 2) % 2) q.game.tick(STILL); still += q.game.drain().filter((e) => e.type === 'drone-out' && e.kind === 'blob').length; } assert.equal(still, 0);
});
test('no fight can stick: a tireless player shuts every castle', () => {
  for (const spec of WARDENS) {
    const { game, w, c } = at(spec.id); const bot = new Bot(SKILLS[1]!, 5); let t = 0; for (; t < 420 && c.shutAt === undefined; t += TICK) { w.ship.hurt = Math.max(w.ship.hurt, 0.1); game.tick(bot.intent(w)); game.drain(); }
    assert.ok(c.shutAt !== undefined, `${spec.id} still open after ${t.toFixed(0)} s at ${c.eye.hp} hp, phase ${c.eye.phase}`);
  }
});
test('a long, clumsy life leaves no NaN and nothing piling up', () => {
  const random = rng(9);
  for (const id of ['left', 'sleepless', 'great']) {
    const { game, w } = at(id); let i = { ...STILL };
    for (let n = 0; n < 90 / TICK; n++) {
      if (n % 24 === 0) i = { x: Math.round(random() * 2 - 1), y: Math.round(random() * 2 - 1), net: random() < 0.5, boost: random() < 0.1, wear: random() < 0.05 };
      game.tick(i); if (n % 120) continue; game.drain(); assert.ok(w.shots.length < 120 && w.drones.length < 30, `${w.shots.length} shots, ${w.drones.length} drones`);
      for (const q of [...w.shots, ...w.drones, w.ship]) assert.ok(Number.isFinite(q.x + q.y + q.vx + q.vy)); for (const c of w.castles) { assert.ok(Number.isFinite(c.eye.gaze + c.eye.lid + c.eye.hp)); assert.ok(moodOf(c)); for (const r of c.rings) { assert.ok(Number.isFinite(r.angle + r.speed)); for (const q of r.cells) assert.ok(q.hp >= 0 && q.hp <= q.maxHp && q.charge >= 0 && q.charge <= 1); } }
    }
  }
});
test('the same hands make the same fight', () => { assert.deepEqual(fight(['blink'], SKILLS[2]!, 3), fight(['blink'], SKILLS[2]!, 3)); });
