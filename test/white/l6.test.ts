import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/white/sim/index.ts';
import { Effects } from '../../src/white/view/effects.ts';
import { Shots } from '../../src/white/view/shots.ts';
import { Streams } from '../../src/white/view/streams.ts';

test('Effects, Streams, and Shots handle 600+ pieces and blast/bloom events quickly', () => {
  const scene = new THREE.Scene();
  const effects = new Effects(scene);
  const streams = new Streams(scene);
  const shots = new Shots(scene);
  const game = new Game(7);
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
