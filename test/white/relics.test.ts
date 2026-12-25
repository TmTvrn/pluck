import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { heightAt, outside } from '../../src/white/model/index.ts';
import { Game } from '../../src/white/sim/index.ts';
import { PaintTexture } from '../../src/white/view/ground.ts';
import { Relics } from '../../src/white/view/relics.ts';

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
  const stone = scene.children[0] as THREE.Mesh<THREE.BufferGeometry>;
  const place = stone.geometry.getAttribute('position');
  const normal = stone.geometry.getAttribute('normal');
  let [up, down] = [0, 0];
  for (let i = 0; i < place.count; i++) {
    if (place.getY(i) < heightAt(place.getX(i), place.getZ(i)) + 20) continue;
    if (normal.getY(i) > 0.7) up++;
    if (normal.getY(i) < -0.7) down++;
  }
  assert.ok(up > 100 && down === 0, `${up} up, ${down} down`);
});
