import assert from 'node:assert/strict';
import test from 'node:test';
import { Game, STILL, TICK } from '../src/game.ts';
import { ENDING, LONGEST, allLines } from '../src/sim/story.ts';
import { LANDS, SCRAPS, SPOOLS } from '../src/sim/places.ts';
import { makeCamera, updateCamera } from '../src/camera.ts';
import { FALLEN, UNFOLDING, makeWorld, nextCastle, progressOf } from '../src/sim/world.ts';
import { makeShip } from '../src/sim/ship.ts';
import type { GameEvent, Groove, Intent, World } from '../src/types.ts';
import { TAU, at } from '../src/types.ts';

const ALL = ['blink', 'left', 'right', 'squint', 'sleepless', 'great'];
const start = (shut: string[] = [], scraps: string[] = []): Game => { const g = new Game({ shut, scraps }); g.start(); g.w.castles.forEach((c) => { c.awake = false; }); return g; };
/** Arrows as a player would hold them: eight ways only. */
const keys = (x: number, y: number): Intent => { const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)) * Math.PI / 4; const q = (v: number): number => Math.abs(v) < 0.01 ? 0 : v; return { ...STILL, x: q(Math.cos(a)), y: q(Math.sin(a)) }; };
const run = (g: Game, seconds: number, i: (w: World) => Intent, each?: (w: World, e: GameEvent[]) => boolean | void): void => { for (let t = 0; t < seconds; t += TICK) { g.tick(i(g.w)); if (each?.(g.w, g.drain())) return; } };
const placeOn = (g: Game, q: Groove, angle: number, dir: number): void => { g.w.ship = makeShip(q, angle); g.w.ship.spin = dir * 340 / q.r; g.w.ship.hurt = 99; };

/** Can a rider on `a` let go once, hold the arrows toward `b`, and land? */
function sling(g: Game, a: Groove, b: Groove): boolean {
  for (let n = 0; n < 32; n++) for (const dir of [1, -1]) {
    placeOn(g, a, n * TAU / 32, dir); g.w.debris = []; g.drain(); let landed = '';
    const out = at({ x: 0, y: 0 }, g.w.ship.angle, 1); let t = 0;
    run(g, 2.6, (w) => { t += TICK; return t < 0.04 ? STILL : t < 0.12 && w.ship.mode === 'groove' ? keys(out.x, out.y) : keys(b.x - w.ship.x, b.y - w.ship.y); }, (_, es) => { for (const e of es) if (e.type === 'latch') { landed = e.groove; return true; } });
    if (landed === b.id || (b.castle && landed.startsWith(`${b.castle}:`))) return true;
  }
  return false;
}

test('the road: every spool can be left for two others, and all open country joins up', () => {
  const g = start(ALL); const nodes = g.w.grooves.filter((q) => !q.castle || q.lane === Math.max(...g.w.grooves.filter((p) => p.castle === q.castle).map((p) => p.lane)));
  const link = new Map<string, Set<string>>(nodes.map((q) => [q.id, new Set()]));
  for (const a of nodes) for (const b of nodes) if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r < 560 && (link.get(b.id)!.has(a.id) || sling(g, a, b))) link.get(a.id)!.add(b.id);
  for (const a of nodes) assert.ok(link.get(a.id)!.size >= 2, `${a.id} is a dead end: ${[...link.get(a.id)!]}`);
  // Before the Crease opens, and with only one of the outer regions in the mix, the harbor must still reach it.
  for (const lands of [['harbor'], ['harbor', 'twins'], ['harbor', 'belt'], ['harbor', 'loom'], LANDS.map((l) => l.id)]) {
    const inside = new Set(nodes.filter((q) => lands.includes(q.castle ? g.w.castles.find((c) => c.id === q.castle)!.region : SPOOLS.find((s) => s.id === q.id)!.region)).map((q) => q.id));
    const seen = new Set(['blink:1']); for (const id of seen) for (const n of link.get(id)!) if (inside.has(n)) seen.add(n);
    assert.equal(seen.size, inside.size, `${lands}: cut off ${[...inside].filter((i) => !seen.has(i))}`);
  }
});

