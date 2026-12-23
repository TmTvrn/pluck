// Rounded boxes with enough cuts to be bent, and a unit box that a shader can blow up to any size and bevel.
import * as THREE from 'three';

/** One cut along an axis: how far along, -1..1, and how far round the bevel, -1..1, where 0 is the flat. */
type Cut = readonly [along: number, round: number];

interface Size {
  half: THREE.Vector3;
  bevel: number;
}

/** A soft-edged sheet: x across, y thick, z along, centred. */
export const sheet = (
  width: number,
  thickness: number,
  length: number,
  bevel: number,
  spansAcross: number,
  spansAlong: number,
): THREE.BufferGeometry =>
  box(cuts(spansAcross), cuts(1, 2), cuts(spansAlong), true, {
    half: new THREE.Vector3(width / 2, thickness / 2, length / 2),
    bevel,
  });

/**
 * A rounded box without a bottom, for a shader to size: position holds which corner, or how far along; normal
 * is the way out.
 */
export const boxTemplate = (isCoarse: boolean): THREE.BufferGeometry =>
  isCoarse
    ? box(cuts(3, 1), cuts(1, 1, false), cuts(1, 1), false)
    : box(cuts(8), cuts(1, 3, false), cuts(1), false);

function cuts(spans: number, bevelSteps = 3, hasLowerBevel = true): Cut[] {
  const list: Cut[] = [];
  if (hasLowerBevel) for (let i = 0; i <= bevelSteps; i++) list.push([-1, -1 + i / bevelSteps]);
  else list.push([-1, 0]);
  for (let i = 1; i < spans; i++) list.push([-1 + (2 * i) / spans, 0]);
  for (let i = 0; i <= bevelSteps; i++) list.push([1, i / bevelSteps]);
  return list;
}

/** How far a point round the bevel leans out, if it leans 1 along the face. */
const lean = (cut: Cut): number => Math.tan((cut[1] * Math.PI) / 4);

function box(
  alongX: Cut[],
  alongY: Cut[],
  alongZ: Cut[],
  hasBottom: boolean,
  size?: Size,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const point = new THREE.Vector3();
  const out = new THREE.Vector3();
  const addFace = (us: Cut[], vs: Cut[], isFlipped: boolean, place: (u: Cut, v: Cut) => void): void => {
    const first = positions.length / 3;
    for (const u of us)
      for (const v of vs) {
        place(u, v);
        const length = Math.hypot(out.x, out.y, out.z);
        out.set(out.x / length, out.y / length, out.z / length);
        if (size) blowUp(point, out, size);
        positions.push(point.x, point.y, point.z);
        normals.push(out.x, out.y, out.z);
      }
    for (let i = 0; i < us.length - 1; i++)
      for (let j = 0; j < vs.length - 1; j++) {
        const here = first + i * vs.length + j;
        const next = here + vs.length;
        if (isFlipped) indices.push(here, next, here + 1, here + 1, next, next + 1);
        else indices.push(here, here + 1, next, here + 1, next + 1, next);
      }
  };
  for (const side of hasBottom ? [1, -1] : [1])
    addFace(alongX, alongZ, side < 0, (x, z) => {
      point.set(x[0], side, z[0]);
      out.set(lean(x), side, lean(z));
    });
  for (const side of [-1, 1]) {
    addFace(alongX, alongY, side > 0, (x, y) => {
      point.set(x[0], y[0], side);
      out.set(lean(x), lean(y), side);
    });
    addFace(alongZ, alongY, side < 0, (z, y) => {
      point.set(side, y[0], z[0]);
      out.set(side, lean(y), lean(z));
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function blowUp(point: THREE.Vector3, out: THREE.Vector3, { half, bevel }: Size): void {
  point.x = point.x * (half.x - bevel) + out.x * bevel;
  point.y = point.y * (half.y - bevel) + out.y * bevel;
  point.z = point.z * (half.z - bevel) + out.z * bevel;
}
