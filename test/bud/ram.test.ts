import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BudGame } from '../../src/bud/sim/index.ts';
import type { GameEvent } from '../../src/white/model/index.ts';
import { NO_INTENT } from '../../src/white/model/index.ts';
import { TICK } from '../../src/white/sim/index.ts';

test('a loaded slingshot tears through a shut petal and strikes the heart behind it', () => {
  const game = new BudGame();
  game.start();
  const { world, flower } = game;
  flower.mood = 'shut';
  world.boss.mood = 'awake';
  Object.assign(world.top, { x: 500, y: 0, vx: 0, vy: 640, safe: 0 });
  const before = world.boss.life;
  const events: GameEvent[] = [];
  const tick = (more = {}): void => {
    flower.since = 0;
    game.tick({ ...NO_INTENT, ...more });
    events.push(...game.takeEvents());
  };
  for (let t = 0; t < 1.5; t += TICK) tick();
  assert.ok(world.top.charge > 1);
  const away = Math.hypot(world.top.x, world.top.y);
  tick({ x: -world.top.x / away, y: -world.top.y / away, dash: true });
  for (let t = 0; t < 0.6; t += TICK) tick();
  assert.ok(
    events.some(({ type }) => type === 'arc-burst'),
    'no petal was torn',
  );
  assert.ok(
    events.some(({ type }) => type === 'ram'),
    'it never reached the heart',
  );
  assert.ok(before - world.boss.life >= 6);
  assert.ok(world.top.blades.every(Boolean));
});
