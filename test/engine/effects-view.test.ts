import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/engine/sim/index.ts';
import { Effects } from '../../src/engine/view/effects/effects.ts';
import { Shots } from '../../src/engine/view/shots.ts';
import { Streams } from '../../src/engine/view/effects/streams.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

test('Effects, Streams, and Shots handle 600+ pieces and blast/bloom events quickly', () => {
  const scene = new THREE.Scene();
  const effects = new Effects(scene);
  const streams = new Streams(scene);
  const shots = new Shots(scene);
  const game = new Game(7, WHITE);
  const lens = new THREE.PerspectiveCamera();

  const events = Array.from({ length: 22 }, (_, i) => ({
    type: i % 2 === 0 ? ('arc-burst' as const) : ('bloom' as const),
    x: i * 10,
    y: i * 10,
    size: 160,
    angle: i * 0.4,
    tint: i % 5,
  }));

  game.world.boss.mood = 'blasting';
  game.world.boss.since = 0.2;

  const t0 = performance.now();
  const frame = {
    world: game.world,
    events,
    dt: 1 / 60,
    time: 1.5,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  };
  effects.update(frame);
  streams.update(frame);
  shots.update(frame);
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 50, `expected <50ms for heavy burst frame, got ${elapsed.toFixed(1)}ms`);
});

test('ram burst throws splinters backward along angle + PI, scales with n, and expires fast', () => {
  const runRam = (n: number, angle: number) => {
    const scene = new THREE.Scene();
    const effects = new Effects(scene);
    const game = new Game(11, WHITE);
    game.world.top.x = 600;
    game.world.top.y = 600;
    const lens = new THREE.PerspectiveCamera();
    effects.update({
      world: game.world,
      events: [{ type: 'ram', x: 0, y: 0, n, angle, tint: 0 }],
      dt: 1 / 60,
      time: 1,
      focus: new THREE.Vector2(),
      lens,
      calm: false,
    });
    const pieces = (
      effects as unknown as {
        shards: {
          pieces: Array<{ left: number; maxLeft: number; speed: THREE.Vector3; scale: THREE.Vector3 }>;
        };
      }
    ).shards.pieces.filter((p) => p.left > 0);
    return pieces;
  };

  const light = runRam(2, 0);
  const heavy = runRam(12, 0);
  assert.ok(heavy.length > light.length, `expected n=12 (${heavy.length}) > n=2 (${light.length}) splinters`);
  const avgScale = (arr: typeof light) => arr.reduce((s, p) => s + p.scale.x, 0) / arr.length;
  assert.ok(avgScale(heavy) > avgScale(light), 'expected n=12 splinters to be bigger than n=2');
  for (const p of heavy) {
    assert.ok(p.speed.x < 0, `expected backward velocity along angle + PI (negative x), got ${p.speed.x}`);
    assert.ok(p.maxLeft < 0.9, `expected short splinter lifetime (<0.9s), got ${p.maxLeft}`);
  }
});
