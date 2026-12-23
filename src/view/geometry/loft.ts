// Solids skinned over rings of points.
import * as THREE from 'three';

type Point = readonly [x: number, y: number, z: number];
export type Ring = readonly Point[];

/**
 * A ring of `count` points at one height, anticlockwise from above. `radius` may depend on the angle;
 * `offset` is in points.
 */
export const ring = (
  count: number,
  height: number,
  radius: number | ((angle: number) => number),
  offset = 0,
): Ring =>
  Array.from({ length: count }, (_, i) => {
    const angle = -((i + offset) / count) * Math.PI * 2;
    const out = typeof radius === 'number' ? radius : radius(angle);
    return [Math.sin(angle) * out, height, -Math.cos(angle) * out] as const;
  });

/**
 * Skins rings of equal count from top to bottom, capping both ends. Rings run anticlockwise seen from the
 * top.
 */
export function loft(rings: readonly Ring[]): THREE.BufferGeometry {
  const positions: number[] = [];
  const addTriangle = (a: Point, b: Point, c: Point): void => {
    positions.push(...a, ...b, ...c);
  };
  const addCap = (end: Ring, isTop: boolean): void => {
    const middle = centreOf(end);
    end.forEach((point, i) => {
      const next = end[(i + 1) % end.length]!;
      if (isTop) addTriangle(middle, point, next);
      else addTriangle(middle, next, point);
    });
  };
  addCap(rings[0]!, true);
  for (let i = 0; i < rings.length - 1; i++) {
    const upper = rings[i]!;
    const lower = rings[i + 1]!;
    upper.forEach((point, j) => {
      const next = (j + 1) % upper.length;
      addTriangle(point, lower[j]!, lower[next]!);
      addTriangle(point, lower[next]!, upper[next]!);
    });
  }
  addCap(rings[rings.length - 1]!, false);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

function centreOf(points: Ring): Point {
  const mean = (axis: 0 | 1 | 2): number =>
    points.reduce((sum, point) => sum + point[axis], 0) / points.length;
  return [mean(0), mean(1), mean(2)];
}
