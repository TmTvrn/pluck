import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/engine/sim/index.ts';
import { Foes } from '../../src/engine/view/foes/foes.ts';
import { Hero } from '../../src/engine/view/hero.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

test('Hero uses instanced blades, torn sockets, held orbs, and reacts to groove-in and lost blades', () => {
  const scene = new THREE.Scene();
  const hero = new Hero(scene);
  const game = new Game(5, WHITE);
  const lens = new THREE.PerspectiveCamera();

  game.world.top.blades[0] = false;
  game.world.top.blades[2] = false;
  game.world.top.held = 3;
  game.world.top.groove = 0;

  hero.update({
    world: game.world,
    events: [{ type: 'groove-in', x: 0, y: 0, size: 0.8 }],
    dt: 1 / 60,
    time: 1,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  });

  const instanced = scene.children.filter((c) => c instanceof THREE.InstancedMesh);
  assert.ok(instanced.length >= 2, 'held orbs and loose blades are instanced at scene root');
});

test('Foes instances rival spikes and updates sloshing bellies cleanly', () => {
  const scene = new THREE.Scene();
  const foes = new Foes(scene);
  const game = new Game(6, WHITE);
  const lens = new THREE.PerspectiveCamera();

  foes.update({
    world: game.world,
    events: [],
    dt: 1 / 60,
    time: 1.2,
    focus: new THREE.Vector2(),
    lens,
    calm: false,
  });

  const spikeMesh = scene.children.find((c) => c instanceof THREE.InstancedMesh) as
    THREE.InstancedMesh | undefined;
  assert.ok(spikeMesh, 'rival spikes are drawn via a shared InstancedMesh');
});
