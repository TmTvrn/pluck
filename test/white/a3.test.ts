import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/white/sim/index.ts';
import { Hero } from '../../src/white/view/hero.ts';
import type { Frame } from '../../src/white/view/part.ts';

function setup() {
  const scene = new THREE.Scene();
  const hero = new Hero(scene);
  const frame: Frame = {
    world: new Game().world,
    events: [],
    time: 0,
    dt: 1 / 60,
    calm: false,
    focus: { x: 0, y: 0 },
    lens: new THREE.PerspectiveCamera(),
  };
  const body = scene.children.find((child) => child instanceof THREE.Group)!;
  return { hero, body, frame, top: frame.world.top };
}

test('the hero stays visible through the safety pulse and rocks onto the belt before rising', () => {
  const { hero, body, frame, top } = setup();
  top.safe = 1;
  for (let i = 0; i < 60; i++) {
    frame.time = i / 60;
    hero.update(frame);
    assert.equal(body.visible, true);
  }
  top.blades.fill(false);
  top.down = 1.3;
  hero.update(frame);
  assert.ok(Math.abs(body.rotation.z) > 1.3);
  assert.ok(body.position.y > 25);
  top.down = -1;
  top.blades.fill(true);
  frame.events = [{ type: 'rise', x: top.x, y: top.y }];
  hero.update(frame);
  frame.events = [];
  for (let i = 0; i < 11; i++) hero.update(frame);
  assert.ok(body.position.y > 30);
  for (let i = 0; i < 20; i++) hero.update(frame);
  assert.ok(body.position.y < 5);
});

test('a missing blade exposes bisque beyond the ink belt and returns to its slot', () => {
  const { hero, body, frame, top } = setup();
  const instances = body.children[0]!.children.filter((c) => c instanceof THREE.InstancedMesh);
  top.blades[1] = false;
  hero.update(frame);
  assert.deepEqual(instances.map((c) => c.count).sort(), [1, 5]);
  const matrix = new THREE.Matrix4();
  instances.find((c) => c.count === 1)!.getMatrixAt(0, matrix);
  const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
  assert.ok(Math.hypot(x, z) > 31);
  top.blades[1] = true;
  hero.update(frame);
  assert.deepEqual(instances.map((c) => c.count).sort(), [0, 6]);
});
