import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { Intent } from '../../src/white/model/index.ts';
import { BOUNDS, NO_INTENT } from '../../src/white/model/index.ts';
import { GROOVE, Game, MOVE, STALK, TICK } from '../../src/white/sim/index.ts';
import { CameraRig } from '../../src/white/view/camera.ts';

const started = (): Game => {
  const game = new Game();
  game.start();
  return game;
};

const run = (game: Game, seconds: number, intent: Partial<Intent>): void => {
  for (let t = 0; t < seconds; t += TICK) game.tick({ ...NO_INTENT, ...intent });
};

test('springy stems load a deep bend, fling you along their restoring pull, and wobble after', () => {
  const game = started();
  const { top, stalks, foes } = game.world;
  foes.length = 0;
  const stalk = stalks[0]!;
  // Run head-on into the stem from the right at cruise speed, then let go as it loads.
  Object.assign(top, { x: stalk.x + 68, y: stalk.y, vx: -MOVE.cruise, vy: 0 });

  let maxBend = 0;
  let releasedAt = -1;
  let flingSpeed = 0;
  let flingVx = 0;
  let sawOppositeBend = false;
  let sawEvent = false;

  for (let i = 0; i < 300; i++) {
    game.tick(i < 12 ? { ...NO_INTENT, x: -1 } : NO_INTENT);
    const events = game.takeEvents();
    const bend = Math.hypot(stalk.bendX, stalk.bendY);
    if (bend > maxBend) maxBend = bend;
    if (events.some((event) => event.type === 'stalk')) {
      sawEvent = true;
      releasedAt = i;
      flingSpeed = Math.hypot(top.vx, top.vy);
      flingVx = top.vx;
    }
    // After release from a leftward bend (bendX < 0), the stem should overshoot past upright (bendX > 0).
    if (releasedAt >= 0 && i > releasedAt && stalk.bendX > 6) sawOppositeBend = true;
  }

  assert.ok(maxBend > 35, `expected deep bend, got ${maxBend.toFixed(1)}`);
  assert.ok(sawEvent, 'expected a stalk release event');
  assert.ok(flingVx > 0, `expected fling back to the right, got vx=${flingVx.toFixed(1)}`);
  assert.ok(flingSpeed > MOVE.cruise * 1.15, `expected strong fling, got ${flingSpeed.toFixed(1)}`);
  assert.ok(sawOppositeBend, 'expected stem to overshoot upright and wobble after release');
  assert.ok(Math.hypot(stalk.bendX, stalk.bendY) < 10, 'expected after-wobble to damp down');
});

test('a gentle touch on a stem is never a pinball bumper', () => {
  const game = started();
  const { top, stalks, foes } = game.world;
  foes.length = 0;
  const stalk = stalks[0]!;
  // Barely graze the stem slowly.
  Object.assign(top, { x: stalk.x + STALK.r + MOVE.r + 4, y: stalk.y, vx: -90, vy: 0 });

  let maxSpeed = 0;
  let fired = false;
  for (let i = 0; i < 120; i++) {
    game.tick(NO_INTENT);
    if (game.takeEvents().some((event) => event.type === 'stalk')) fired = true;
    maxSpeed = Math.max(maxSpeed, Math.hypot(top.vx, top.vy));
  }

  assert.equal(fired, false, 'gentle touch should not fire a tension fling');
  assert.ok(maxSpeed < 220, `gentle touch launched too fast: ${maxSpeed.toFixed(1)}`);
});

test('a stem on coloured ground flings harder than one on blank porcelain', () => {
  const measure = (painted: boolean): number => {
    const game = started();
    const { top, stalks, foes, paint } = game.world;
    foes.length = 0;
    const stalk = stalks[0]!;
    if (painted) {
      const col = Math.floor((stalk.x - BOUNDS.x0) / paint.cell);
      const row = Math.floor((stalk.y - BOUNDS.y0) / paint.cell);
      for (let r = row - 2; r <= row + 2; r++)
        for (let c = col - 2; c <= col + 2; c++) paint.amount[r * paint.columns + c] = 1;
    }
    Object.assign(top, { x: stalk.x + 68, y: stalk.y, vx: -MOVE.cruise, vy: 0 });
    let best = 0;
    for (let i = 0; i < 180; i++) {
      if (!painted) paint.amount.fill(0);
      game.tick(i < 12 ? { ...NO_INTENT, x: -1 } : NO_INTENT);
      if (game.takeEvents().some((event) => event.type === 'stalk')) best = Math.hypot(top.vx, top.vy);
    }
    return best;
  };

  const blank = measure(false);
  const coloured = measure(true);
  assert.ok(
    coloured > blank + 50,
    `expected coloured stem (${coloured.toFixed(1)}) > blank (${blank.toFixed(1)})`,
  );
});

