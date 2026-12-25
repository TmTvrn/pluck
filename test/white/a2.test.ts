import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { START } from '../../src/white/model/index.ts';
import { Game } from '../../src/white/sim/index.ts';
import { Still } from '../../src/white/view/still.ts';

test('Still keeps its eye in view while the mouth follows the locked lane all the way round', () => {
  const scene = new THREE.Scene();
  const still = new Still(scene);
  const { world } = new Game(2);
  const { boss } = world;
  boss.mood = 'warning';
  boss.isLocked = true;
  boss.act = 'blast';
  const mouth = scene.getObjectByName('Still mouth')!;
  const eye = scene.getObjectByName('Still eye')!;
  const frame = {
    world,
    events: [],
    time: 0,
    dt: 1 / 60,
    calm: false,
    lens: new THREE.PerspectiveCamera(),
    focus: { x: 0, y: 0 },
  };
  for (let i = 0; i <= 120; i++) {
    boss.gaze = (i * Math.PI) / 60;
    frame.time += frame.dt;
    still.update(frame);
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(
      eye.getWorldQuaternion(new THREE.Quaternion()),
    );
    assert.ok(forward.z > 0, 'the brow stays on the near hemisphere');
    assert.ok(Math.abs(mouth.position.x - boss.x - boss.r * Math.cos(boss.gaze)) < 1e-6);
    assert.ok(Math.abs(mouth.position.z - boss.y - boss.r * Math.sin(boss.gaze)) < 1e-6);
  }
});

test('the sleeping eye and independently aimed mouth settle together after the title', () => {
  const scene = new THREE.Scene();
  const still = new Still(scene);
  const { world } = new Game(2);
  const frame = {
    world,
    events: [],
    time: 0,
    dt: 0,
    calm: true,
    lens: new THREE.PerspectiveCamera(),
    focus: { x: 0, y: 0 },
  };
  const position = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  world.phase = 'title';
  world.phaseTime = 8;
  still.update(frame);
  const parts = ['Still eye', 'Still mouth'];
  const poster = parts.map(position);
  world.phase = 'play';
  for (const [seconds, drop] of [
    [0, 0],
    [0.25, 52.5],
    [0.5, 105],
    [1, 105],
  ] as const) {
    world.phaseTime = seconds;
    still.update(frame);
    const shift = new THREE.Vector3(START.x + 200, drop, START.y - 2330);
    parts.forEach((name, i) => {
      assert.ok(position(name).add(shift).distanceTo(poster[i]!) < 1e-6, name);
    });
  }
});
