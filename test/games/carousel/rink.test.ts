import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nothing, mend, Book } from '../../../src/journey/save.ts';
import { Journey } from '../../../src/journey/journey.ts';
import { HOLLOWS, NO_INTENT } from '../../../src/engine/model/index.ts';
import { Game, tally } from '../../../src/engine/sim/index.ts';
import { CAROUSEL, RINK, roundsOf } from '../../../src/games/carousel/sim/index.ts';
import { ride } from './support.ts';

test('round after round, on every floor, and never stuck', () => {
  const { round, stuck, won } = ride(true, 1, 420);
  assert.ok(round > HOLLOWS.length, `only ${round} rounds`);
  assert.ok(stuck < 5, `stuck for ${stuck} s`);
  assert.ok(won.length >= round - 1);
});

test('the third fall ends the ride, and what counts is how far you came', () => {
  const game = new Game(5, CAROUSEL, { luck: 5, charms: [] });
  game.start();
  const { world } = game;
  for (let i = 0; i < 120 * 90 && world.phase !== 'won'; i++) {
    // Nothing but its core, all the time.
    if (world.top.down < 0 && roundsOf(world).round) {
      world.top.blades.fill(false);
      world.top.safe = 0;
    }
    game.tick({ ...NO_INTENT, x: 0, y: roundsOf(world).round ? 0 : -1 });
  }
  assert.equal(world.phase, 'won');
  assert.ok(world.score.falls >= RINK.falls);
  const { round, bonus } = tally(world);
  assert.equal(round, roundsOf(world).round);
  assert.deepEqual([...bonus], [0, 0, 0, 0]);
});

test('it throws everybody off in the end, new hands well before good ones', () => {
  const [fresh, good] = [ride(false, 3, 1500), ride(true, 1, 1800)];
  for (const { game } of [fresh, good]) assert.equal(game.world.phase, 'won');
  const told = `${fresh.round} in ${fresh.time} s, ${good.round} in ${good.time} s`;
  assert.ok(fresh.round >= 8 && fresh.time > 180, told);
  assert.ok(good.round > fresh.round, told);
});

test('the same luck gives the same ride', () => {
  const [a, b] = [ride(false, 3, 60), ride(false, 3, 60)];
  assert.deepEqual([a.round, a.points, a.won], [b.round, b.points, b.won]);
});

test('a ride leaves the journey as it was, and the best of two rides stays', () => {
  const kept = new Map<string, string>();
  const store = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  };
  const lands = ['white', 'garden'];
  const book = new Book(store, lands, []);
  const journey = new Journey(book, lands);
  journey.ride('rink', 9);
  assert.deepEqual(journey.won({ points: 900, time: 80 }, [], 6), {});
  journey.ride('rink', 10);
  assert.deepEqual(journey.won({ points: 700, time: 120 }, [], 8).before?.points, 900);
  const again = new Book(store, lands, []).saved;
  assert.deepEqual(again.rink, { points: 900, time: 120, round: 8 });
  assert.deepEqual([again.reached, again.freed, again.trip], [[], [], undefined]);
  assert.equal(mend({ rink: 'rubbish' }, lands, []).rink, nothing().rink);
});
