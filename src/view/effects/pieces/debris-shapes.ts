// The shapes that fly: what each crystal bursts into, and crumbs, tufts, lumps and filings.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Power } from '../../../model/index.ts';
import { facet, slab } from '../../geometry/index.ts';

export type Point3 = readonly [number, number, number];

/** Fragments are cut ten units across, so facets keep their bright edges at any size. */
export const FRAGMENT_SIZE = 10;
/** Torn lumps are twenty units each way. */
export const LUMP_SIZE = 20;

/** The smallest solid round some points. */
export const hull = (points: readonly Point3[]): THREE.BufferGeometry =>
  new ConvexGeometry(points.map((point) => new THREE.Vector3(...point)));

const fragment = (points: readonly Point3[]): THREE.BufferGeometry =>
  facet(hull(points).scale(FRAGMENT_SIZE, FRAGMENT_SIZE, FRAGMENT_SIZE));

const cloverLeafEdge = (height: number): Point3[] =>
  Array.from({ length: 7 }, (_, i) => {
    const angle = (i / 7) * Math.PI * 2;
    return [Math.cos(angle) * 0.62 + 0.35, height, Math.sin(angle) * 0.62] as const;
  });

/** What is left of each cut when it bursts: a corner of the cube, a blade of the trillion, a needle, a wedge of the brilliant, a leaf of the clover. */
export const FRAGMENT_SHAPE: Record<Power, () => THREE.BufferGeometry> = {
  push: () =>
    fragment([
      [-0.7, -0.7, -0.7],
      [0.9, -0.7, -0.7],
      [-0.7, 0.9, -0.7],
      [-0.7, -0.7, 0.9],
      [0.3, 0.3, -0.7],
      [-0.7, 0.4, 0.3],
      [0.4, -0.7, 0.35],
    ]),
  split: () =>
    fragment([
      [0, 0.12, -1.2],
      [0.85, 0, 0.6],
      [-0.7, 0, 0.5],
      [0, 0.34, 0],
      [0.1, -0.3, 0.05],
    ]),
  bore: () =>
    fragment([
      [0, 0, -1.7],
      [0.3, 0.1, -0.5],
      [-0.22, 0.24, -0.3],
      [0.05, -0.28, -0.4],
      [0.24, 0.1, 0.8],
      [-0.2, 0.05, 0.9],
      [0.02, 0.02, 1.4],
    ]),
  burst: () =>
    fragment([
      [0, -0.9, 0],
      [0, 0.35, 0],
      [0.9, 0.12, 0.42],
      [0.9, 0.12, -0.42],
      [0.62, 0.42, 0.22],
      [0.62, 0.42, -0.22],
      [1, -0.05, 0],
    ]),
  mend: () =>
    fragment([
      [-0.9, 0, 0],
      ...cloverLeafEdge(0.16),
      ...cloverLeafEdge(-0.16),
      [0.3, 0.36, 0],
      [0.3, -0.36, 0],
    ]),
};

/** A crumb of rubber: no two sides alike, no hard edge. */
export const crumbShape = (): THREE.BufferGeometry =>
  dentedBall((point) => {
    const swell =
      0.86 + 0.2 * Math.sin(point.x * 2.7 + 1) * Math.cos(point.y * 2.3) + 0.14 * Math.sin(point.z * 3.1 + 2);
    return [point.x * swell * 1.12, point.y * swell * 0.82, point.z * swell];
  });

/** A tuft: a few pinched folds, light enough to blow about. */
export const tuftShape = (): THREE.BufferGeometry =>
  dentedBall((point) => {
    const swell = 0.72 + 0.4 * Math.abs(Math.sin(point.x * 4 + point.y * 5));
    return [point.x * swell, point.y * swell * 0.55, point.z * swell];
  });

/** Its normals are those of a ball, so it reads as one soft body although its corners are not shared. */
function dentedBall(dent: (point: THREE.Vector3) => Point3): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const positions = geometry.attributes.position!;
  const normals = new Float32Array(positions.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    positions.setXYZ(i, ...dent(point.fromBufferAttribute(positions, i)));
    point
      .fromBufferAttribute(positions, i)
      .normalize()
      .toArray(normals, i * 3);
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}

/** A torn piece of a rubber wall: soft corners, no two faces square. */
export function lumpShape(): THREE.BufferGeometry {
  const geometry = slab(LUMP_SIZE, LUMP_SIZE, LUMP_SIZE, 6.5).translate(0, -LUMP_SIZE / 2, 0);
  const positions = geometry.attributes.position!;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    positions.setXYZ(i, x * (1 + y * 0.014) + z * 0.16, y * (1 - x * 0.012), z * (1 - y * 0.01 + x * 0.008));
  }
  return geometry;
}

/** A sliver of steel, pointing the way it flies. */
export const filingShape = (): THREE.BufferGeometry =>
  hull([
    [0, 0, -1],
    [0.16, 0.05, 0.1],
    [-0.12, 0.13, 0],
    [-0.04, -0.16, 0.05],
    [0, 0, 0.7],
  ]);
