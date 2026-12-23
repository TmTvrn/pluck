import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, TUNE, speedOf } from '../src/sim.ts';
import type { GameEvent, Intent } from '../src/sim.ts';
import { HIGH, LOW, MID, MOVEMENTS, encore, euclid, rng } from '../src/score.ts';
import { run } from './bot.ts';

const still: Intent = { x: 0, y: 0, hold: false };
const wait = (g: Game, seconds: number, intent: Intent = still): GameEvent[] => { const all: GameEvent[] = []; for (let t = 0; t < seconds; t += TUNE.tick) { g.update(TUNE.tick, intent); all.push(...g.drain()); } return all; };
/** A game with an empty sky and the moth parked at an angle. */
function parked(angle = 0): Game { const g = new Game(); g.start(1); g.calmUntil = 1e9; g.moth.x = Math.sin(angle) * 236; g.moth.y = -Math.cos(angle) * 236; g.update(TUNE.tick, still); g.drain(); return g; }
const note = (g: Game, r: number, angle = 0, voice: 0 | 1 | 2 = MID): void => { g.notes.push({ id: 1, voice, pitch: 60, angle, r, speed: speedOf(voice) }); };

test('euclid spreads the right number of windows', () => { for (const n of [12, 16]) for (let k = 1; k < 9; k++) assert.equal(euclid(k, n, 3).filter(Boolean).length, k); });
test('every movement lights exactly the windows it promises', () => { for (let i = 0; i < 12; i++) { const g = new Game(); g.start(i); assert.equal(g.litLeft, g.litTotal); assert.ok(g.litTotal > 0); } });
test('the three voices meet at the garden path', () => { for (const v of [LOW, MID, HIGH] as const) assert.ok(Math.abs(TUNE.wall[v]! + speedOf(v) * TUNE.chordTime - TUNE.chordRadius) < 1e-9); });

