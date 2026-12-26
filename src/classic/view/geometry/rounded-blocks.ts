// Blocks with soft bevels and few triangles, straight or curved.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';

type Triple = [number, number, number];

interface Block {
  /** Along x, y and z. */
  size: Triple;
  bevel: number;
  /** Cuts along x, so that it can follow a curve. */
  spans?: number;
  /** Where a point along x and z really goes, and how far it is turned there. */
  curve?: (x: number, z: number) => { x: number; z: number; turn: number };
}

/** A soft-edged block: width along x, height along y, depth along z, standing on y = 0. */
export const slab = (width: number, height: number, depth: number, bevel = 5): THREE.BufferGeometry =>
  roundedBlock({ size: [width, height, depth], bevel }).translate(0, height / 2, 0);

/**
 * A soft-edged slab of a circle: centre line at `radius`, `halfAngle` radians each way from angle 0 (-z). Its
 * origin is the circle's centre, so one cell shape serves a whole ring.
 */
export function arcSlab(
  radius: number,
  thickness: number,
  halfAngle: number,
  height: number,
  bevel = 5,
): THREE.BufferGeometry {
  return roundedBlock({
    size: [2 * halfAngle * radius, height, thickness],
    bevel,
    spans: Math.max(2, Math.ceil(halfAngle * 10)),
    curve: (x, z) => {
      const turn = x / radius;
      const out = radius - z;
      return { x: Math.sin(turn) * out, z: -Math.cos(turn) * out, turn };
    },
  }).translate(0, height / 2, 0);
}

/** For each pair of faces: the axis they look along, then the two axes across them. */
const FACES = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
] as const;

/** Centred on the origin. */
function roundedBlock({ size, bevel, spans = 1, curve }: Block): THREE.BufferGeometry {
  const half = size.map((length) => length / 2) as Triple;
  const radius = Math.min(bevel, half[0] - 0.01, half[1] - 0.01, half[2] - 0.01);
  const cuts = half.map((length, axis) => cutsAlong(length, radius, axis === 0 ? spans : 1, bevel));
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const addVertex = (corner: Triple): void => {
    let { point, normal } = roundOff(corner, half, radius);
    if (curve) ({ point, normal } = alongCurve(point, normal, curve));
    positions.push(...point);
    normals.push(...normal);
  };
  for (const [facing, across, up] of FACES)
    for (const side of [-1, 1]) {
      const first = positions.length / 3;
      for (const upwards of cuts[up]!)
        for (const sideways of cuts[across]!) {
          const corner: Triple = [0, 0, 0];
          corner[facing] = side * half[facing];
          corner[across] = sideways;
          corner[up] = upwards;
          addVertex(corner);
        }
      addFace(indices, first, cuts[across]!.length, cuts[up]!.length, side > 0);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

/** Cut positions along one axis: tight at the rounded ends, `spans` between. Small bevels get fewer steps. */
function cutsAlong(half: number, radius: number, spans: number, bevel: number): number[] {
  const steps = bevel > 3 ? [0, 0.38, 0.72, 1] : bevel > 2.5 ? [0, 0.6, 1] : [0, 1];
  const end = steps.map((t) => half - radius * (1 - t));
  const middle = Array.from(
    { length: Math.max(0, spans - 1) },
    (_, i) => (half - radius) * (-1 + (2 * (i + 1)) / spans),
  );
  return [...end.map((cut) => -cut).reverse(), ...middle, ...end];
}

/** Moves a point of the sharp box in to the rounded surface. */
function roundOff(corner: Triple, half: Triple, radius: number): { point: Triple; normal: Triple } {
  const core = corner.map((v, axis) => clamp(v, -half[axis]! + radius, half[axis]! - radius));
  const out = corner.map((v, axis) => v - core[axis]!);
  const length = Math.sqrt(out[0]! ** 2 + out[1]! ** 2 + out[2]! ** 2) || 1;
  return {
    point: core.map((v, axis) => v + (out[axis]! / length) * radius) as Triple,
    normal: out.map((v) => v / length) as Triple,
  };
}

function alongCurve(
  point: Triple,
  normal: Triple,
  curve: NonNullable<Block['curve']>,
): { point: Triple; normal: Triple } {
  const { x, z, turn } = curve(point[0], point[2]);
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  return {
    point: [x, point[1], z],
    normal: [normal[0] * cos - normal[2] * sin, normal[1], normal[0] * sin + normal[2] * cos],
  };
}

function addFace(indices: number[], first: number, across: number, up: number, isFront: boolean): void {
  for (let row = 0; row < up - 1; row++)
    for (let column = 0; column < across - 1; column++) {
      const here = first + row * across + column;
      const above = here + across;
      if (isFront) indices.push(here, here + 1, above + 1, here, above + 1, above);
      else indices.push(here, above + 1, here + 1, here, above, above + 1);
    }
}
