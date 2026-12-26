// The Cup: six rivals in a row, three falls of your own; and two of you against each other.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOR_TWO, THE_CUP, contestOf } from '../../src/journey/cup/index.ts';
import type { World } from '../../src/engine/model/index.ts';
import { NO_INTENT } from '../../src/engine/model/index.ts';
import { Game, challenge, duelOf, tally } from '../../src/engine/sim/index.ts';
import { mindOf } from '../engine/support/duellist.ts';

function compete(
  isGood: boolean,
  seed: number,
  seconds: number,
): { world: World; beaten: number; cups: number } {
  const game = new Game(seed, THE_CUP, { luck: seed });
  game.start();
  const { world } = game;
  const mind = mindOf(world, isGood, seed);
  let cups = 0;
  while (world.time < seconds && world.phase === 'play') {
    game.tick(mind());
    for (const { type } of game.takeEvents()) if (type === 'cup-won') cups++;
  }
  return { world, beaten: contestOf(world)!.beaten, cups };
}

test('good hands win the Cup, and it goes on, harder', () => {
  const runs = [1, 2, 3, 4].map((seed) => compete(true, seed, 420));
  const all = runs.map(({ beaten, world }) => `${beaten} in ${Math.round(world.time)} s`).join(', ');
  assert.ok(runs.filter(({ cups }) => cups > 0).length >= 3, all);
  for (const { world, beaten } of runs) assert.ok(world.time / Math.max(1, beaten) < 45, all);
});

test('new hands beat somebody, and the end tells how many', () => {
  const runs = [1, 2, 3, 4, 5, 6].map((seed) => compete(false, seed, 700));
  const all = runs.map(({ beaten, world }) => `${beaten} in ${Math.round(world.time)} s`).join(', ');
  assert.ok(runs.reduce((sum, { beaten }) => sum + beaten, 0) >= 9, all);
  assert.ok(
    runs.every(({ world }) => world.phase === 'won'),
    all,
  );
  for (const { world, beaten } of runs) assert.equal(tally(world).round, beaten);
});

test('two of you are even, and one bout follows another', () => {
  let [first, second, bouts] = [0, 0, 0];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const game = new Game(seed, FOR_TWO, { luck: seed });
    game.start();
    const { world } = game;
    const contest = contestOf(world)!;
    const minds = [mindOf(world, true, seed), mindOf(world, true, seed + 50, true)];
    while (world.time < 150) {
      const { dash, ...theirs } = minds[1]!();
      contest.second!.intent = { ...theirs, dash };
      game.tick(minds[0]!());
      for (const { type } of game.takeEvents()) {
        if (type === 'duel-out') first++;
        if (type === 'duel-lost') second++;
      }
    }
    assert.equal(world.phase, 'play');
    bouts += contest.won[0] + contest.won[1];
  }
  assert.ok(bouts >= 8, `${first} : ${second}`);
  assert.ok(Math.min(first, second) / Math.max(first, second) > 0.6, `${first} : ${second}`);
});

test('off a plate that has melted you are back in the ring at once', () => {
  const game = new Game(5, THE_CUP, { luck: 5 });
  game.start();
  const { world } = game;
  const duel = duelOf(world)!;
  const wait = (isDone: () => boolean): void => {
    const until = world.time + 20;
    while (!isDone() && world.time < until) game.tick({ ...NO_INTENT, y: world.top.y > 60 ? -1 : 0 });
    assert.ok(isDone(), duel.mood);
  };
  wait(() => duel.mood === 'fights');
  challenge(world, 'clank', { floor: 'melts' });
  wait(() => duel.mood === 'fights');
  duel.fought = 60;
  duel.r = 200;
  Object.assign(world.top, { x: 0, y: 190, vx: 0, vy: 0 });
  duel.fling.mine = { x: 0, y: 420 };
  wait(() => duel.mood === 'gloats');
  assert.ok(Math.hypot(world.top.x, world.top.y) < duel.dish.r);
  wait(() => duel.mood === 'fights');
});
