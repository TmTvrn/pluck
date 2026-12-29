import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/engine/sim/index.ts';
import { WHITE_LOOK } from '../../src/lands/white/view/look.ts';
import { Ground, PaintTexture } from '../../src/engine/view/ground.ts';
import { Plants } from '../../src/engine/view/plants/plants.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

test('Ground and Plants stay well within their draw-call budget using instanced stems and flora', () => {
  const game = new Game(4, WHITE);
  const scene = new THREE.Scene();
  const paint = new PaintTexture(game.world);
  new Ground(scene, paint, WHITE_LOOK);
  const plants = new Plants(scene, paint, game.world);

  // Ground, three kinds of stem part and their leaves. Grass and flowers come in bands, of which only the near ones are drawn.
  const meshes: THREE.Mesh[] = [];
  scene.traverse((part) => part instanceof THREE.Mesh && meshes.push(part));
  const always = meshes.filter(({ frustumCulled }) => !frustumCulled);
  assert.ok(always.length <= 5, `${always.length} are drawn wherever you are`);
  assert.ok(meshes.length <= 28, `${meshes.length} in all`);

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
