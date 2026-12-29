// Shapes everything at home is made of: turned on a wheel, fat and round, joined into one piece each.
import * as THREE from 'three';
import { TINTS } from '../../../engine/model/index.ts';
import type { Outline } from '../../../engine/view/index.ts';
import { TINT_COLORS, TINT_VIAS, awake, turned } from '../../../engine/view/index.ts';
import { pales } from './pale.ts';

export type Piece = readonly [THREE.BufferGeometry, THREE.ColorRepresentation];

/** The colour at a place between 0 red and 4 violet. */
export function tintOf(tint: number): THREE.Color {
  const low = Math.floor(tint);
  return new THREE.Color(tint > low ? TINT_VIAS[low]! : TINT_COLORS[TINTS[low]!]);
}

/** Turned on the wheel, round enough to be seen from close by. The very middle may be 0 or less. */
export const thrown = (outline: Outline, sides = 48): THREE.BufferGeometry =>
  turned(
    outline.map(([out, up]) => [Math.max(0.01, out), up]),
    sides,
  );

export const ball = (r: number, fine = 20): THREE.BufferGeometry =>
  new THREE.SphereGeometry(r, fine, Math.round(fine * 0.7));

/** Moves, turns and sizes some pieces together. */
export function put(
  pieces: readonly Piece[],
  { x = 0, y = 0, z = 0, turn = 0, tip = 0, size = 1 }: Record<string, number> = {},
): Piece[] {
  const matrix = new THREE.Matrix4()
    .makeTranslation(x, y, z)
    .multiply(new THREE.Matrix4().makeRotationY(turn))
    .multiply(new THREE.Matrix4().makeRotationX(tip))
    .multiply(new THREE.Matrix4().makeScale(size, size, size));
  return pieces.map(([shape, colour]) => [shape.applyMatrix4(matrix), colour] as const);
}

export function glazed(colours = true): THREE.MeshPhysicalMaterial {
  return pales(Object.assign(awake('#ffffff'), { vertexColors: colours }));
}
