import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, playThrough } from './bot.ts';
import { begin } from './support.ts';
import { hollowOf } from '../../../src/engine/sim/index.ts';
import { silkOf } from '../../../src/lands/loom/sim/index.ts';
import type { Intent } from '../../../src/engine/model/index.ts';
import { HOLLOWS, NO_INTENT, outside } from '../../../src/engine/model/index.ts';
import { seededRandom } from '../../../src/math/index.ts';

test('everything of the Loom stands on its floor', () => {
  const { world } = begin();
  const { top, foes } = world;
  assert.ok(outside(top.x, top.y) < -60, 'you');
  for (const foe of foes) assert.ok(outside(foe.x, foe.y) < 0, `${foe.kind} ${foe.id}`);
  for (const { x, y } of silkOf(world).posts) assert.ok(outside(x, y) < 70, `post at ${x}, ${y}`);
  for (const foe of foes) assert.ok(foe.id <= -300 && foe.id >= -399, `id ${foe.id}`);
  assert.equal(new Set(foes.map(({ id }) => id)).size, foes.length);
  assert.equal(HOLLOWS.length, 3);
  assert.ok(silkOf(world).threads.length >= 12);
});

test('a good player wins the whole land on every seed, with every verb', () => {
  for (const seed of [1, 2, 3]) {
    const told = playThrough(begin(seed).game, new Bot(1, seed));
    assert.equal(
      told.wounds.length,
      3,
      `seed ${seed}: ${told.seconds.toFixed(0)} s, ${told.wounds.length} wounds`,
    );
    assert.equal(told.hollows.length, 3);
    const fight = told.wounds[2]! - told.woke;
    assert.ok(fight > 50 && fight < 130, `the Weaver takes ${fight.toFixed(0)} s`);
    assert.ok(told.hurts <= 12, `${told.hurts} hurts`);
    for (const verb of ['shoot', 'catch', 'dash', 'slingshot', 'thread-hum', 'unravel'])
      assert.ok((told.counts[verb] ?? 0) > 0, `${verb} is used`);
  }
});

test('a tailor never sews itself out of its hall, where breaking it would not count', () => {
  for (const seed of [2, 3, 31]) {
    const { game, world } = begin(seed);
    const bot = new Bot(1, seed);
    const homes = new Map(world.foes.map((foe) => [foe.id, hollowOf(foe)]));
    while (world.time < 130) {
      game.tick(bot.play(game));
      game.takeEvents();
      for (const foe of world.foes) {
        if (!homes.has(foe.id)) homes.set(foe.id, hollowOf(foe));
        if (homes.get(foe.id)! >= 0) assert.equal(hollowOf(foe), homes.get(foe.id), `${foe.kind} ${foe.id}`);
      }
    }
  }
});

test('a newcomer gets there too', () => {
  const told = playThrough(begin(5).game, new Bot(0, 5), 1200);
  assert.equal(told.wounds.length, 3, `${told.seconds.toFixed(0)} s`);
});

test('whoever only mashes is never stuck for long', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { game, world } = begin(seed);
    const roll = seededRandom(seed * 77);
    let hands: Intent = NO_INTENT;
    let since = 0;
    let at = { x: world.top.x, y: world.top.y };
    for (let i = 0; i < 120 * 150; i++) {
      if (i % 40 === 0) {
        const angle = roll() * Math.PI * 2;
        // Drawn onward a little, or it would only ever see the shore.
        hands = {
          ...NO_INTENT,
          x: Math.cos(angle),
          y: Math.sin(angle) - 0.45,
          shoot: roll() < 0.6,
          hold: roll() < 0.25,
          dash: roll() < 0.3,
        };
      }
      game.tick(hands);
      game.takeEvents();
      const { top } = world;
      assert.ok(Number.isFinite(top.x + top.y + top.vx + top.vy), 'still a number');
      assert.ok(outside(top.x, top.y) < 60, `inside at ${top.x.toFixed(0)}, ${top.y.toFixed(0)}`);
      if (Math.hypot(top.x - at.x, top.y - at.y) > 60) [at, since] = [{ x: top.x, y: top.y }, 0];
      else since += 1 / 120;
      assert.ok(since < 12, `seed ${seed}: stuck at ${at.x.toFixed(0)}, ${at.y.toFixed(0)}`);
    }
  }
});
