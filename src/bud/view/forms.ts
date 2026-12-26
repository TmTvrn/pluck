// How the garden's shapes are made: smooth skins from a formula, put together into one mesh with its colours painted on.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = readonly [number, number, number];

/** A skin over u and v from 0 to 1, with exact normals, so that a seam never shows. */
export function skin(
  across: number,
  along: number,
  at: (u: number, v: number) => Point,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const step = 0.002;
  const [a, b, c, d] = Array.from({ length: 4 }, () => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  for (let j = 0; j <= along; j++)
    for (let i = 0; i <= across; i++) {
      const [u, v] = [i / across, j / along];
      positions.push(...at(u, v));
      // Not right at a pole, where every direction is the same.
      const w = Math.min(1 - 3 * step, Math.max(3 * step, v));
      a.set(...at(u + step, w)).sub(b.set(...at(u - step, w)));
      c.set(...at(u, w + step)).sub(d.set(...at(u, w - step)));
      a.cross(c).normalize();
      normals.push(a.x, a.y, a.z);
      uvs.push(u, v);
      if (!i || !j) continue;
      const k = j * (across + 1) + i;
      index.push(k, k - 1, k - across - 2, k, k - across - 2, k - across - 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** A round stem through a formula, thinner towards its end. */
export function stem(
  at: (v: number) => Point,
  from: number,
  to: number,
  around = 6,
  along = 8,
): THREE.BufferGeometry {
  const [ahead, side, up] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  return skin(around, along, (u, v) => {
    const [x, y, z] = at(v);
    const [p, q] = [at(Math.min(1, v + 0.01)), at(Math.max(0, v - 0.01))];
    ahead.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize();
    side.crossVectors(ahead, up.set(0, 0, 1)).normalize();
    up.crossVectors(side, ahead);
    const angle = u * Math.PI * 2;
    const r = from + (to - from) * v;
    const [c, s] = [Math.cos(angle) * r, Math.sin(angle) * r];
    return [x + side.x * c + up.x * s, y + side.y * c + up.y * s, z + side.z * c + up.z * s];
  });
}

export type Paint = string | ((x: number, y: number, z: number, u: number, v: number) => string);

/** Paints every corner of a shape. */
export function dyed(shape: THREE.BufferGeometry, paint: Paint): THREE.BufferGeometry {
  const at = shape.getAttribute('position');
  const uv = shape.getAttribute('uv');
  const colours = new Float32Array(at.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < at.count; i++) {
    const place = [at.getX(i), at.getY(i), at.getZ(i), uv.getX(i), uv.getY(i)] as const;
    colour.set(typeof paint === 'string' ? paint : paint(...place)).toArray(colours, i * 3);
  }
  return shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}

export const together = (shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const whole = mergeGeometries([...shapes]);
  if (!whole) throw new Error('These shapes do not fit together');
  return whole;
};

/** A ball that may be squeezed, set down somewhere. */
export const ball = (
  r: number,
  [x, y, z]: Point,
  [sx, sy, sz]: Point = [1, 1, 1],
  fine = 16,
): THREE.BufferGeometry =>
  new THREE.SphereGeometry(r, fine, Math.max(3, Math.round(fine * 0.7))).scale(sx, sy, sz).translate(x, y, z);
