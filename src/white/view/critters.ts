// Small porcelain animals up on the banks. They are never where you play. They wake with their ground, and they watch.
import * as THREE from 'three';
import { seededRandom } from '../../math/index.ts';
import { BOUNDS, heightAt, outside } from '../model/index.ts';
import { INK, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

const COUNT = 70;

export class Critters implements Part {
  private readonly all: {
    group: THREE.Group;
    skin: THREE.MeshPhysicalMaterial;
    tint: THREE.Color;
    beat: number;
  }[] = [];
  private cheer = 0;

  constructor(scene: THREE.Scene) {
    const random = seededRandom(9);
    const body = new THREE.SphereGeometry(17, 24, 16).scale(1.15, 0.95, 1).translate(0, 15, 0);
    const ear = new THREE.CapsuleGeometry(3.6, 17, 6, 12).translate(0, 36, 0);
    const eye = new THREE.SphereGeometry(2.6, 12, 8);
    const ink = porcelain(INK);
    while (this.all.length < COUNT) {
      const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
      const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
      const out = outside(x, y);
      if (out < 90 || out > 260) continue;
      const skin = porcelain();
      const group = new THREE.Group();
      group.add(new THREE.Mesh(body, skin));
      for (const side of [-1, 1]) {
        const one = new THREE.Mesh(ear, skin);
        one.position.z = side * 6;
        one.rotation.x = side * 0.22;
        const spot = new THREE.Mesh(eye, ink);
        spot.position.set(17, 20, side * 6);
        group.add(one, spot);
      }
      group.position.set(x, heightAt(x, y) - 2, y);
      group.traverse((item) => {
        item.castShadow = true;
      });
      scene.add(group);
      const tint = tintColor(x, y).lerp(new THREE.Color('#fff'), 0.45);
      this.all.push({ group, skin, tint, beat: random() * 6 });
    }
  }

  update({ world, events, dt, time }: Frame): void {
    const { top, paint } = world;
    for (const { type } of events)
      if (type === 'arc-burst' || type === 'foe-burst' || type === 'boss-hit') this.cheer = 1;
    this.cheer *= Math.exp(-1.4 * dt);
    for (const { group, skin, tint, beat } of this.all) {
      const { x, z } = group.position;
      const column = Math.floor((x - BOUNDS.x0) / paint.cell);
      const row = Math.floor((z - BOUNDS.y0) / paint.cell);
      const awake = world.boss.mood === 'freed' ? 1 : nearestColour(paint.amount, paint.columns, column, row);
      skin.color.set('#f4eff2').lerp(tint, awake);
      const hop = awake > 0.3 ? Math.abs(Math.sin(time * 5 + beat)) * (3 + 26 * this.cheer) : 0;
      group.children.forEach((child) => (child.position.y = child.userData.y ??= child.position.y));
      group.position.y = heightAt(x, z) - 2 + hop;
      if (awake > 0.3) group.rotation.y = -Math.atan2(top.y - z, top.x - x);
    }
  }
}

/** Colour reaches the floor before the banks, so look a few squares round. */
function nearestColour(amount: Float32Array, columns: number, column: number, row: number): number {
  let most = 0;
  for (const [dx, dy] of [
    [0, 0],
    [7, 0],
    [-7, 0],
    [0, 7],
    [0, -7],
  ] as const)
    most = Math.max(most, amount[(row + dy) * columns + column + dx] ?? 0);
  return most;
}