test('folded country turns you back and never holds you', () => {
  for (const l of LANDS.filter((q) => q.id !== 'harbor')) for (let n = 0; n < 10; n++) {
    const g = start(); const w = g.w; const a = Math.atan2(l.y, l.x) + (n - 4.5) * 0.14; Object.assign(w.ship, { mode: 'flight', groove: undefined, x: Math.cos(a) * 700, y: Math.sin(a) * 700, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, hurt: 99 });
    let inside = 0; run(g, 5, (q) => ({ ...keys(l.x - q.ship.x, l.y - q.ship.y), boost: true }), (q) => { q.ship.hurt = 9; q.regions.forEach((r) => { if (r.open === 0) inside = Math.max(inside, r.r - Math.hypot(q.ship.x - r.x, q.ship.y - r.y)); }); });
    assert.ok(inside <= 1, `${l.id}: ${inside} deep`);
    run(g, 5, (q) => keys(-q.ship.x, -q.ship.y), (q) => { q.ship.hurt = 9; return q.ship.mode === 'groove' || Math.hypot(q.ship.x, q.ship.y) < 900; }); assert.ok(w.ship.mode === 'groove' ? w.ship.groove!.startsWith('harbor') || w.ship.groove!.startsWith('blink') : Math.hypot(w.ship.x, w.ship.y) < 901, `${l.id}: could not get home`);
  }
});

test('the world edge bends flight home', () => {
  for (let n = 0; n < 16; n++) {
    const g = start(ALL); const w = g.w; const a = n / 16 * TAU; Object.assign(w.ship, { mode: 'flight', groove: undefined, x: 0, y: -300, vx: 0, vy: 0 }); let far = 0;
    run(g, 16, () => keys(Math.cos(a), Math.sin(a)), (q) => { q.ship.hurt = 9; far = Math.max(far, Math.min(...q.regions.map((r) => Math.hypot(q.ship.x - r.x, q.ship.y - r.y) - r.r))); assert.ok(Number.isFinite(q.ship.x)); });
    assert.ok(far < 900, `went ${far} past the edge`);
  }
});

test('regions open in order', () => {
  const g = start(); const w = g.w; const open = (): string => w.regions.filter((r) => r.open === 1).map((r) => r.id).join();
  const shut = (id: string): GameEvent[] => { const c = w.castles.find((q) => q.id === id)!; c.shutAt = w.time; w.events.push({ type: 'shut', castle: id }); const es: GameEvent[] = []; run(g, 3 + UNFOLDING, () => STILL, (_, e) => { es.push(...e); }); return es; };
  assert.equal(open(), 'harbor'); assert.ok(w.grooves.every((q) => /^(blink|harbor)/.test(q.id)), 'folded country has no grooves'); const es = shut('blink'); assert.equal(open(), 'harbor,twins,belt,loom'); assert.equal(es.filter((e) => e.type === 'unfold').length, 3); assert.equal(w.phase, 'play');
  shut('left'); assert.equal(w.regions[1]!.done, false); shut('right'); shut('squint'); assert.equal(open(), 'harbor,twins,belt,loom'); shut('sleepless'); assert.equal(open(), 'harbor,twins,belt,loom,center'); assert.equal(nextCastle(w)!.id, 'great');
  assert.ok(shut('great').some((e) => e.type === 'ending')); assert.equal(w.phase, 'ending');
});

test('a fall costs a moment: back on safe paper, lit, with the fight half remembered', () => {
  for (const id of ['blink', 'squint', 'great']) for (let n = 0; n < 8; n++) {
    const g = start(id === 'blink' ? [] : ALL.filter((q) => q !== id)); const w = g.w; const c = w.castles.find((q) => q.id === id)!; const groove = w.grooves.find((q) => q.id === `${id}:0`)!;
    placeOn(g, groove, n, 1); c.awake = true; c.eye.hp = 2; c.rings.forEach((r) => r.cells.forEach((q) => { q.hp = 0; })); const home = w.grooves.find((q) => q.id === w.checkpoint)!;
    for (let k = 0; k < 20; k++) w.shots.push({ id: w.nextId++, ...at(home, k * 0.3, home.r), vx: 0, vy: 0, r: 9, mine: false, hot: false, strength: 1, age: 0, life: 99 });
    w.ship.lights = 0; w.ship.hurt = 1; run(g, FALLEN + 0.02, () => STILL);
    const s = w.ship; assert.equal(w.phase, 'play'); assert.equal(s.lights, s.maxLights); assert.ok(s.hurt > 1.5); assert.equal(s.groove, home.id); assert.ok(c.eye.hp >= 3 && c.eye.hp < c.eye.maxHp);
    for (const k of w.castles) if (k.shutAt === undefined) assert.ok(Math.hypot(s.x - k.x, s.y - k.y) > k.rings[k.rings.length - 1]!.r + 24, 'inside a wall');
    for (const q of w.shots) assert.ok(q.mine || Math.hypot(q.x - s.x, q.y - s.y) > 40, 'inside a shot');
  }
});

