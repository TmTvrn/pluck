import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { START, GROOVES } from '../../src/white/model/index.ts';
import { Ground, PaintTexture } from '../../src/white/view/ground.ts';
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
  for (const aspect of [16 / 9, 1, 9 / 19.5]) {
    rig.resize(aspect);
    settle();
    const tip = new THREE.Vector3(world.top.x, 0, world.top.y).project(rig.lens);
    const ear = new THREE.Vector3(START.x + 200, 460, START.y - 2460).project(rig.lens);
    assert.ok(tip.y < -0.35 && tip.y > -0.72, JSON.stringify({ aspect, tip }));
    assert.ok(ear.y > 0.1 && ear.y < 0.44 && Math.abs(ear.x) < 0.8, JSON.stringify({ aspect, ear }));
  }
  rig.resize(16 / 9);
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

test('the tall ear clears the upper edge on reveal, release and the final smile', () => {
  const game = new Game();
  game.start();
  const { world } = game;
  const rig = new CameraRig();
  rig.resize(16 / 9);
  for (const [y, mood, since] of [
    [790, 'asleep', 0],
    [520, 'freed', 2.4],
    [640, 'freed', 9],
  ] as const) {
    Object.assign(world.top, { x: 0, y });
    Object.assign(world.boss, { mood, since });
    for (let i = 0; i < 72; i++) rig.update(world, [], 1 / 60, i / 60, false);
    const ear = new THREE.Vector3(0, 355, -130).project(rig.lens);
    assert.ok(ear.y < 0.96, `ear apex at ${ear.y} in ${mood} after ${since}s`);
    assert.ok(new THREE.Vector3(0, 0, y).project(rig.lens).y > -0.8);
  }
});

test('a single contiguous strip covers the top at every groove and on the shore', () => {
  const game = new Game();
  const { world } = game;
  const scene = new THREE.Scene();
  const ground = new Ground(scene, new PaintTexture(world));
  const mesh = scene.children[0] as THREE.Mesh<THREE.PlaneGeometry>;
  const { geometry } = mesh;
  const { widthSegments } = geometry.parameters;
  const positions = geometry.getAttribute('position');
  for (const aspect of [16 / 9, 9 / 19.5]) {
    for (const spot of [START, ...GROOVES]) {
      const rig = new CameraRig();
      rig.resize(aspect);
      Object.assign(world.top, { x: spot.x, y: spot.y });
      world.phase = spot === START ? 'title' : 'play';
      rig.update(world, [], 1 / 60, 0, false);
      ground.update({
        world,
        events: [],
        dt: 1 / 60,
        time: 0,
        focus: rig.focus,
        lens: rig.lens,
        calm: false,
      });
      const { start, count } = geometry.drawRange;
      const first = start / (6 * widthSegments);
      const end = (start + count) / (6 * widthSegments);
      assert.ok(positions.getZ(first * (widthSegments + 1)) < spot.y);
      assert.ok(positions.getZ(end * (widthSegments + 1)) > spot.y);
      assert.ok(count / 3 < 130000, `too many floor triangles: ${count / 3}`);
    }
  }
});
