import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ISLET, MOON, POOL_LAND, SPRINGS, WELL, isInGap, poolOf } from '../../../src/lands/pool/sim/index.ts';
import { NO_INTENT, outside } from '../../../src/engine/model/index.ts';
import type { GameEvent } from '../../../src/engine/model/index.ts';
import { TICK, fire, makeTop } from '../../../src/engine/sim/index.ts';
import type { GulpGame } from './support.ts';
import { gulpBot, gulpGame, nightGame } from './support.ts';
import { walkMoonPool } from './walker.ts';

const run = (game: GulpGame, seconds: number, x = 0, y = 0): GameEvent[] => {
  const heard: GameEvent[] = [];
  for (let i = 0; i < seconds / TICK; i++) {
    game.tick({ ...NO_INTENT, x, y });
    heard.push(...game.takeEvents());
  }
  return heard;
};

test('every whirlpool has a twin that leads back, and lies well inside the land', () => {
  nightGame();
  SPRINGS.forEach((spring, i) => {
    assert.equal(SPRINGS[spring.twin]!.twin, i);
    assert.ok(outside(spring.x, spring.y) < -150, `eye ${i} is too near the edge`);
    assert.equal(POOL_LAND.grooves[spring.groove]!.x, spring.x);
  });
});

test('down one eye and up the other, out the way you push, and never straight back in', () => {
  const game = nightGame();
  const { top } = game.world;
  game.world.foes.length = 0;
  const [a, b] = [SPRINGS[2]!, SPRINGS[3]!];
  Object.assign(top, makeTop({ x: a.x - 120, y: a.y }), { vx: 400 });
  const heard = run(game, WELL.under + WELL.hop + 0.6, 1, 0);
  assert.equal(heard.filter(({ type }) => type === 'sink').length, 1);
  assert.equal(heard.filter(({ type }) => type === 'gush').length, 1);
  assert.ok(top.x > b.x + 100, `came out at ${top.x}`);
  assert.equal(top.lift, 0);
});

test('pushing away gets you out of any whirlpool, from right beside its eye', () => {
  for (const spring of SPRINGS) {
    const game = nightGame();
    game.world.foes.length = 0;
    const { top } = game.world;
    Object.assign(top, makeTop({ x: spring.x, y: spring.y - WELL.eye - 12 }));
    const inland = Math.atan2(
      -outsideSlope(spring.x, spring.y, 0, 1),
      -outsideSlope(spring.x, spring.y, 1, 0),
    );
    Object.assign(top, { x: spring.x + Math.cos(inland) * 52, y: spring.y + Math.sin(inland) * 52 });
    const heard = run(game, 0.6, Math.cos(inland), Math.sin(inland));
    assert.ok(!heard.some(({ type }) => type === 'sink'));
    assert.ok(Math.hypot(top.x - spring.x, top.y - spring.y) > 150);
  }
});
const outsideSlope = (x: number, y: number, dx: number, dy: number): number =>
  outside(x + dx, y + dy) - outside(x - dx, y - dy) || 0.001;

test('a thief without its footing goes down and bursts where the water comes up; one on its feet does not', () => {
  const game = nightGame();
  const { world } = game;
  const [a, b] = [SPRINGS[2]!, SPRINGS[3]!];
  const thief = world.foes.find(({ id }) => id === -510)!;
  world.foes = [thief];
  Object.assign(world.top, { x: 260, y: 7500, safe: 99 });
  Object.assign(thief, { x: a.x - 160, y: a.y, vx: 300, mood: 'dizzy', since: 0 });
  const heard = run(game, 1.5);
  const burst = heard.find(({ type }) => type === 'foe-burst');
  assert.ok(burst && Math.hypot(burst.x - b.x, burst.y - b.y) < 60);

  const calm = nightGame();
  const other = calm.world.foes.find(({ id }) => id === -511)!;
  Object.assign(calm.world.top, { safe: 99 });
  run(calm, 6);
  assert.ok(calm.world.foes.includes(other));
});

test('shots go through the water too', () => {
  const game = nightGame();
  game.world.foes.length = 0;
  Object.assign(game.world.top, { safe: 99, x: SPRINGS[2]!.x, y: SPRINGS[2]!.y + 500 });
  const [a, b] = [SPRINGS[2]!, SPRINGS[3]!];
  const shot = fire(game.world, 'thrown', a.x, a.y + 100, -Math.PI / 2, 600);
  run(game, 0.2);
  assert.ok(Math.abs(shot.x - b.x) < 5, `at ${shot.x}`);
});

test('a moon that has been knocked loose always comes down on Gulp in the end, and never leaves the bowl', () => {
  const game = gulpGame();
  const pool = poolOf(game.world);
  Object.assign(game.world.top, { safe: 999, y: 800 });
  for (const moon of pool.moons) {
    const out = Math.atan2(moon.y, moon.x) + 0.9;
    Object.assign(moon, {
      isLoose: true,
      vx: Math.cos(out) * MOON.byThrown,
      vy: Math.sin(out) * MOON.byThrown,
    });
  }
  const loose = [...pool.moons];
  for (let i = 0; i < 25 / TICK && loose.some((moon) => pool.moons.includes(moon)); i++) {
    Object.assign(game.world.top, { x: 0, y: 830, vx: 0, vy: 0, safe: 99 });
    game.tick(NO_INTENT);
    for (const moon of pool.moons) assert.ok(Math.hypot(moon.x, moon.y) < 880);
  }
  assert.ok(!loose.some((moon) => pool.moons.includes(moon)), 'one is still up there');
});

test('Gulp can be freed by somebody who uses its moons, and the ways through a tide are wide enough', () => {
  const game = gulpGame(3);
  for (let i = 0; i < 160 / TICK && game.gulp.mood !== 'freed'; i++) game.tick(gulpBot(game));
  assert.equal(game.gulp.mood, 'freed');
  assert.ok(isInGap(3.1, -3.1) && !isInGap(0, 1));
});

test('running away always beats the breath of Gulp', () => {
  const game = gulpGame();
  game.gulp.mood = 'inhaling';
  game.gulp.since = -5;
  game.pool.moons = game.pool.moons.slice(0, 1);
  Object.assign(game.world.top, { x: 0, y: 300, safe: 99 });
  run(game, 1.2, 0, 1);
  assert.ok(game.world.top.y > 500, `only got to ${game.world.top.y}`);
});

test('the Moon Pool can be walked from shore to Gulp by good hands and new ones, islet and all', () => {
  assert.ok(outside(ISLET.x, ISLET.y) < -200);
  for (const isGood of [true, false]) {
    const { wonAt, hollows, stuck, counts } = walkMoonPool(isGood, 1, 500);
    assert.ok(wonAt > 60, `never freed Gulp: ${hollows.join()}`);
    assert.equal(hollows.length, 3);
    assert.ok(stuck < 9, `went nowhere for ${stuck} s`);
    assert.ok((counts.sink ?? 0) >= 4, 'nobody went down');
  }
});
