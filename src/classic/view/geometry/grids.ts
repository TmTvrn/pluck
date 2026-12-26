// Surfaces made of a grid of points.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';

/** A grid of points placed by number, `rows` spans down each of `columns` spans across. */
export function grid(
  columns: number,
  rows: number,
  place: (column: number, row: number, point: THREE.Vector3) => void,
  isInsideOut = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const point = new THREE.Vector3();
  for (let column = 0; column <= columns; column++)
    for (let row = 0; row <= rows; row++) {
      place(column, row, point);
      positions.push(point.x, point.y, point.z);
    }
  for (let column = 0; column < columns; column++)
    for (let row = 0; row < rows; row++) {
      const here = column * (rows + 1) + row;
      const next = here + rows + 1;
      if (isInsideOut) indices.push(here, here + 1, next, here + 1, next + 1, next);
      else indices.push(here, next, here + 1, here + 1, next, next + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * A flat strip for a shader to bend into a ring: x is the angle, 0..TAU, z runs from `start` to 1 across it.
 */
export function ringStrip(columns: number, rows: number, start: number): THREE.BufferGeometry {
  const geometry = grid(columns, rows, (column, row, point) =>
    point.set((column / columns) * TAU, 0, start + (row / rows) * (1 - start)),
  );
  const normals = new Float32Array((columns + 1) * (rows + 1) * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return geometry;
}
