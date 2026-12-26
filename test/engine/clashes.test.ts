import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_INTENT, outside } from '../../src/engine/model/index.ts';
import { Game, MOVE, TICK } from '../../src/engine/sim/index.ts';
import { hurtTop } from '../../src/engine/sim/hurt.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const started = (): Game => {
  const game = new Game(19, WHITE);
  game.start();
  return game;
};

test('clashes from each side decide by speed/dash, fling both tops, and dizzy knocks bowl into other foes', () => {
  // Fast top wins clash against idle rival from any of 4 cardinal sides.
  for (const [dx, dy] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const) {
    const game = started();
    const { top, foes, stalks } = game.world;
    stalks.length = 0;
    const rival = foes.find((foe) => foe.kind === 'rival')!;
    foes.splice(0, foes.length, rival);
    const beforeLife = rival.life;
    Object.assign(rival, { x: 760, y: 1290, vx: 0, vy: 0, mood: 'idle', since: 0 });
    Object.assign(top, {
      x: 760 - dx * (rival.r + MOVE.r - 4),
      y: 1290 - dy * (rival.r + MOVE.r - 4),
      vx: dx * 620,
      vy: dy * 620,
      spin: 0.9,
      safe: 0,
    });
    game.tick(NO_INTENT);
    assert.ok(rival.life < beforeLife, `expected rival to take damage from (${dx},${dy})`);
    assert.equal(rival.mood, 'dizzy');
    assert.equal(top.blades.filter(Boolean).length, 6, 'winning top should keep all 6 blades');
  }

  // Fast charging rival hurts a stationary top, and never hurts twice in a row.
  const loseGame = started();
  const { top, foes, stalks } = loseGame.world;
  stalks.length = 0;
  const rival = foes.find((foe) => foe.kind === 'rival')!;
  foes.splice(0, foes.length, rival);
  Object.assign(rival, { x: 700, y: 1290, vx: 600, vy: 0, mood: 'charging', since: 0.1 });
  Object.assign(top, { x: 700 + rival.r + MOVE.r - 4, y: 1290, vx: 0, vy: 0, spin: 0.25, safe: 0 });
  loseGame.tick(NO_INTENT);
  assert.equal(top.blades.filter(Boolean).length, 5, 'losing clash should knock off exactly 1 blade');
  assert.equal(hurtTop(loseGame.world, rival.x, rival.y), false, 'must never be hurt twice by one thing');
  assert.equal(top.blades.filter(Boolean).length, 5);

  // Dizzy rival flying into another rival bowls it over for 2 damage.
  const bowlGame = started();
  const [a, b] = bowlGame.world.foes.filter((foe) => foe.kind === 'rival');
  bowlGame.world.foes.splice(0, bowlGame.world.foes.length, a!, b!);
  Object.assign(bowlGame.world.top, { x: -200, y: 2250, vx: 0, vy: 0 });
  const bLife = b!.life;
  Object.assign(a!, { x: 720, y: 1290, vx: 500, vy: 0, mood: 'dizzy', since: 0.1 });
  Object.assign(b!, { x: 760, y: 1290, vx: 0, vy: 0, mood: 'idle', since: 0 });
  bowlGame.tick(NO_INTENT);
  assert.equal(b!.life, bLife - 2, 'dizzy rival colliding into another rival should deal 2 damage');
  assert.equal(b!.mood, 'dizzy');
});

test('knocked-off blades always land inside the land, even when hurt right next to a bank', () => {
  // Test right near the edge of the hollow from 8 directions.
  for (let step = 0; step < 8; step++) {
    const angle = (step * Math.PI) / 4;
    const game = started();
    const { top, foes, stalks, boss } = game.world;
    foes.length = stalks.length = 0;
    boss.mood = 'freed';
    Object.assign(top, {
      x: Math.cos(angle) * 790,
      y: Math.sin(angle) * 790,
      vx: 0,
      vy: 0,
      safe: 0,
    });
    // Blow comes from the center, trying to knock blades straight outward into the bank.
    assert.equal(hurtTop(game.world, 0, 0, 2), true);
    assert.equal(game.world.loose.length, 2);
    // Let blades skid all the way to a stop.
    for (let t = 0; t < 1.5; t += TICK) {
      game.tick(NO_INTENT);
      // Keep top far away so it doesn't magnet-pickup the blades before checking where they land.
      top.x = 0;
      top.y = 0;
    }
    for (const blade of game.world.loose) {
      assert.ok(
        outside(blade.x, blade.y) < 0,
        `blade landed outside land at step ${step}: (${blade.x.toFixed(0)}, ${blade.y.toFixed(0)}), outside=${outside(blade.x, blade.y).toFixed(1)}`,
      );
    }
  }
});

test('first pod teaches catching with one slow pellet, and full rivals carry their stolen colour toward the Still', () => {
  const game = started();
  const { top, foes, stalks } = game.world;
  stalks.length = 0;
  const firstPod = foes.find((foe) => foe.id === -100)!;
  foes.splice(0, foes.length, firstPod);
  Object.assign(top, { x: firstPod.x, y: firstPod.y + 300, vx: 0, vy: 0, safe: 99 });
  firstPod.since = 10;
  for (let t = 0; t < 0.8; t += TICK) game.tick(NO_INTENT);
  const pellets = game.world.shots.filter((shot) => shot.kind === 'pellet');
  assert.equal(pellets.length, 1, 'first pod should spit a single teaching pellet');
  assert.ok(Math.hypot(pellets[0]!.vx, pellets[0]!.vy) <= 230, 'first pod pellet should be slow and safe');

  // Full rival carries stolen colour toward (0, 0).
  const carrierGame = started();
  const rival = carrierGame.world.foes.find((foe) => foe.kind === 'rival')!;
  carrierGame.world.foes.splice(0, carrierGame.world.foes.length, rival);
  Object.assign(carrierGame.world.top, { x: -200, y: 2250, vx: 0, vy: 0 });
  Object.assign(rival, { x: 760, y: 1290, vx: 0, vy: 0, full: 1, isDrinking: false, mood: 'idle', since: 0 });
  const beforeDist = Math.hypot(rival.x, rival.y);
  for (let t = 0; t < 1; t += TICK) {
    rival.isDrinking = false;
    carrierGame.tick(NO_INTENT);
  }
  assert.ok(
    Math.hypot(rival.x, rival.y) < beforeDist - 40,
    'full rival should lug stolen colour toward the Still',
  );
});
