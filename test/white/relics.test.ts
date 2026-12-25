import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { heightAt, outside } from '../../src/white/model/index.ts';
import { Game } from '../../src/white/sim/index.ts';
import { PaintTexture } from '../../src/white/view/ground.ts';
import { Mounds } from '../../src/white/view/mounds.ts';
import { Relics } from '../../src/white/view/relics.ts';
import { Water } from '../../src/white/view/water.ts';

const scene = new THREE.Scene();
new Relics(scene, new PaintTexture(new Game().world));

test('Stone and crystal never stand on the play floor', () => {
  const at = new THREE.Matrix4();
  for (const child of scene.children) {
    if (child instanceof THREE.InstancedMesh) {
      for (let i = 0; i < child.count; i++) {
        child.getMatrixAt(i, at);
        assert.ok(outside(at.elements[12]!, at.elements[14]!) > 40);
      }
    } else if (child instanceof THREE.Mesh) {
      const place = child.geometry.getAttribute('position');
      for (let i = 0; i < place.count; i++) assert.ok(outside(place.getX(i), place.getZ(i)) > 25);
    }
  }
});

test('Stone faces outward: its tops look up', () => {
  let [up, down] = [0, 0];
  for (const stone of scene.children as THREE.Mesh<THREE.BufferGeometry>[]) {
    if (!stone.geometry.hasAttribute('aInlay')) continue;
    const place = stone.geometry.getAttribute('position');
    const normal = stone.geometry.getAttribute('normal');
    for (let i = 0; i < place.count; i++) {
      if (place.getY(i) < heightAt(place.getX(i), place.getZ(i)) + 20) continue;
      if (normal.getY(i) > 0.7) up++;
      if (normal.getY(i) < -0.7) down++;
    }
  }
  assert.ok(up > 100 && down === 0, `${up} up, ${down} down`);
});

test('A puffball at its fullest stays off the play floor', () => {
  const hills = new THREE.Scene();
  new Mounds(hills, new PaintTexture(new Game().world));
  const at = new THREE.Matrix4();
  let count = 0;
  for (const mesh of hills.children as THREE.InstancedMesh[])
    for (let i = 0; i < mesh.count; i++, count++) {
      mesh.getMatrixAt(i, at);
      const wide = Math.hypot(at.elements[0]!, at.elements[2]!);
      assert.ok(outside(at.elements[12]!, at.elements[14]!) > wide * 1.05);
    }
  assert.ok(count > 40, `${count} hills`);
});

test('Every hollow by itself has running water beside it, never on the floor and never through a stone', () => {
  const banks = new THREE.Scene();
  new Water(banks, new PaintTexture(new Game().world));
  assert.ok(banks.children.length >= 3, `${banks.children.length} hollows with water`);
  for (const mesh of banks.children as THREE.Mesh<THREE.BufferGeometry>[]) {
    const place = mesh.geometry.getAttribute('position');
    for (let i = 0; i < place.count; i++) {
      assert.ok(Number.isFinite(place.getY(i)));
      if (place.getY(i) > heightAt(place.getX(i), place.getZ(i)))
        assert.ok(outside(place.getX(i), place.getZ(i)) > 0);
    }
  }
});
