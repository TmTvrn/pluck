// Ways for crystal to grow.
import * as THREE from 'three';
import { seededRandom } from '../../../../../math/index.ts';
import { cluster, facet, spar } from '../../../geometry/index.ts';

/** Turns from one spar to the next so that no two hide each other, in radians. */
const GOLDEN_TURN = 2.4;

/** A cluster of spars leaning out from one seat. */
export function druse(
  count: number,
  length: number,
  width: number,
  seed: number,
  sides = 6,
): THREE.BufferGeometry {
  const random = seededRandom(seed);
  const spars = Array.from({ length: count }, (_, i) => {
    const angle = i * GOLDEN_TURN + random();
    const outward = Math.sqrt(i / count);
    const sparLength = length * (1.05 - outward * 0.62) * (0.75 + random() * 0.5);
    const sparWidth = width * (0.7 + random() * 0.6) * (1 - outward * 0.35);
    const reach = outward * width * 2.3;
    const leanAxis = new THREE.Vector3(-Math.cos(angle), 0, -Math.sin(angle)).normalize();
    return spar(sparLength, sparWidth, sides, seed * 7 + i).applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(Math.sin(angle) * reach, -4, -Math.cos(angle) * reach),
        new THREE.Quaternion().setFromAxisAngle(leanAxis, -outward * 0.85),
        new THREE.Vector3(1, 1, 1),
      ),
    );
  });
  return cluster(spars);
}

/** Cubes grown through each other. */
export function cubes(count: number, size: number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed);
  const grown = Array.from({ length: count }, (_, i) => {
    const side = size * (1 - (i / count) * 0.6) * (0.8 + random() * 0.4);
    const angle = i * GOLDEN_TURN;
    const outward = i ? size * (0.35 + 0.5 * random()) : 0;
    const height = side * 0.35 + (i ? 0 : size * 0.12);
    return facet(
      new THREE.BoxGeometry(side, side, side)
        .rotateX(random() * 0.9)
        .rotateZ(random() * 0.9)
        .rotateY(random() * 3)
        .translate(Math.sin(angle) * outward, height, Math.cos(angle) * outward),
    );
  });
  return cluster(grown);
}

/** Flat blades fanned from one line. */
export function blades(count: number, length: number, width: number, seed: number): THREE.BufferGeometry {
  const random = seededRandom(seed);
  const fan = Array.from({ length: count }, (_, i) => {
    const across = (i / (count - 1) - 0.5) * 2;
    const bladeLength = length * (1 - Math.abs(across) * 0.45) * (0.85 + random() * 0.3);
    return spar(bladeLength, width, 4, seed * 5 + i)
      .scale(1, 1, 0.42)
      .rotateZ(-across * 0.72)
      .rotateY((random() - 0.5) * 0.5)
      .translate(across * width * 1.5, -4, (random() - 0.5) * width);
  });
  return cluster(fan);
}

/** A loose double-ended splinter that hangs in the air. */
export const splinter = (): THREE.BufferGeometry =>
  cluster([
    spar(30, 6, 5, 2).translate(0, -15, 0).rotateZ(0.2),
    spar(18, 5, 5, 8).rotateX(2.8).translate(3, 2, 2),
  ]);

/** A pane polished flush with the floor, so that the ground itself has depth. */
export const pane = (): THREE.BufferGeometry =>
  facet(new THREE.CylinderGeometry(30, 38, 9, 7, 1).scale(1, 1, 0.78).translate(0, -2.2, 0));