test('an Eye that shuts gives back the light it held', () => {
  const g = start(['blink']); const w = g.w; w.ship.lights = 1; const shut = (id: string): void => { w.castles.find((c) => c.id === id)!.shutAt = w.time; w.events.push({ type: 'shut', castle: id }); g.tick(STILL); };
  shut('left'); assert.equal(w.ship.lights, 2); shut('right'); assert.equal(w.ship.lights, w.ship.maxLights);
});

test('progress survives a round trip', () => {
  const p = { shut: ['blink', 'squint'], scraps: ['s1', 's2', 's3', 's7'], at: 'belt:road3', time: 321 }; const w = makeWorld(p); assert.deepEqual(progressOf(w), p); assert.deepEqual(progressOf(makeWorld(JSON.parse(JSON.stringify(progressOf(w))) as typeof p)), p);
  assert.equal(w.ship.maxLights, 5); assert.equal(w.ship.groove, 'belt:road3'); assert.equal(w.here, 'belt'); assert.equal(w.regions.find((r) => r.id === 'belt')!.done, true); assert.equal(w.regions.find((r) => r.id === 'center')!.open, 0);
  assert.equal(makeWorld({ shut: [], scraps: [], at: 'belt:road3' }).ship.groove, 'blink:1', 'a checkpoint in folded country is ignored');
});

test('scraps: found once, every fourth is a light', () => {
  const g = start(ALL); const w = g.w; w.debris = []; let lights = 0; SCRAPS.forEach((s) => { Object.assign(w.ship, { mode: 'flight', groove: undefined, x: s.x, y: s.y, vx: 0, vy: 0 }); w.ship.lights = 1; run(g, 0.05, () => STILL, (_, e) => { lights += e.filter((q) => q.type === 'scrap').length; }); });
  assert.equal(lights, 12); assert.equal(w.ship.maxLights, 7); for (const s of SCRAPS) for (const q of w.grooves) assert.ok(Math.hypot(s.x - q.x, s.y - q.y) - q.r > 40, `${s.id} lies on ${q.id}`);
});

test('nobody talks for long, and nobody repeats themselves', () => {
  for (const l of [...allLines(), ...ENDING]) { assert.ok(l.length > 0 && l.length <= 74, l); assert.ok(l.split(/\s+/).length <= LONGEST + (ENDING.includes(l as never) ? 3 : 0), l); }
  assert.equal(new Set(allLines()).size, allLines().filter((l) => l !== 'Oh.' && l !== 'I keep leaving room for him.').length + 2);
  const g = start(); const said: { at: number; line: string }[] = []; run(g, 90, (w) => keys(Math.cos(w.time), Math.sin(w.time)), (w, es) => { w.ship.hurt = 9; for (const e of es) if (e.type === 'say') said.push({ at: w.time, line: e.line }); });
  assert.equal(new Set(said.map((s) => s.line)).size, said.length); for (let i = 1; i < said.length; i++) assert.ok(said[i]!.at - said[i - 1]!.at > 1.4);
});

test('the camera never loses the ship and never lurches', () => {
  const half = { x: 581.8, y: 400 }; // 1280 by 800 at zoom 1, as view.ts scales it, less a little
  for (const seed of [1, 2, 3]) {
    const g = start(ALL); const w = g.w; const c = makeCamera(w); let turn = seed * 40; let last = { x: c.x, y: c.y, z: c.zoom }; let worst = 0; let pace = 0; let zooming = 0; let t = 0; let steer = keys(0, -1);
    run(g, 60, (q) => { turn--; if (turn <= 0) { turn = 60 + q.random() * 160; steer = { ...keys(q.random() - 0.5, q.random() - 0.5), boost: q.random() < 0.5 }; } else steer = { ...steer, boost: false }; return steer; }, (q, es) => {
      q.ship.hurt = 9; updateCamera(c, q, es, TICK); t += TICK; if (t < 1) { last = { x: c.x, y: c.y, z: c.zoom }; return; }
      worst = Math.max(worst, Math.abs(q.ship.x - c.x) * c.zoom / half.x, Math.abs(q.ship.y - c.y) * c.zoom / half.y); pace = Math.max(pace, Math.hypot(c.x - last.x, c.y - last.y) / TICK * c.zoom); zooming = Math.max(zooming, Math.abs(Math.log(c.zoom / last.z)) / TICK); last = { x: c.x, y: c.y, z: c.zoom };
    });
    assert.ok(worst < 0.86, `ship at ${worst} of the way to the edge`); assert.ok(pace < 1100, `camera at ${pace}`); assert.ok(zooming < 1, `zoom at ${zooming}`);
  }
});
