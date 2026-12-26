// What flies when silk parts, wool comes off or a cushion is hit: soft tufts that hang in the air a moment, and snips of yarn.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { SILKS, fluff, wool } from './wool.ts';
import { Many } from '../../../engine/view/index.ts';

const MOST = 150;

interface Bit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  lasts: number;
  size: number;
  isSnip: boolean;
  tint: THREE.Color;
}

export class Lint implements Part {
  private readonly bits: Bit[] = [];
  private readonly tufts: Many;
  private readonly snips: Many;
  /** The same dice every time, but only for the picture. */
  private dice = 1;

  constructor(scene: THREE.Scene) {
    this.tufts = new Many(scene, fluff(4, 14, 5, '#d8d0e4', '#ffffff', 1, 1), wool(), MOST, false);
    // A little hook of yarn.
    const hook = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        [
          [-12, 0, 0],
          [-5, 6, 2],
          [4, 3, -2],
          [9, -5, 1],
          [3, -9, 3],
        ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
      ),
      12,
      2.8,
      6,
    );
    this.snips = new Many(scene, hook, new THREE.MeshStandardMaterial({ roughness: 0.8 }), MOST, false);
  }

  private roll(): number {
    this.dice = (this.dice * 16807) % 2147483647;
    return this.dice / 2147483647;
  }

  private burst(x: number, z: number, many: number, speed: number, tint: THREE.Color, snips: number): void {
    for (let i = 0; i < many; i++) {
      if (this.bits.length >= MOST) this.bits.shift();
      const angle = this.roll() * TAU;
      const fast = speed * (0.3 + 0.7 * this.roll());
      this.bits.push({
        x: x + Math.cos(angle) * 8,
        y: 34,
        z: z + Math.sin(angle) * 8,
        vx: Math.cos(angle) * fast,
        vy: 120 + 260 * this.roll(),
        vz: Math.sin(angle) * fast,
        age: 0,
        lasts: 0.7 + this.roll() * 0.9,
        size: 0.7 + this.roll() * 0.9,
        isSnip: this.roll() < snips,
        tint,
      });
    }
  }

  update({ world, events, dt, time, calm }: Frame): void {
    const share = calm ? 0.4 : 1;
    for (const { type, x, y, tint = 0, size = 0.5, n = 0 } of events) {
      const color = SILKS[tint % 5]!;
      if (type === 'thread-snap') this.burst(x, y, 16 * share, 420, color, 0.7);
      else if (type === 'unravel') this.burst(x, y, 5 * share, 300, color, 0.8);
      else if (type === 'thread-hum' && size > 0.55) this.burst(x, y, 4 * share, 160, SILKS[n % 5]!, 0);
      else if (type === 'foe-block' && Math.hypot(x, y) < 1200) this.burst(x, y, 1, 140, color, 0);
      else if (type === 'foe-burst') this.burst(x, y, 12 * share, 380, SILKS[world.foes.length % 5]!, 0.3);
      else if (type === 'ring-gone') this.burst(x, y, 40 * share, 760, color, 0.6);
    }
    this.tufts.begin();
    this.snips.begin();
    for (const bit of this.bits) {
      bit.age += dt;
      // Tufts have air under them, snips fall.
      const drag = Math.exp(-(bit.isSnip ? 1.4 : 3.4) * dt);
      bit.vx *= drag;
      bit.vz *= drag;
      bit.vy = bit.vy * drag - (bit.isSnip ? 720 : 190) * dt;
      bit.x += bit.vx * dt;
      bit.z += bit.vz * dt;
      bit.y = Math.max(8, bit.y + bit.vy * dt);
      const size = bit.size * Math.min(1, (bit.lasts - bit.age) * 4);
      if (size <= 0) continue;
      (bit.isSnip ? this.snips : this.tufts).put(
        [bit.x + (bit.isSnip ? 0 : 6 * Math.sin(time * 5 + bit.size * 40)), bit.y, bit.z],
        [bit.age * 5 + bit.size * 9, bit.age * 4, bit.age * 3],
        [size, size, size],
        bit.tint,
      );
    }
    while (this.bits[0] && this.bits[0].age >= this.bits[0].lasts) this.bits.shift();
    this.tufts.end();
    this.snips.end();
  }
}
