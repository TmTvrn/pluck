import type * as THREE from 'three';
import type { Part } from '../../white/view/index.ts';
import type { Flower } from '../sim/index.ts';
import { Heart } from './heart.ts';
import { Petals } from './petals.ts';

/** What stands in the middle of the Bud's bowl. */
export const budParts =
  (flower: Flower) =>
  (scene: THREE.Scene): Part[] => [new Heart(scene, flower), new Petals(scene, flower)];
