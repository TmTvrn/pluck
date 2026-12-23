import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game, TICK } from '../src/game.ts';
import { Voyager } from './voyager.ts';
test('the whole journey can be played, from the first Eye to the ending, by flying there', () => {
  const g = new Game(); const v = new Voyager(2, 3); g.start(); const shut: [string, number][] = []; let falls = 0; let most = 0;
  let t = 0; for (; t < 60 * 40 && g.w.phase !== 'ending'; t += TICK) {
    g.tick(v.intent(g.w)); most = Math.max(most, g.w.shots.length + g.w.drones.length);
    for (const e of g.drain()) { if (e.type === 'shut') shut.push([e.castle, Math.round(t)]); if (e.type === 'fall') falls++; }
    assert.ok(Number.isFinite(g.w.ship.x + g.w.ship.y));
  }
  console.log(`journey ${Math.round(t)} s, falls ${falls}, busiest ${most}, ${shut.map(([c, s]) => `${c}@${s}`).join(' ')}, at ${Math.round(g.w.ship.x)},${Math.round(g.w.ship.y)} ${g.w.phase}`);
  assert.equal(g.w.phase, 'ending'); assert.equal(shut.length, 6);
});
