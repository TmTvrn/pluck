import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/white/sim/index.ts';
import { Ground, PaintTexture } from '../../src/white/view/ground.ts';
import { Plants } from '../../src/white/view/plants.ts';

test('Ground and Plants stay well within L4 draw-call budget using instanced stems and flora', () => {
  const game = new Game(4);
  const scene = new THREE.Scene();
  const paint = new PaintTexture(game.world);
  new Ground(scene, paint);
  const plants = new Plants(scene, paint, game.world);

  // 1 ground mesh + 4 instanced meshes (tufts, blossoms, stemSegments, stemBuds) = 5 total!
  assert.equal(scene.children.length, 5, 'Ground + tufts + blossoms + instanced stem segments + buds');

  const lens = new THREE.PerspectiveCamera();
  plants.update({
    world: game.world,
    events: [],
    dt: 1 / 60,
    time: 1.5,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  });
});
