import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../../src/engine/sim/index.ts';
import { Shield } from '../../../src/lands/white/view/shield.ts';
import { Still } from '../../../src/lands/white/view/still/still.ts';
import { WHITE } from '../../../src/lands/white/sim/index.ts';

test('Shield uses instanced meshes for all rings and mote buds', () => {
  const scene = new THREE.Scene();
  const shield = new Shield(scene);
  const instanced = scene.children.filter((c) => c instanceof THREE.InstancedMesh);
  assert.equal(instanced.length, 4, '3 ring InstancedMeshes + 1 mote-bud InstancedMesh');

  const game = new Game(1, WHITE);
  const lens = new THREE.PerspectiveCamera();
  shield.update({
    world: game.world,
    events: [],
    dt: 1 / 60,
    time: 1,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  });
  for (const mesh of instanced) assert.equal(mesh.count, 0, 'starts bare with no visible rings or buds');
});

test('Still updates cleanly across asleep, drinking, warning, reeling, and freed moods', () => {
  const scene = new THREE.Scene();
  const still = new Still(scene);
  const game = new Game(2, WHITE);
  const lens = new THREE.PerspectiveCamera();

  const moods = ['asleep', 'drinking', 'awake', 'warning', 'blasting', 'reeling', 'freed'] as const;
  for (const mood of moods) {
    game.world.boss.mood = mood;
    game.world.boss.since = 0.4;
    game.world.boss.isBare = mood === 'blasting';
    still.update({
      world: game.world,
      events: mood === 'reeling' ? [{ type: 'boss-hit', x: 0, y: 0 }] : [],
      dt: 1 / 60,
      time: 2,
      focus: new THREE.Vector2(),
      lens,
      calm: false,
    });
  }
  assert.ok(scene.children.length >= 1);
});
