// Lamps in the ground that come on one after another, in rings or in a line, and sink back.
import type * as THREE from 'three';
import { TAU, clamp, pointAt } from '../../../../math/index.ts';
import type { Frame } from '../../stage/index.ts';
import { LampPool } from './lamp-pool.ts';
import { LAMP_SHAPE } from './lamp-shapes.ts';

const MOST_LAMPS = 190;
/** Seconds between one ring and the next, and between one lamp of a line and the next. */
const RING_DELAY = 0.055;
const LINE_DELAY = 0.045;

interface Lamp {
  x: number;
  y: number;
  /** Height of the ground there, once it is known. */
  ground?: number;
  angle: number;
  size: number;
  color: string;
  /** Below zero until its turn comes. */
  age: number;
  life: number;
}

export interface LampRings {
  radius: number;
  rings: number;
  color: string;
  /** Units between rings. */
  gap?: number;
  /** Units between lamps of one ring, roughly. */
  spacing?: number;
  size?: number;
  /** Run from the outermost ring to the innermost. */
  isInward?: boolean;
  life?: number;
}

export class GroundLamps {
  private readonly pool: LampPool;
  private readonly lamps: Lamp[] = [];
  constructor(scene: THREE.Object3D) {
    this.pool = new LampPool(scene, LAMP_SHAPE.bar(), MOST_LAMPS);
  }

  clear(): void {
    this.lamps.length = 0;
  }

  /** Rings of lamps running outward (or inward) from a place. */
  runRings(x: number, y: number, o: LampRings): void {
    const { radius, rings, color, gap = 24, spacing = 34, size = 5.4, isInward = false, life = 0.42 } = o;
    for (let ring = 0; ring < rings; ring++) {
      const ringRadius = radius + ring * gap;
      const count = clamp(Math.round((ringRadius * TAU) / spacing / 1.45), 6, 34);
      const offset = ((ring % 2) * Math.PI) / count;
      const turn = isInward ? rings - 1 - ring : ring;
      for (let i = 0; i < count; i++) {
        if (this.lamps.length >= MOST_LAMPS) return;
        const angle = offset + (i / count) * TAU;
        this.lamps.push({
          ...pointAt({ x, y }, angle, ringRadius),
          angle,
          size: size * 1.1 * (1 - ring * 0.1),
          color,
          age: -turn * RING_DELAY,
          life,
        });
      }
    }
  }

  /** A row of lamps running away from a place. */
  runLine(x: number, y: number, angle: number, count: number, color: string): void {
    for (let i = 0; i < count && this.lamps.length < MOST_LAMPS; i++) {
      const place = pointAt({ x, y }, angle, 26 + i * 22);
      this.lamps.push({ ...place, angle, size: 6.6 - i * 0.4, color, age: -i * LINE_DELAY, life: 0.4 });
    }
  }

  update(frame: Frame, dt: number): void {
    const { lamps, pool } = this;
    pool.begin();
    for (let i = lamps.length - 1; i >= 0; i--) {
      const lamp = lamps[i]!;
      lamp.age += dt;
      if (lamp.age >= lamp.life) {
        lamps[i] = lamps[lamps.length - 1]!;
        lamps.pop();
      } else if (lamp.age >= 0) this.draw(lamp, frame);
    }
    pool.end();
  }

  private draw(lamp: Lamp, frame: Frame): void {
    const { x, y, angle, size, color, age, life } = lamp;
    lamp.ground ??= frame.ground(x, y);
    const progress = age / life;
    const risen = Math.min(1, progress * 7) * (1 - progress ** 3);
    const width = size * (0.5 + 0.5 * risen);
    const thickness = size * 0.9 * risen + 0.05;
    const glow = 1.1 * (1 - progress);
    this.pool.put(x, lamp.ground + 0.4, y, angle, width, thickness, width * 2.6, color, glow);
  }
}
