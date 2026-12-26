import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { Intent } from '../../src/engine/model/index.ts';
import { BOUNDS, NO_INTENT } from '../../src/engine/model/index.ts';
import { GROOVE, Game, MOVE, STALK, TICK } from '../../src/engine/sim/index.ts';
import { CameraRig } from '../../src/engine/view/camera.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

const started = (): Game => {
  const game = new Game(7, WHITE);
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

test('grooves hold a steady hands-off cruise, surge when leaning in, whip-reverse cleanly, and slingshot hard', () => {
  const game = started();
  const { top, boss, foes, stalks } = game.world;
  boss.mood = 'freed';
  foes.length = stalks.length = 0;
  Object.assign(top, { x: 0, y: 500, vx: MOVE.cruise, vy: 0, spin: 0.4 });

  // Hands-off builds to steady cruise and winds up spin.
  run(game, 0.8, {});
  const cruiseSpeed = Math.hypot(top.vx, top.vy);
  assert.equal(top.groove, 1);
  assert.ok(
    cruiseSpeed > GROOVE.cruise * 0.95 && cruiseSpeed < GROOVE.run * 0.92,
    `expected steady hands-off cruise near ${GROOVE.cruise}, got ${cruiseSpeed.toFixed(1)}`,
  );
  assert.ok(top.spin > 0.55, `expected spin to climb, got ${top.spin.toFixed(2)}`);

  // Leaning forward along the tangent surges up toward GROOVE.run.
  for (let t = 0; t < 0.5; t += TICK) {
    const away = Math.hypot(top.x, top.y) || 1;
    const way = top.vy * top.x - top.vx * top.y > 0 ? 1 : -1;
    game.tick({ ...NO_INTENT, x: (-top.y / away) * way, y: (top.x / away) * way });
  }
  const surgeSpeed = Math.hypot(top.vx, top.vy);
  assert.ok(
    surgeSpeed > GROOVE.run * 0.94,
    `expected surge near ${GROOVE.run}, got ${surgeSpeed.toFixed(1)}`,
  );

  // Slingshot out of a surged groove launches clearly faster than a bare dash.
  game.takeEvents();
  game.tick({ ...NO_INTENT, dash: true });
  const events = game.takeEvents();
  assert.ok(events.some((event) => event.type === 'slingshot'));
  const slingSpeed = Math.hypot(top.vx, top.vy);
  assert.ok(
    slingSpeed > MOVE.dash + 180,
    `expected slingshot (${slingSpeed.toFixed(1)}) >> dash (${MOVE.dash})`,
  );

  // Pushing backward along the curve whip-reverses direction within the groove quickly.
  Object.assign(top, { x: 0, y: 500, vx: GROOVE.cruise, vy: 0, dashing: 0, dashRest: 0 });
  run(game, 0.05, {});
  assert.equal(top.groove, 1);
  const startWay = Math.sign(top.vy * top.x - top.vx * top.y);
  for (let t = 0; t < 0.35; t += TICK) {
    const away = Math.hypot(top.x, top.y) || 1;
    game.tick({ ...NO_INTENT, x: (top.y / away) * startWay, y: (-top.x / away) * startWay });
  }
  const endWay = Math.sign(top.vy * top.x - top.vx * top.y);
  assert.equal(endWay, -startWay, 'expected whip-reverse to flip orbit direction');
  assert.equal(top.groove, 1, 'expected whip-reverse to stay cleanly in the groove');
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

test('camera frames both the Still and the player well inside drink and comet scenes', () => {
  for (const scene of ['drink', 'comet'] as const) {
    const game = started();
    const rig = new CameraRig();
    rig.resize(16 / 9);
    game.world.foes.length = 0;
    if (scene === 'drink') {
      Object.assign(game.world.top, { x: 0, y: 560, vx: 0, vy: 0 });
      game.world.boss.mood = 'drinking';
    } else {
      Object.assign(game.world.top, { x: 0, y: 520, vx: 100, vy: 0 });
      Object.assign(game.world.boss, { mood: 'warning', act: 'comet', since: 0.8 });
    }
    for (let i = 0; i < 90; i++) rig.update(game.world, [], 1 / 60, i / 60, false);

    const topNdc = new THREE.Vector3(game.world.top.x, 0, game.world.top.y).project(rig.lens);
    const bossNdc = new THREE.Vector3(game.world.boss.x, 0, game.world.boss.y).project(rig.lens);
    assert.ok(
      Math.abs(topNdc.x) < 0.72 && Math.abs(topNdc.y) < 0.72,
      `${scene}: top too close to edge (${topNdc.x.toFixed(2)}, ${topNdc.y.toFixed(2)})`,
    );
    assert.ok(
      Math.abs(bossNdc.x) < 0.72 && Math.abs(bossNdc.y) < 0.72,
      `${scene}: Still too close to edge (${bossNdc.x.toFixed(2)}, ${bossNdc.y.toFixed(2)})`,
    );
  }
});

test('camera squeezes through the pass, opens wide in the hollow, kicks away from heavy blows, and honours calm', () => {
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

  // Heavy blow from the left kicks camera to the right (away from the blow) and adds a zoom punch.
  const kickRig = new CameraRig();
  kickRig.resize(16 / 9);
  Object.assign(game.world.top, { x: 500, y: 0, vx: 0, vy: 0 });
  game.world.boss.mood = 'awake';
  kickRig.update(game.world, [], 1 / 60, 0, false);
  const beforeDist = kickRig.lens.position.distanceTo(new THREE.Vector3(kickRig.focus.x, 0, kickRig.focus.y));
  kickRig.update(game.world, [{ type: 'boss-wound', x: 0, y: 0 }], 1 / 60, 0, false);
  assert.ok(kickRig.lens.position.x > kickRig.focus.x + 8, 'expected directional kick away from boss-wound');
  // One beat later the zoom curve subtly pulls distance in.
  kickRig.update(game.world, [], 0.15, 0.15, false);
  const zoomedDist = kickRig.lens.position.distanceTo(new THREE.Vector3(kickRig.focus.x, 0, kickRig.focus.y));
  assert.ok(zoomedDist < beforeDist - 20, 'expected subtle zoom punch on boss-wound');

  // Calm mode suppresses shake, kick, and zoom completely.
  const calmRig = new CameraRig();
  calmRig.resize(16 / 9);
  Object.assign(game.world.top, { x: 500, y: 0, vx: 0, vy: 0 });
  calmRig.update(game.world, [{ type: 'boss-wound', x: 0, y: 0 }], 1 / 60, 1.23, true);
  assert.equal(calmRig.lens.position.x, calmRig.focus.x, 'calm mode must not shake or kick camera');
});

test('dropping into a groove fires groove-in once, dips the camera briefly, and breathes wider with speed', () => {
  const game = started();
  const { top, boss, foes, stalks } = game.world;
  boss.mood = 'freed';
  foes.length = stalks.length = 0;
  Object.assign(top, { x: 0, y: 500, vx: MOVE.cruise, vy: 0 });

  let entries = 0;
  for (let i = 0; i < 30; i++) {
    game.tick(NO_INTENT);
    entries += game.takeEvents().filter((event) => event.type === 'groove-in').length;
  }
  assert.equal(entries, 1, 'groove-in should fire once on entry, not every tick');

  const rig = new CameraRig();
  rig.resize(16 / 9);
  boss.mood = 'asleep';
  Object.assign(top, { x: 760, y: 1560, vx: MOVE.cruise, vy: 0, groove: -1 });
  for (let i = 0; i < 60; i++) rig.update(game.world, [], 1 / 60, i / 60, false);
  const steadyDist = rig.lens.position.distanceTo(new THREE.Vector3(rig.focus.x, 0, rig.focus.y));

  // Groove-in event dips camera inward briefly.
  rig.update(game.world, [{ type: 'groove-in', x: top.x, y: top.y, angle: 0, size: 1 }], 0.08, 1.1, false);
  const dippedDist = rig.lens.position.distanceTo(new THREE.Vector3(rig.focus.x, 0, rig.focus.y));
  assert.ok(
    dippedDist < steadyDist - 12,
    `expected groove-in dip (${dippedDist.toFixed(1)} < ${steadyDist.toFixed(1)})`,
  );

  // Surging in a groove breathes camera wider for a rising sense of speed.
  Object.assign(top, { vx: GROOVE.run, vy: 0, groove: 0 });
  for (let i = 0; i < 90; i++) rig.update(game.world, [], 1 / 60, 2 + i / 60, false);
  const fastDist = rig.lens.position.distanceTo(new THREE.Vector3(rig.focus.x, 0, rig.focus.y));
  assert.ok(
    fastDist > steadyDist + 30,
    `expected speed breath (${fastDist.toFixed(1)} > ${steadyDist.toFixed(1)})`,
  );
});
