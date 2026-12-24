import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Intent } from '../../src/white/model/index.ts';
import { GROOVES, NO_INTENT, outside } from '../../src/white/model/index.ts';
import { Game, MOVE, TICK } from '../../src/white/sim/index.ts';
import { playThrough } from './support/bot.ts';

const started = (): Game => {
  const game = new Game();
  game.start();
  return game;
};
const run = (game: Game, seconds: number, intent: Partial<Intent>): void => {
  for (let t = 0; t < seconds; t += TICK) game.tick({ ...NO_INTENT, ...intent });
};

test('the level can be won, by several differently seeded bots', () => {
  for (const seed of [1, 2, 3, 4]) {
    const { wonAt, game } = playThrough(420, seed);
    assert.ok(wonAt > 0, `seed ${seed} never won`);
    assert.ok(game.world.paint.share > 0.97, `only ${game.world.paint.share} of the land has its colour`);
  }
});

test('the same presses always give the same game', () => {
  const [one, two] = [playThrough(30, 5).game.world, playThrough(30, 5).game.world];
  assert.deepEqual(one.top, two.top);
  assert.deepEqual(one.boss, two.boss);
});

test('you are up to speed, and stopped again, in under a third of a second', () => {
  const game = started();
  run(game, 0.3, { x: 1 });
  assert.ok(game.world.top.vx > MOVE.cruise * 0.97);
  run(game, 0.34, {});
  assert.ok(Math.hypot(game.world.top.vx, game.world.top.vy) < 5);
});

test('from anywhere in any groove, pushing out or in leaves it within a quarter of a second', () => {
  for (const [index, groove] of GROOVES.entries())
    for (let step = 0; step < 8; step++)
      for (const side of [1, -1]) {
        const game = started();
        const { top, boss, foes, stalks } = game.world;
        boss.mood = 'freed';
        foes.length = stalks.length = 0;
        const angle = (step * Math.PI) / 4;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        Object.assign(top, {
          x: groove.x + cos * groove.r,
          y: groove.y + sin * groove.r,
          vx: -sin * 600,
          vy: cos * 600,
        });
        run(game, 0.1, {});
        assert.equal(top.groove, index, 'it should be whirling');
        const [dx, dy] = [top.x - groove.x, top.y - groove.y];
        const away = Math.hypot(dx, dy);
        run(game, 0.25, { x: (dx / away) * side, y: (dy / away) * side });
        assert.notEqual(top.groove, index, `still held at ${step} going ${side}`);
        const now = Math.hypot(top.x - groove.x, top.y - groove.y) - groove.r;
        assert.ok(now * side > 25, `only got ${now} away`);
      }
});

test('let go in a groove and it carries you round, all the way', () => {
  const game = started();
  const { top, boss, foes, stalks } = game.world;
  boss.mood = 'freed';
  foes.length = stalks.length = 0;
  Object.assign(top, { x: 0, y: 500, vx: 480, vy: 0 });
  let turned = 0;
  let last = Math.atan2(top.y, top.x);
  for (let t = 0; t < 6; t += TICK) {
    game.tick(NO_INTENT);
    const now = Math.atan2(top.y, top.x);
    turned += Math.atan2(Math.sin(now - last), Math.cos(now - last));
    last = now;
  }
  assert.ok(Math.abs(turned) > Math.PI * 2, `turned ${turned}`);
});

test('nobody is ever stuck: random hands always get moving again, and never leave the land', () => {
  let seed = 11;
  const random = (): number => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const game = started();
  const { top } = game.world;
  for (let press = 0; press < 400; press++) {
    const angle = Math.floor(random() * 8) * (Math.PI / 4);
    const from = { x: top.x, y: top.y };
    run(game, 0.6, { x: Math.cos(angle), y: Math.sin(angle), shoot: random() < 0.5 });
    assert.ok(outside(top.x, top.y) < 0);
    if (top.down >= 0 || outside(from.x, from.y) > -300 || top.safe > 0) continue;
    if (Math.hypot(from.x, from.y) < 620) continue;
    if (game.world.stalks.some((stalk) => Math.hypot(stalk.x - from.x, stalk.y - from.y) < 200)) continue;
    if (game.world.foes.some((foe) => Math.hypot(foe.x - from.x, foe.y - from.y) < 260)) continue;
    const moved = (top.x - from.x) * Math.cos(angle) + (top.y - from.y) * Math.sin(angle);
    assert.ok(moved > 15, `press ${press}: moved ${moved} at ${from.x},${from.y}`);
  }
});
