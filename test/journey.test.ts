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
  for (; t < 60 * 60 && g.w.phase !== 'ending'; t += TICK) {
    g.tick(v.intent(g.w));
    busiest = Math.max(busiest, g.w.shots.length + g.w.minions.length);
    for (const e of g.drain()) {
      if (e.type === 'freed') freed.push(`${e.hold}@${Math.round(t)}`);
      if (e.type === 'topple') topples++;
      if (e.type === 'part') parts++;
    }
    assert.ok(Number.isFinite(g.w.top.x + g.w.top.y + g.w.top.spin));
  }
  console.log(
    `journey ${Math.round(t)} s, topples ${topples}, parts hit ${parts}, busiest ${busiest}, score ${g.w.score}, ${freed.join(' ')} | ${g.w.phase} in ${g.w.here} at ${Math.round(g.w.top.x)},${Math.round(g.w.top.y)} ${g.w.top.mode}`,
  );
  assert.equal(g.w.phase, 'ending');
  assert.equal(freed.length, 6);
});
