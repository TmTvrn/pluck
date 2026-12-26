import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/engine/sim/index.ts';
import { Critters } from '../../src/engine/view/critters.ts';
import { Far } from '../../src/engine/view/far/index.ts';

test('Critters and Far stay well within L5 draw-call budget using InstancedMesh', () => {
  const scene = new THREE.Scene();
  const critters = new Critters(scene);
  new Far(scene);
  const instanced = scene.children.filter((c) => c instanceof THREE.InstancedMesh);
  assert.ok(
    instanced.length >= 5 && instanced.length <= 10,
    `expected 5..10 instanced meshes, got ${instanced.length}`,
  );
  assert.ok(
    scene.children.length <= 10,
    `expected <= 10 total meshes for critters + far, got ${scene.children.length}`,
  );

  const game = new Game(3);
  const lens = new THREE.PerspectiveCamera();
  critters.update({
    world: game.world,
    events: [{ type: 'arc-burst', x: 0, y: 0 }],
    dt: 1 / 60,
    time: 22,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  });

  // Freed state wakes creatures and bank arches without errors.
  game.world.boss.mood = 'freed';
  critters.update({
    world: game.world,
    events: [{ type: 'hurt', x: 0, y: 0 }],
    dt: 1 / 60,
    time: 23,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  });
});
