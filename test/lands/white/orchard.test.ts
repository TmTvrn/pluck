import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GROOVES, START, outside, tintAt } from '../../../src/engine/model/index.ts';
import { enter, Game, TICK } from '../../../src/engine/sim/index.ts';
import { hitFoe, updateFoes } from '../../../src/engine/sim/foes.ts';
import { paintAt, updatePaint } from '../../../src/engine/sim/paint.ts';
import { WHITE } from '../../../src/lands/white/sim/index.ts';

enter(WHITE);

test('the orchard takes a top from the old fork to meadow with room to steer', () => {
  const points = [
    [-200, 2330],
    [-470, 2260],
    [-1080, 1940],
    [-1030, 1240],
    [-960, 1080],
  ] as const;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1]!;
    const [u, v] = points[i]!;
    for (let n = 0; n <= 100; n++)
      assert.ok(outside(x + ((u - x) * n) / 100, y + ((v - y) * n) / 100) < -100);
  }
});

test('the courier runs through the pass and repays pursuit with a full bank of colour', () => {
  const game = new Game(7, WHITE);
  game.start();
  const w = game.world;
  const courier = w.foes.find((f) => f.id === -109)!;
  w.foes = [courier];
  Object.assign(w.top, { x: -880, y: 1990 });
  for (let i = 0; i < 300; i++) {
    updateFoes(w, TICK);
    assert.ok(outside(courier.x, courier.y) <= -courier.r + 0.1);
    assert.equal(courier.mood, 'idle');
  }
  assert.ok(courier.y < 1380);
  assert.equal(paintAt(w.paint, courier.x - 425, courier.y), 0);
  hitFoe(w, courier, courier.life);
  assert.ok(paintAt(w.paint, courier.x - 425, courier.y) > 0.5);
});

test('green draws a distant blade back after the skid while red never grants gold spin', () => {
  const game = new Game(7, WHITE);
  game.start();
  const w = game.world;
  w.foes.length = w.stalks.length = 0;
  w.paint.amount.fill(1);
  Object.assign(w.top, { x: 400, y: 960 });
  w.loose.push({ id: 999, x: 640, y: 960, vx: 0, vy: 0, turn: 0, age: 0.5 });
  updatePaint(w, TICK);
  assert.equal(w.loose[0]!.vx, 0);
  w.loose[0]!.age = 1;
  updatePaint(w, TICK);
  assert.ok(w.loose[0]!.vx < 0);
  Object.assign(w.top, { x: -200, y: 2250, spin: 0.5 });
  updatePaint(w, TICK);
  assert.equal(w.top.spin, 0.5);
});

test('break the courier beside the twin ribs to recover blades, but not back at its home', () => {
  for (const nearRibs of [true, false]) {
    const game = new Game(7, WHITE);
    game.start();
    const w = game.world;
    const courier = w.foes.find((f) => f.id === -109)!;
    if (nearRibs) courier.y = 1730;
    w.top.spin = 0;
    w.top.blades[4] = false;
    w.loose.push({ id: 999, x: 640, y: 960, vx: 0, vy: 0, turn: 0, age: 0.5 });
    hitFoe(w, courier, courier.life);
    assert.equal(w.top.blades.every(Boolean), nearRibs);
    assert.equal(w.top.spin === 1, nearRibs);
    assert.equal(w.loose.length, nearRibs ? 0 : 1);
    assert.equal(w.events.filter((e) => e.type === 'blade-back').length, nearRibs ? 1 : 0);
  }
});

test('three open hollows have distinct countries, defended grooves and a winding route from the new shore', () => {
  const { world } = new Game(7, WHITE);
  const hollows = GROOVES.filter((g) => g.y > 3000);
  assert.deepEqual(
    hollows.map((g) => Math.round(tintAt(g.x, g.y))),
    [0, 1, 2],
  );
  for (const g of hollows) {
    const guards = world.foes.filter((f) => Math.hypot(f.x - g.x, f.y - g.y) < 800);
    assert.ok(guards.some((f) => f.kind === 'pod') && guards.some((f) => f.kind === 'rival'));
    for (let i = 0; i < 64; i++) {
      const a = (i * Math.PI) / 32;
      assert.ok(outside(g.x + g.r * Math.cos(a), g.y + g.r * Math.sin(a)) < -120);
    }
  }
  assert.ok(outside(START.x, 6500) > 0);
  const route = [
    START,
    { x: 180, y: 7470 },
    { x: -398, y: 6500 },
    { x: 465, y: 5430 },
    { x: 590, y: 4530 },
    { x: -370, y: 3540 },
    { x: -310, y: 2860 },
    { x: 180, y: 2280 },
  ];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1]!,
      b = route[i]!;
    for (let n = 0; n <= 50; n++)
      assert.ok(outside(a.x + ((b.x - a.x) * n) / 50, a.y + ((b.y - a.y) * n) / 50) < -80);
  }
  for (const f of [...world.foes, ...world.stalks]) assert.ok(outside(f.x, f.y) < -30);
});
