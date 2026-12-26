import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BossAct } from '../../../src/engine/model/index.ts';
import { NO_INTENT } from '../../../src/engine/model/index.ts';
import { BOSS, Game, TICK } from '../../../src/engine/sim/index.ts';
import { WHITE } from '../../../src/lands/white/sim/index.ts';

const started = (): Game => {
  const game = new Game(13, WHITE);
  game.start();
  return game;
};

test('every boss attack can be escaped from standing still around the hollow with 0.3 s reaction time', () => {
  const acts: readonly BossAct[] = ['shot', 'fan', 'motes', 'comet', 'blast'];
  for (const act of acts) {
    for (let step = 0; step < 8; step++) {
      const angle = (step * Math.PI) / 4;
      const r = 520;
      const game = started();
      const { top, boss, foes, stalks } = game.world;
      foes.length = stalks.length = 0;
      Object.assign(top, { x: Math.cos(angle) * r, y: Math.sin(angle) * r, vx: 0, vy: 0, safe: 0 });
      Object.assign(boss, {
        mood: 'warning',
        act,
        since: 0,
        isLocked: false,
        gaze: angle,
        wounds: 2,
        lanes: [angle],
        buds: [],
      });

      // Stand completely still for 0.30 s after the warning begins (human reaction time),
      // then move perpendicular to the threat (dash on blast if locked).
      let hurts = 0;
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);
      let dashed = false;
      for (let t = 0; t < 2.4; t += TICK) {
        const reacting = t >= 0.3;
        const dash = reacting && !dashed && act === 'blast' && boss.isLocked;
        if (dash) dashed = true;
        game.tick(reacting ? { ...NO_INTENT, x: perpX, y: perpY, dash } : NO_INTENT);
        for (const event of game.takeEvents()) if (event.type === 'hurt') hurts++;
      }
      assert.equal(hurts, 0, `could not escape ${act} from angle ${step} with 0.3 s reaction`);
    }
  }
});

test('the Still holds back while you just rose, never attacks out of sight, and punishes stationary fire faster', () => {
  // Out of sight (away >= 950): never starts a warning.
  const farGame = started();
  farGame.world.foes.length = 0;
  Object.assign(farGame.world.boss, { mood: 'awake', rest: 0, bored: 1 });
  Object.assign(farGame.world.top, { x: 0, y: 1020, vx: 0, vy: 0 });
  for (let i = 0; i < 60; i++) farGame.tick(NO_INTENT);
  assert.equal(farGame.world.boss.mood, 'awake', 'must not attack when player is out of sight');

  // Just risen (safe within post-rise window): holds back from starting a warning.
  const riseGame = started();
  riseGame.world.foes.length = 0;
  Object.assign(riseGame.world.boss, { mood: 'awake', rest: 0 });
  Object.assign(riseGame.world.top, { x: 0, y: 500, vx: 0, vy: 0, safe: 1.8 });
  for (let i = 0; i < 60; i++) riseGame.tick(NO_INTENT);
  assert.equal(riseGame.world.boss.mood, 'awake', 'must hold back right after player rises');

  // Firing without moving charges comet boredom noticeably faster than standing quiet.
  const measureBored = (shoot: boolean): number => {
    const game = started();
    game.world.foes.length = 0;
    Object.assign(game.world.boss, { mood: 'awake', rest: 99, bored: 0 });
    Object.assign(game.world.top, { x: 0, y: 500, vx: 0, vy: 0, safe: 0 });
    for (let i = 0; i < 120; i++) game.tick({ ...NO_INTENT, shoot });
    return game.world.boss.bored;
  };
  const quiet = measureBored(false);
  const firing = measureBored(true);
  assert.ok(
    firing > quiet * 1.4,
    `firing still (${firing.toFixed(2)}) should bore faster than quiet (${quiet.toFixed(2)})`,
  );
});

test('hitting an arc ripples spring shudder into its neighbouring arcs', () => {
  const game = started();
  const { boss, top, foes } = game.world;
  foes.length = 0;
  Object.assign(boss, { mood: 'awake', rest: 99, wounds: 0, life: 22 });
  boss.rings.push({
    id: 1,
    r: 180,
    turn: 0,
    speed: 0,
    tint: 3,
    arcs: Array.from({ length: BOSS.arcs }, () => ({
      life: 2,
      push: 0,
      pushSpeed: 0,
      grown: 1,
      sinceHit: 9,
    })),
  });
  Object.assign(top, { x: 0, y: 360, vx: 0, vy: 0, aim: -Math.PI / 2 });
  for (let i = 0; i < 25; i++) game.tick({ ...NO_INTENT, shoot: true });
  const moved = boss.rings[0]!.arcs.filter((arc) => Math.abs(arc.pushSpeed) > 5 || Math.abs(arc.push) > 0.5);
  assert.ok(moved.length >= 3, `expected struck arc + 2 neighbours to shudder, got ${moved.length}`);
});
