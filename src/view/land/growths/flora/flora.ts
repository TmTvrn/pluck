import * as THREE from 'three';
import type { ToyPiece } from '../../../geometry/index.ts';
import type { Mould } from './mould.ts';

/** Draws a plant of rubber, foam or cord, about 40 units across, standing on y = 0. */
export type PlantShape = (mould: Mould) => ToyPiece[];

/** What grows in one land. Nothing in here has a name in our world; the names say what it does. */
export interface Flora {
  /** Big things for the wilds, one about as common as the other. */
  tall: readonly [PlantShape, PlantShape];
  /** A small thing for open ground. */
  low: PlantShape;
  /** How this land's crystal grows. */
  crystal: () => THREE.BufferGeometry;
}

/** `color`, some of the way toward another. */
export const mixed = (color: string, share: number, other = '#ffffff'): string =>
  `#${new THREE.Color(color).lerp(new THREE.Color(other), share).getHexString()}`;
