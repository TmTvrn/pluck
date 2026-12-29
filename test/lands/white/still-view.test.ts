import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../../src/engine/sim/index.ts';
import { Still } from '../../../src/lands/white/view/still/still.ts';
import { WHITE } from '../../../src/lands/white/sim/index.ts';

test('Still keeps its eye in view while the mouth follows the locked lane all the way round', () => {
  const scene = new THREE.Scene();
  const still = new Still(scene);
  const game = new Game(2, WHITE);
  const { world } = game;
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

test('the Still flicks the top away, then falls asleep by 0.4 seconds', () => {
  const scene = new THREE.Scene();
  const still = new Still(scene);
  const game = new Game(2, WHITE);
  const { world } = game;
  const frame = {
    world,
    events: [],
    time: 0,
    dt: 1 / 120,
    calm: false,
    lens: new THREE.PerspectiveCamera(),
    focus: { x: 0, y: 0 },
  };
  const position = (name: string) => scene.getObjectByName(name)!.getWorldPosition(new THREE.Vector3());
  const hand = () => position('Still hand');
  const pupil = scene.getObjectByName('Still pupil')!;
  still.update(frame);
  const rest = hand();
  assert.equal(pupil.visible, false);
  assert.ok(
    Math.abs(position('Still eye').z - world.boss.y) < world.boss.r,
    'the figure is in its actual hollow',
  );
  game.launch();
  for (let tick = 1; tick <= 48; tick++) {
    game.tick({ x: 0, y: 0, shoot: false, hold: false, dash: false });
    frame.time = world.time;
    still.update(frame);
    if (tick === 16) {
      assert.ok(pupil.visible);
      assert.ok(hand().z > rest.z + 60, 'wrist snaps toward the departing top');
      assert.ok(hand().y > 390, 'the wrist clears the crest under the title camera');
      const up = new THREE.Vector3(1, 0, 0).applyQuaternion(
        scene.getObjectByName('Still hand')!.getWorldQuaternion(new THREE.Quaternion()),
      );
      assert.ok(up.y > 0.9, 'the fingers point into the sky');
    }
  }
  assert.equal(pupil.visible, false);
  assert.ok(hand().distanceTo(rest) < 5, 'hand returns to its breathing rest pose');
});
