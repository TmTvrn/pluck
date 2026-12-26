import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outside } from '../../src/engine/model/index.ts';
import { DROPS, Game } from '../../src/engine/sim/index.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

test('Every drop lies where you can get it, and clear of the springy stems', () => {
  const { world } = new Game(7, WHITE);
  assert.ok(world.drops.length > 60 && world.drops.length <= 128);
  for (const { x, y, trail } of world.drops) {
    assert.ok(
      outside(x, y) < -40,
      `trail ${trail}: ${x.toFixed()}, ${y.toFixed()} is ${outside(x, y).toFixed()}`,
    );
    for (const stalk of world.stalks)
      assert.ok(
        Math.hypot(stalk.x - x, stalk.y - y) > 60,
        `trail ${trail}: a stem at ${stalk.x}, ${stalk.y}`,
      );
  }
});

test('Following a trail rings one note higher each time, and the last gives a blade back and frees its colour', () => {
  const game = new Game(7, WHITE);
  const { world } = game;
  game.start();
  world.foes.length = 0;
  world.top.blades[2] = false;
  const before = world.paint.share;
  const notes: number[] = [];
  let isDone = false;
  for (const drop of world.drops.filter(({ trail }) => trail === 0)) {
    Object.assign(world.top, { x: drop.x, y: drop.y, vx: 0, vy: -300 });
    game.tick({ x: 0, y: 0, shoot: false, hold: false, dash: false });
    for (const { type, n } of game.takeEvents()) {
      if (type === 'drop') notes.push(n!);
      if (type === 'drops-all') isDone = true;
    }
  }
  assert.deepEqual(
    notes,
    notes.map((_, i) => i + 1),
  );
  assert.ok(notes.length >= 4 && isDone);
  assert.ok(world.top.blades.every(Boolean));
  assert.ok(world.paint.share > before);
});

test('A drop close by comes to you, one far off stays', () => {
  const game = new Game(7, WHITE);
  const { world } = game;
  game.start();
  world.foes.length = 0;
  const drop = world.drops[2]!;
  const far = { ...world.drops[20]! };
  Object.assign(world.top, { x: drop.x + DROPS.pulls - 20, y: drop.y, vx: 0, vy: 0 });
  const before = drop.x;
  for (let i = 0; i < 12; i++) game.tick({ x: 0, y: 0, shoot: false, hold: false, dash: false });
  assert.ok(drop.x > before + 10);
  assert.equal(world.drops[20]!.x, far.x);
});