test('whirling in a groove builds speed and spin, and slingshot launches clearly faster than a bare dash', () => {
  const game = started();
  const { top, boss, foes, stalks } = game.world;
  boss.mood = 'freed';
  foes.length = stalks.length = 0;
  Object.assign(top, { x: 0, y: 500, vx: MOVE.cruise, vy: 0, spin: 0.4 });

  run(game, 0.8, {});
  const whirlSpeed = Math.hypot(top.vx, top.vy);
  assert.equal(top.groove, 1);
  assert.ok(
    whirlSpeed > GROOVE.run * 0.95,
    `expected build-up near ${GROOVE.run}, got ${whirlSpeed.toFixed(1)}`,
  );
  assert.ok(top.spin > 0.55, `expected spin to climb, got ${top.spin.toFixed(2)}`);

  game.takeEvents();
  game.tick({ ...NO_INTENT, dash: true });
  const events = game.takeEvents();
  assert.ok(events.some((event) => event.type === 'slingshot'));
  const slingSpeed = Math.hypot(top.vx, top.vy);
  assert.ok(
    slingSpeed > MOVE.dash + 120,
    `expected slingshot (${slingSpeed.toFixed(1)}) >> dash (${MOVE.dash})`,
  );
});

test('camera keeps the player comfortably in frame at 16:9 and on a tall phone', () => {
  for (const aspect of [16 / 9, 9 / 19.5]) {
    const game = started();
    const rig = new CameraRig();
    rig.resize(aspect);

    // Sample across travel, slingshot, and far edges of the boss hollow.
    const spots: readonly { x: number; y: number; vx: number; vy: number; fight: boolean }[] = [
      { x: -200, y: 2250, vx: MOVE.cruise, vy: -200, fight: false },
      { x: 760, y: 1560, vx: MOVE.most, vy: 0, fight: false },
      { x: 300, y: 920, vx: -360, vy: -360, fight: false },
      { x: 790, y: 0, vx: 0, vy: -500, fight: true },
      { x: -790, y: 0, vx: 0, vy: 500, fight: true },
      { x: 0, y: 780, vx: 600, vy: 0, fight: true },
      { x: 0, y: -780, vx: -600, vy: 0, fight: true },
    ];

    let time = 0;
    for (const spot of spots) {
      game.world.boss.mood = spot.fight ? 'awake' : 'asleep';
      Object.assign(game.world.top, { x: spot.x, y: spot.y, vx: spot.vx, vy: spot.vy });
      for (let i = 0; i < 45; i++) {
        time += 1 / 60;
        rig.update(game.world, [], 1 / 60, time, false);
        const ndc = new THREE.Vector3(game.world.top.x, 0, game.world.top.y).project(rig.lens);
        assert.ok(
          Math.abs(ndc.x) < 0.85 && Math.abs(ndc.y) < 0.85,
          `out of frame at aspect=${aspect.toFixed(2)}, pos=(${spot.x},${spot.y}): ndc=(${ndc.x.toFixed(2)},${ndc.y.toFixed(2)})`,
        );
      }
    }
  }
});

test('camera squeezes through the pass and opens wide into the boss hollow, and honours calm', () => {
  const game = started();
  const rig = new CameraRig();
  rig.resize(16 / 9);

  const settleDistance = (x: number, y: number, mood: 'asleep' | 'awake'): number => {
    game.world.boss.mood = mood;
    Object.assign(game.world.top, { x, y, vx: 0, vy: 0 });
    for (let i = 0; i < 180; i++) rig.update(game.world, [], 1 / 60, i / 60, false);
    return rig.lens.position.distanceTo(new THREE.Vector3(rig.focus.x, 0, rig.focus.y));
  };

  const bowlDist = settleDistance(760, 1290, 'asleep');
  const passDist = settleDistance(260, 880, 'asleep');
  const hollowDist = settleDistance(0, 500, 'awake');

  assert.ok(
    passDist < bowlDist - 80,
    `expected squeeze in pass (${passDist.toFixed(0)} < ${bowlDist.toFixed(0)})`,
  );
  assert.ok(
    hollowDist > bowlDist + 300,
    `expected wide reveal in hollow (${hollowDist.toFixed(0)} > ${bowlDist.toFixed(0)})`,
  );

  // Calm mode suppresses camera shake completely.
  const calmRig = new CameraRig();
  calmRig.resize(16 / 9);
  Object.assign(game.world.top, { x: 0, y: 500, vx: 0, vy: 0 });
  calmRig.update(game.world, [{ type: 'boss-blast', x: 0, y: 0 }], 1 / 60, 1.23, true);
  assert.equal(calmRig.lens.position.x, calmRig.focus.x, 'calm mode must not shake camera');
});
