import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Game } from '../../src/engine/sim/index.ts';
import { Foes } from '../../src/engine/view/foes/foes.ts';
import { Hero } from '../../src/engine/view/hero.ts';
import type { Frame } from '../../src/engine/view/part.ts';
import { crests } from '../../src/lands/white/view/crests.ts';
import { WHITE } from '../../src/lands/white/sim/index.ts';

function setup() {
  const scene = new THREE.Scene();
  const hero = new Hero(scene);
  const frame: Frame = {
    world: new Game(7, WHITE).world,
    events: [],
    time: 0,
    dt: 1 / 60,
    calm: false,
    focus: { x: 0, y: 0 },
    lens: new THREE.PerspectiveCamera(),
  };
  const body = scene.children.find((child) => child instanceof THREE.Group)!;
  return { hero, body, frame, scene, top: frame.world.top };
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

test('blade trails follow travel speed and remaining blades, with no streaks in calm mode', () => {
  const { hero, scene, frame, top } = setup();
  const trails = scene.getObjectByName('blade trails') as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >;
  top.spin = 1;
  hero.update(frame);
  assert.equal(trails.visible, false);
  top.vx = 510;
  hero.update(frame);
  assert.equal(trails.visible, true);
  const full = trails.geometry.drawRange.count;
  assert.ok(full > 0);
  const alpha = trails.material.opacity;
  top.vx = 860;
  top.blades[2] = false;
  hero.update(frame);
  assert.ok(trails.material.opacity > alpha);
  assert.equal(trails.geometry.drawRange.count, (full * 5) / 6);
  frame.calm = true;
  hero.update(frame);
  assert.equal(trails.visible, false);
  assert.equal(trails.geometry.drawRange.count, 0);
});

test('the long land draws only nearby thieves and restores every eye, spike and cork on return', () => {
  const { frame } = setup();
  const scene = new THREE.Scene();
  const foes = new Foes(scene, crests);
  const { lens, world } = frame;
  lens.position.set(0, 500, 400);
  lens.lookAt(0, 0, 0);
  lens.updateMatrixWorld();
  world.foes = Array.from({ length: 28 }, (_, i) => ({
    ...world.foes[0]!,
    id: -100 - i,
    kind: i % 2 ? 'rival' : 'pod',
    x: i,
    y: 8000,
  }));
  const counts = () => scene.children.filter((o) => o instanceof THREE.InstancedMesh).map((o) => o.count);
  foes.update(frame);
  assert.deepEqual(counts(), [0, 0, 0, 0]);
  assert.equal(scene.children.length, 4);
  for (const foe of world.foes) foe.y = 0;
  foes.update(frame);
  assert.deepEqual(counts(), [56, 56, 28, 56]);
  const groups = scene.children.filter((o) => o instanceof THREE.Group);
  assert.equal(groups.length, 28);
  lens.position.z += 8000;
  lens.updateMatrixWorld();
  foes.update(frame);
  assert.deepEqual(counts(), [0, 0, 0, 0]);
  assert.ok(groups.every((group) => !group.visible));
  lens.position.z -= 8000;
  lens.updateMatrixWorld();
  foes.update(frame);
  assert.ok(groups.every((group) => group.visible));
  assert.deepEqual(counts(), [56, 56, 28, 56]);
  world.foes = [];
  foes.update(frame);
  assert.equal(scene.children.length, 4);
});

test('launch rolls around the belt, shrinks the ground shadow and springs back from the landing', () => {
  const { frame, body, scene, hero } = setup();
  const shadow = scene.getObjectByName('flight shadow')!;
  frame.world.thrown = 0;
  hero.update(frame);
  const start = body.position.y;
  frame.world.thrown = 1.3;
  hero.update(frame);
  assert.equal(body.position.y - start, 300);
  assert.ok(Math.cos(body.rotation.x) < -0.99);
  assert.ok(shadow.visible && shadow.scale.x < 0.6);
  assert.equal(shadow.position.z, frame.world.top.y);
  frame.calm = true;
  hero.update(frame);
  assert.ok(Math.abs(body.rotation.x) < 0.2);
  frame.calm = false;
  frame.world.thrown = -1;
  hero.update(frame);
  assert.equal(shadow.visible, false);
  assert.ok(body.scale.y < 0.8 && body.scale.x > 1);
  for (let i = 0; i < 65; i++) hero.update(frame);
  assert.equal(body.scale.y, 1);
  assert.equal(body.position.y, 2);
});

test('the puller opens, the guard raises a cell and the Fern Lake pair share mirrored curls', () => {
  const { frame } = setup();
  const scene = new THREE.Scene();
  const view = new Foes(scene, crests);
  frame.lens.position.set(0, 500, 400);
  frame.lens.lookAt(0, 0, 0);
  frame.lens.updateMatrixWorld();
  const ids = [-110, -116, -123, -125];
  frame.world.foes = ids.map((id) => {
    const foe = frame.world.foes.find((f) => f.id === id)!;
    return { ...foe, x: 0, y: 0 };
  });
  view.update(frame);
  const [bell, cell, skater, caller] = scene.children
    .filter((o) => o instanceof THREE.Group)
    .map((group) => group.children.at(-1)!) as [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Mesh];
  const width = bell.scale.x;
  const height = cell.position.y;
  for (const foe of frame.world.foes) {
    foe.mood = 'warning';
    foe.since = 0.325;
  }
  view.update(frame);
  assert.ok(bell.scale.x > width);
  assert.ok(cell.position.y > height);
  assert.ok(skater.geometry instanceof THREE.TubeGeometry && caller.geometry instanceof THREE.TubeGeometry);
  assert.equal(skater.scale.x, -caller.scale.x);
});
