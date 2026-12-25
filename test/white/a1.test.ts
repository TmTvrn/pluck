import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/white/sim/index.ts';
import { CameraRig } from '../../src/white/view/camera.ts';

test('title clears the lettering, then the camera rises to read the shield and settles for the smile', () => {
  const game = new Game();
  const { world } = game;
  const rig = new CameraRig();
  rig.resize(16 / 9);
  const settle = () => {
    for (let i = 0; i < 150; i++) rig.update(world, [], 1 / 60, i / 60, false);
    return Math.asin(-rig.lens.getWorldDirection(new THREE.Vector3()).y);
  };
  const title = settle();
  assert.ok(new THREE.Vector3(world.top.x, 0, world.top.y).project(rig.lens).y > 0);
  game.start();
  Object.assign(world.top, { x: 0, y: 730 });
  const reveal = settle();
  world.boss.mood = 'awake';
  const fight = settle();
  world.boss.mood = 'freed';
  world.boss.since = 7;
  const smile = settle();
  assert.ok(title < reveal && reveal < fight && smile < fight);
});

test('the player and the heart share the combat frame from all sides on phone and desktop', () => {
  const game = new Game();
  game.start();
  const { world } = game;
  world.boss.mood = 'awake';
  for (const aspect of [9 / 19.5, 1, 16 / 9]) {
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI) / 8;
      Object.assign(world.top, { x: 800 * Math.cos(angle), y: 800 * Math.sin(angle) });
      const rig = new CameraRig();
      rig.resize(aspect);
      rig.update(world, [], 1 / 60, 0, false);
      for (const { x, y } of [world.top, world.boss]) {
        const p = new THREE.Vector3(x, 0, y).project(rig.lens);
        assert.ok(Math.abs(p.x) < 0.85 && Math.abs(p.y) < 0.85, JSON.stringify({ aspect, i, p }));
      }
    }
  }
});
