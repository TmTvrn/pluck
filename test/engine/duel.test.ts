// The duel: nobody is hurt, new hands win too, and what it gives is worth the trouble.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_INTENT } from '../../src/engine/model/index.ts';
import { DUEL, Game, duelOf } from '../../src/engine/sim/index.ts';
import { PLACES } from '../../src/journey/places.ts';
import { duelIn } from './support/duellist.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

for (const { country } of PLACES)
  test(`${country.land.name}: good hands and new ones beat its rival, and nobody loses a blade`, () => {
    for (const isGood of [true, false])
      for (const seed of [1, 2, 3]) {
        const { wonAt, game } = duelIn(country, isGood, seed);
        const { world } = game;
        assert.ok(wonAt > 5 && wonAt < 120, `${isGood} ${seed}: ${wonAt}`);
        assert.ok(!world.top.blades.includes(false));
        assert.equal(world.gifts.filter(({ which }) => which === DUEL.gift).length, 2);
      }
  });

test('it waits until the room is quiet, and lets you go if you lean on the rim', () => {
  const game = new Game(7, WHITE);
  game.start();
  const { world } = game;
  const duel = duelOf(world)!;
  const { dish } = duel;
  const run = (seconds: number, intent = NO_INTENT): void => {
    for (let i = 0; i < seconds * 120; i++) game.tick(intent);
  };
  const guard = world.foes.find((foe) => Math.hypot(foe.x - dish.x, foe.y - dish.y) < dish.r)!;
  assert.ok(guard);
  Object.assign(world.top, { x: dish.x, y: dish.y + dish.r + 60, safe: 99 });
  run(1.5);
  assert.equal(duel.mood, 'empty');
  world.foes.length = 0;
  run(2);
  assert.equal(duel.mood, 'waits');
  Object.assign(world.top, { x: dish.x, y: dish.y + 200 });
  run(1.3);
  assert.equal(duel.mood, 'fights');
  duel.does = 'spent';
  for (let i = 0; i < 200 && duel.mood === 'fights'; i++) {
    duel.doing = 0;
    run(0.02, { ...NO_INTENT, x: 0, y: 1 });
  }
  assert.equal(duel.mood, 'waits');
  assert.ok(Math.hypot(world.top.x - dish.x, world.top.y - dish.y) > dish.r);
});

test('what was won stays won when you come back', () => {
  const { game } = duelIn(PLACES[0]!.country, true, 1);
  const from = game.memento();
  assert.equal(from.duel, true);
  const later = new Game(1, PLACES[0]!.country, { from });
  assert.equal(duelOf(later.world)!.mood, 'over');
  assert.equal(later.world.gifts.length, 2);
});
