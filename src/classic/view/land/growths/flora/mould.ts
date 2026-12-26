// The basic shapes that plants are put together from, at any level of detail.
import * as THREE from 'three';
import { TAU } from '../../../../../math/index.ts';
import { lathe, tube } from '../../../geometry/index.ts';

export class Mould {
  /** 1 for play, less for the same shape seen from very far. */
  constructor(private readonly detail: number) {}

  /** How many sides to give something that has `count` at full detail. */
  sides(count: number, least: number): number {
    return Math.max(least, Math.round(count * this.detail));
  }

  /** Spins a profile of [radius, height] corners about the upright axis. A corner may bring its own rounding. */
  lathe(profile: readonly (readonly number[])[], round: number, sides: number): THREE.BufferGeometry {
    if (this.detail >= 1) return lathe(profile, round, sides);
    const sharpProfile = profile.map(([radius, height]) => [radius!, height!]);
    return lathe(sharpProfile, 0, this.sides(sides, this.detail < 0.4 ? 4 : 7));
  }

  tube(
    points: readonly (readonly [number, number, number])[],
    thickness: number,
    along: number,
    around: number,
  ): THREE.BufferGeometry {
    const path = points.map((point) => new THREE.Vector3(...point));
    return tube(path, thickness, false, this.sides(along, 5), this.sides(around, 5));
  }

  /** A ring, or an arc of one, standing upright. */
  hoop(radius: number, thickness: number, around: number, along: number, arc = TAU): THREE.BufferGeometry {
    return new THREE.TorusGeometry(radius, thickness, this.sides(around, 4), this.sides(along, 7), arc);
  }

  ball(
    radius: number,
    [x, y, z]: readonly [number, number, number],
    flatness = 1,
    sides = 16,
  ): THREE.BufferGeometry {
    return new THREE.SphereGeometry(radius, this.sides(sides, 6), this.sides(sides * 0.6, 3))
      .scale(1, flatness, 1)
      .translate(x, y, z);
  }
}
