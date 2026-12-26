import * as THREE from 'three';
import { TAU, smoothBetween } from '../../../../math/index.ts';
import { WELL_DISH } from '../../../sim/layout/index.ts';
import { fuse } from '../../geometry/index.ts';
import { dishDepthAt } from '../../ground/index.ts';
import { matte } from '../../materials/index.ts';
import type { DrawToy } from './toy.ts';
import { ToyMould } from './workshop.ts';
import type { Workshop } from './workshop.ts';

const MOST = 10;
const AROUND = 56;
const INWARD = 16;

/** The dish, one unit across its radius: ribs that wind down into the dark. */
function dish(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1, AROUND, INWARD);
  const positions = geometry.attributes.position!;
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3);
  for (let i = 0; i < positions.count; i++) {
    const angle = -(positions.getX(i) + 0.5) * TAU;
    const share = positions.getY(i) + 0.5;
    const radius = share * 1.1;
    const rib = Math.cos(angle * 7 + 9 * (1 - share) ** 0.8) * 0.5 + 0.5;
    const ribHeight = rib * 0.055 * smoothBetween(1, 0.7, radius) * smoothBetween(0, 0.3, radius);
    const lip = 0.03 * Math.exp(-(((radius - 1) / 0.05) ** 2));
    const base = radius <= 1 ? dishDepthAt(radius) : 0.012;
    positions.setXYZ(i, Math.sin(angle) * radius, base + ribHeight + lip, -Math.cos(angle) * radius);
    const light = 0.02 + 0.98 * smoothBetween(0.05, 1, radius) ** 1.5;
    const shade = light * (0.55 + 0.45 * rib);
    colors.setXYZ(i, shade, shade, shade);
  }
  turnInsideOut(geometry.index!);
  geometry.computeVertexNormals();
  closeSeam(geometry.attributes.normal!);
  geometry.setAttribute('color', colors);
  geometry.deleteAttribute('uv');
  return geometry;
}

/** Reverses every triangle: bending the plane into a dish left them facing down. */
function turnInsideOut(index: THREE.BufferAttribute): void {
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, first);
  }
}

/** Gives the two edges of the plane that meet the same normals, so that the join does not show. */
function closeSeam(normals: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): void {
  for (let row = 0; row <= INWARD; row++) {
    const start = row * (AROUND + 1);
    const end = start + AROUND;
    const { x, y, z } = new THREE.Vector3()
      .fromBufferAttribute(normals, start)
      .add(new THREE.Vector3().fromBufferAttribute(normals, end))
      .normalize();
    normals.setXYZ(start, x, y, z);
    normals.setXYZ(end, x, y, z);
  }
}

/** Well: a dish that turns, faster as it pulls, in a rubber rim. */
export function makeWell(workshop: Workshop): DrawToy {
  const dishes = workshop.make(dish(), {
    material: matte({ color: '#ffffff', vertexColors: true, surface: 'glaze', scale: 0.2 }),
    most: MOST,
    shadow: false,
  });
  const rims = workshop.make(
    fuse([{ geometry: new ToyMould(true).tyre(1.03, 0.055, 0.01), color: '#ffffff', tint: true }]),
    { material: workshop.rubber, most: MOST },
  );

  return ({ part, motion }, { dt, colors }) => {
    const { x, y, state, lit } = part;
    const radius = part.r * WELL_DISH;
    const pull = state > 3 ? Math.min(1, state / 460) : Math.min(1, state);
    motion.spin = (motion.spin + dt * (0.35 + 1.5 * pull)) % TAU;
    dishes.put(x, 0.4, y, motion.spin, radius, radius, radius, colors.ground, lit * 0.2);
    rims.put(x, 0, y, 0, radius, radius, radius, colors.main, lit * 0.5 + 0.12 * pull);
  };
}
