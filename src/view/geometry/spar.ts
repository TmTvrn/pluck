import type * as THREE from 'three';
import { facet } from './facets.ts';
import type { Ring } from './loft.ts';
import { loft } from './loft.ts';

/** One upright crystal spar with a skewed, cut tip. Stands on y = 0. Each `seed` grows its own. */
export function spar(length: number, width: number, sides = 6, seed = 1): THREE.BufferGeometry {
  const chance = (i: number): number => {
    const noise = Math.sin((seed * 13.7 + i * 7.1) * 12.9898) * 43758.5453;
    return noise - Math.floor(noise);
  };
  const tip = Math.min(length * 0.6, width * (1.1 + chance(1)));
  const tipX = (chance(2) - 0.5) * width * 0.7;
  const tipZ = (chance(3) - 0.5) * width * 0.7;
  const step = (height: number, girth: number, offsetX = 0, offsetZ = 0, tilt = 0): Ring =>
    Array.from({ length: sides }, (_, i) => {
      const angle = -((i + 0.3 * chance(20 + i)) / sides) * Math.PI * 2;
      const radius = (0.82 + 0.3 * chance(10 + i)) * width * girth;
      const x = Math.sin(angle) * radius;
      const z = -Math.cos(angle) * radius;
      const lift = tilt * (x * (chance(4) - 0.5) + z * (chance(5) - 0.5));
      return [x + offsetX, height + lift, z + offsetZ] as const;
    });
  return facet(
    loft([
      step(length, 0.16, tipX, tipZ),
      step(length - tip, 0.86, 0, 0, 1.1),
      step(length * 0.45, 1),
      step(0, 0.86),
    ]),
  );
}
