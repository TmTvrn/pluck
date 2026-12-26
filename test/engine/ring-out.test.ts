// Knocked clean out of its hollow, a thief is done for: nobody has to go and look for the last one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOLLOWS, NO_INTENT, PLACE } from '../../src/engine/model/index.ts';
import { Game, HOLLOW } from '../../src/engine/sim/index.ts';
import { PLACES } from '../../src/journey/places.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const isHome = (home: { x: number; y: number }): boolean =>
  HOLLOWS.some((hall) => Math.hypot(hall.x - home.x, hall.y - home.y) < HOLLOW.r);

test('knocked out of its hollow it bursts, whatever was left of it, and it pays', () => {
  const game = new Game(7, WHITE);
  game.start();
  const { world } = game;
  const hall = HOLLOWS[0]!;
  const foe = world.foes.find(({ kind, home }) => kind === 'rival' && isHome(home))!;
  Object.assign(foe, { x: hall.x, y: hall.y + HOLLOW.out + 20, vx: 0, vy: 0, mood: 'dizzy', since: 0 });
  game.takeEvents();
  game.tick(NO_INTENT);
  assert.ok(!world.foes.includes(foe));
  const told = game.takeEvents().map(({ type }) => type);
  assert.ok(told.includes('ring-out') && told.includes('foe-burst'));
  assert.ok(world.score.pot > 0);
});

test('left alone, nobody goes out by itself, in any land', () => {
  for (const { country } of PLACES) {
    const game = new Game(3, country);
    game.start();
    const { world } = game;
    for (let i = 0; i < 40 * 120; i++) {
      game.tick(NO_INTENT);
      for (const { type } of game.takeEvents()) assert.notEqual(type, 'ring-out', PLACE.id);
    }
    assert.ok(world.foes.length);
  }
  new Game(7, WHITE);
});