test('a note strikes folded wings and is caught by open ones', () => {
  const a = parked(); note(a, 200); wait(a, 0.4); assert.equal(a.lights, TUNE.lights - 1);
  const b = parked(); note(b, 200); wait(b, 0.4, { ...still, hold: true }); assert.equal(b.lights, TUNE.lights); assert.equal(b.held.length, 1);
});
test('opening late is clean, opening early is not', () => {
  const late = parked(); note(late, 190); wait(late, 0.1, { ...still, hold: true }); assert.equal(late.held[0]?.clean, true);
  const early = parked(); note(early, 150); wait(early, 0.5, { ...still, hold: true }); assert.equal(early.held[0]?.clean, false);
});
test('nobody is hurt before their first catch', () => { const g = new Game(); g.start(0); g.calmUntil = 1e9; g.moth.x = 0; g.moth.y = -236; note(g, 200); const e = wait(g, 0.4); assert.equal(g.lights, TUNE.lights); assert.ok(e.some((x) => x.type === 'brush')); });
test('only three can be carried', () => { const g = parked(); for (let i = 0; i < 4; i++) note(g, 205); wait(g, 0.2, { ...still, hold: true }); assert.equal(g.lights, TUNE.lights - 1); });
test('power is spent one wall at a time, and passes through gaps', () => {
  const g = parked(); g.held = [{ voice: 0, pitch: 40, clean: true }]; g.open = true; wait(g, 0.4);
  assert.deepEqual(g.walls.map((w) => w.panes.filter((p) => !p.up).length), [1, 1, 0]);
});
test('wings run out of breath, so they cannot simply be held open', () => { const g = parked(); wait(g, 1.3, { ...still, hold: true }); assert.equal(g.open, false); wait(g, 1, { ...still, hold: true }); assert.equal(g.open, false); });
test('a silent castle drops its walls and sings its coda', () => {
  const g = parked(); for (const w of g.walls) w.panes.forEach((p, i) => { if (p.pitch >= 0) p.up = false; void i; });
  g.walls[1]!.panes[0] = { up: true, pitch: 60, born: 0 }; g.walls[0]!.panes[0]!.up = false; g.held = [{ voice: 0, pitch: 40, clean: false }]; g.open = true;
  const e = wait(g, 0.4); assert.ok(g.coda && e.some((x) => x.type === 'coda')); assert.ok(g.walls.every((w) => w.panes.every((p) => !p.up)));
});
test('sound cues come before the notes they announce, one for one', () => {
  const g = new Game(); g.start(1); g.lights = 99; const e = wait(g, 12); let cues = 0; let plucks = 0;
  for (const x of e) { if (x.type === 'cue') { cues++; assert.ok(cues > plucks); } if (x.type === 'pluck') plucks++; } assert.ok(plucks > 20 && cues - plucks <= 3);
});
test('a careful player can finish every movement', () => { for (let i = 0; i < 9; i++) { const won = [1, 2, 3, 4].filter((s) => run(i, { react: 0.05, slop: 0.05 }, s, 200).won).length; assert.ok(won >= 3, `movement ${i + 1}: ${won}/4`); } });
test('mashing at random never breaks the rules', () => {
  for (let seed = 1; seed < 6; seed++) { const r = rng(seed); const g = new Game(); g.start(seed - 1); let i: Intent = still;
    for (let t = 0; t < 24000; t++) { if (t % 20 === 0) i = { x: r() * 2 - 1, y: r() * 2 - 1, hold: r() < 0.5 }; g.update(TUNE.tick, i); g.drain();
      const d = Math.hypot(g.moth.x, g.moth.y); assert.ok(d >= TUNE.near - 0.01 && d <= TUNE.far + 0.01); assert.ok(g.held.length <= 3 && g.notes.length < 60 && g.bolts.length < 6);
      if (g.state === 'wake') g.retry(); else if (g.state !== 'play') g.start(g.index + 1); } }
});
test('an answer in its own colour costs nothing', () => {
  const g = parked(); g.walls[0]!.panes[0] = { up: true, pitch: 40, born: 0 }; g.walls[1]!.panes[0] = { up: true, pitch: -1, born: 0 };
  g.held = [{ voice: 0, pitch: 40, clean: false }]; g.open = true; const e = wait(g, 0.4);
  assert.deepEqual(g.walls.map((w) => w.panes[0]!.up), [false, false, true]); assert.ok(e.some((x) => x.type === 'answer' && x.rang));
});
test('a tap darts, and a dart slips through', () => {
  const g = parked(); wait(g, 0.3, { x: 1, y: 0, hold: false }); wait(g, 0.05, { x: 1, y: 0, hold: true }); const e = wait(g, 0.1, { x: 1, y: 0, hold: false });
  assert.ok(e.some((x) => x.type === 'dart')); assert.ok(Math.hypot(g.moth.vx, g.moth.vy) > TUNE.moth.speed * 1.3);
});
test('Z darts at once and keeps what is held; X never darts by accident', () => {
  const g = parked(); g.open = true; g.held = [{ voice: 0, pitch: 40, clean: false }]; g.update(TUNE.tick, { x: 1, y: 0, hold: true, dart: true }); assert.ok(g.dart > 0); assert.equal(g.held.length, 1);
  const s = parked(); s.update(TUNE.tick, { x: 0, y: 0, hold: false, dart: true }); assert.equal(s.dart, 0, 'needs a direction');
  const x = parked(); wait(x, 0.3, { x: 1, y: 0, hold: false }); wait(x, 0.05, { x: 1, y: 0, hold: true, noTap: true }); wait(x, 0.02, { x: 1, y: 0, hold: false, noTap: true }); assert.equal(x.dart, 0);
});
test('C turns a full chord into a light, and only when one is missing', () => {
  const full = (lights: number, n: number): Game => { const g = parked(); g.lights = lights; g.open = true; g.held = Array.from({ length: n }, () => ({ voice: 0 as const, pitch: 40, clean: false })); g.update(TUNE.tick, { ...still, hold: true, mend: true }); return g; };
  const m = full(2, 3); assert.equal(m.lights, 3); assert.equal(m.held.length, 0); assert.equal(m.bolts.length, 0);
  assert.equal(full(2, 2).lights, 2); assert.equal(full(TUNE.lights, 3).held.length, 3);
});
test('the bat finds folded wings and loses open ones', () => {
  const swoop = (open: boolean): Game => { const g = new Game(); g.start(3); g.calmUntil = 1e9; for (let t = 0; t < 12 * 120; t++) { const near = g.bat && Math.hypot(g.bat.x - g.moth.x, g.bat.y - g.moth.y) < 260 && g.bat.mode === 'swoop'; g.update(TUNE.tick, { x: 0, y: 0, hold: open && Boolean(near) }); if (g.bat && g.bat.t > 10) break; } return g; };
  assert.equal(swoop(false).lights, TUNE.lights - 1); assert.equal(swoop(true).lights, TUNE.lights);
});
test('walls that change their minds never jump', () => { const g = new Game(); g.start(4); for (const w of g.walls) for (let s = 1; s < 400; s++) assert.ok(Math.abs(g.rotation(w, s) - g.rotation(w, s - 1)) <= 1); });
test('encores are endless and the finale is not', () => { assert.equal(MOVEMENTS.length, 5); for (let i = 0; i < 40; i++) assert.ok(encore(i).beat >= 0.17); });
