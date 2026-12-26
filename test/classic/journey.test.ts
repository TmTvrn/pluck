import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, TICK } from '../../src/classic/sim/game.ts';
import { Voyager } from './support/voyager.ts';
test('the whole game can be played, from the first Hold to the ending, by travelling there', () => {
  const game = new Game();
  const v = new Voyager(1, 3);
  game.start();
  const freed: string[] = [];
  let topples = 0;
  let parts = 0;
  let busiest = 0;
  let t = 0;
  for (; t < 60 * 60 && game.world.phase !== 'ending'; t += TICK) {
    game.tick(v.intent(game.world));
    busiest = Math.max(busiest, game.world.shots.length + game.world.minions.length);
    for (const event of game.takeEvents()) {
      if (event.type === 'freed') freed.push(`${event.holdId}@${Math.round(t)}`);
      if (event.type === 'topple') topples++;
      if (event.type === 'part') parts++;
    }
    assert.ok(Number.isFinite(game.world.top.x + game.world.top.y + game.world.top.spin));
  }
  console.log(
    `journey ${Math.round(t)} s, topples ${topples}, parts hit ${parts}, busiest ${busiest}, score ${game.world.score}, ${freed.join(' ')} | ${game.world.phase} in ${game.world.currentLand} at ${Math.round(game.world.top.x)},${Math.round(game.world.top.y)} ${game.world.top.mode}`,
  );
  assert.equal(game.world.phase, 'ending');
  assert.equal(freed.length, 6);
});
