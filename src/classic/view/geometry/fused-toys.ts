// A toy of many materials in a single draw.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Surface } from '../../theme/index.ts';
import { SURFACE_ID } from '../materials/index.ts';
import { cluster, stripped } from './merging.ts';

/** One piece of a toy: a shape with its own colour and surface. */
export interface ToyPiece {
  geometry: THREE.BufferGeometry;
  color: THREE.ColorRepresentation;
  surface?: Surface;
  /** Lets instanceColor dye it. */
  tint?: boolean;
  /** Shades it where it meets the ground: how dark, up to what height. */
  foot?: [number, number];
}

/** Fuses pieces into one geometry for matte({ color: '#fff', mixed: true }). */
export const fuse = (pieces: readonly ToyPiece[]): THREE.BufferGeometry => cluster(pieces.map(dressed));

function dressed(piece: ToyPiece): THREE.BufferGeometry {
  const shape = stripped(piece.geometry);
  const height = shape.attributes.position!;
  const count = height.count;
  const color = new THREE.Color(piece.color);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const shade = piece.foot ? 1 - piece.foot[0] * (1 - clamp(height.getY(i) / piece.foot[1], 0, 1)) : 1;
    colors[i * 3] = color.r * shade;
    colors[i * 3 + 1] = color.g * shade;
    colors[i * 3 + 2] = color.b * shade;
  }
  const same = (value: number): THREE.BufferAttribute =>
    new THREE.BufferAttribute(new Float32Array(count).fill(value), 1);
  shape.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  shape.setAttribute('aFeel', same(SURFACE_ID[piece.surface ?? 'rubber']));
  shape.setAttribute('aTint', same(piece.tint ? 1 : 0));
  return shape;
}
