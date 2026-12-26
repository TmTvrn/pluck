import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOUNDS, NO_INTENT, outside } from '../../src/engine/model/index.ts';
import { Game, MOVE, TICK } from '../../src/engine/sim/index.ts';
import { splash, spread } from '../../src/engine/sim/paint.ts';
import { playThrough } from './support/bot.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

function exactShare(game: Game): number {
  const { paint } = game.world;
  let sum = 0;
  let count = 0;
  for (let row = 0; row < paint.rows; row++)
    for (let col = 0; col < paint.columns; col++) {
      const x = BOUNDS.x0 + (col + 0.5) * paint.cell;
      const y = BOUNDS.y0 + (row + 0.5) * paint.cell;
      if (outside(x, y) < -20) {
        sum += paint.amount[row * paint.columns + col]!;
        count++;
      }
    }
  return count ? sum / count : 0;
}

test('paint.share always agrees with paint.amount across splashes, drinking, and the ending flood', () => {
  const game = new Game(7, WHITE);
  game.start();
  assert.ok(Math.abs(game.world.paint.share - exactShare(game)) < 1e-4, 'initial share mismatch');

  // Splash near a groove (flows along groove) and drain a patch.
  splash(game.world, 760, 1560, 220, 1);
  assert.ok(Math.abs(game.world.paint.share - exactShare(game)) < 1e-4, 'post-splash share mismatch');

  spread(game.world, 0, 0, 600, -0.6);
  assert.ok(Math.abs(game.world.paint.share - exactShare(game)) < 1e-4, 'post-drain share mismatch');

  // Ending flood fills the land and stays exact.
  Object.assign(game.world.boss, { mood: 'freed', since: 0 });
  for (let t = 0; t < 5.2; t += TICK) game.tick(NO_INTENT);
  assert.ok(game.world.paint.share > 0.97, `expected full flood, got ${game.world.paint.share}`);
  assert.ok(Math.abs(game.world.paint.share - exactShare(game)) < 1e-4, 'post-flood share mismatch');
});

test('reclaimed colours gently bless the player on awake ground and stay quiet on blank porcelain', () => {
  const measureSpinOnGold = (painted: boolean): number => {
    const game = new Game(5, WHITE);
    game.start();
    game.world.foes.length = game.world.stalks.length = game.world.drops.length = 0;
    game.world.paint.amount.fill(painted ? 1 : 0);
    // Around y=1600 is gold tint (~1.0).
    Object.assign(game.world.top, { x: 400, y: 1600, vx: 0, vy: 0, spin: 0.4 });
    for (let i = 0; i < 60; i++) game.tick(NO_INTENT);
    return game.world.top.spin;
  };
  assert.ok(
    measureSpinOnGold(true) > measureSpinOnGold(false) + 0.04,
    'awake gold ground should gently wind up spin',
  );

  const measureDashRestOnGreen = (painted: boolean): number => {
    const game = new Game(5, WHITE);
    game.start();
    game.world.foes.length = game.world.stalks.length = game.world.drops.length = 0;
    game.world.paint.amount.fill(painted ? 1 : 0);
    // Around y=960 is green tint (~2.0).
    Object.assign(game.world.top, { x: 400, y: 960, vx: 0, vy: 0, dashRest: 0.5 });
    for (let i = 0; i < 30; i++) game.tick(NO_INTENT);
    return game.world.top.dashRest;
  };
  assert.ok(
    measureDashRestOnGreen(true) < measureDashRestOnGreen(false) - 0.03,
    'awake green ground should recover dash faster',
  );

  // Red shore hurries moving top without blocking clean stops.
  const redGame = new Game(5, WHITE);
  redGame.start();
  redGame.world.foes.length = redGame.world.stalks.length = 0;
  Object.assign(redGame.world.top, { x: -200, y: 2250, vx: MOVE.cruise, vy: 0 });
  redGame.tick({ ...NO_INTENT, x: 1 });
  assert.ok(redGame.world.top.vx > MOVE.cruise, 'awake red shore should gently hurry a moving top');
});

test('skilled bots win from the shore on ten seeds cleanly, and newcomer bots also finish', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { wonAt, game } = playThrough(240, seed, 'skilled');
    assert.ok(wonAt > 0, `skilled seed ${seed} never won`);
    assert.ok(game.world.paint.share > 0.97, `seed ${seed} only woke ${game.world.paint.share}`);
  }
  const newcomer = playThrough(300, 1, 'newcomer');
  assert.ok(newcomer.wonAt > 0, 'newcomer bot should also be able to finish the land');
});
