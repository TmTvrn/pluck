import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, TICK } from '../src/game.ts';
import { Voyager } from './voyager.ts';
test('the whole game can be played, from the first Hold to the ending, by travelling there', () => {
  const g = new Game();
  const v = new Voyager(1, 3);
  g.start();
  const freed: string[] = [];
  let topples = 0;
  let parts = 0;
  let busiest = 0;
  let t = 0;
  for (; t < 60 * 60 && g.world.phase !== 'ending'; t += TICK) {
    g.tick(v.intent(g.world));
    busiest = Math.max(busiest, g.world.shots.length + g.world.minions.length);
    for (const e of g.drain()) {
      if (e.type === 'freed') freed.push(`${e.holdId}@${Math.round(t)}`);
      if (e.type === 'topple') topples++;
      if (e.type === 'part') parts++;
    }
    assert.ok(Number.isFinite(g.world.top.x + g.world.top.y + g.world.top.spin));
  }
  console.log(
    `journey ${Math.round(t)} s, topples ${topples}, parts hit ${parts}, busiest ${busiest}, score ${g.world.score}, ${freed.join(' ')} | ${g.world.phase} in ${g.world.currentLand} at ${Math.round(g.world.top.x)},${Math.round(g.world.top.y)} ${g.world.top.mode}`,
  );
  assert.equal(g.world.phase, 'ending');
  assert.equal(freed.length, 6);
});
