import * as THREE from 'three';
import type { Lamp } from '../../../model/index.ts';
import type { InstancePool } from '../../geometry/index.ts';
import type { ToyColors } from './toy-colors.ts';

export type DrawLamp = (lamp: Lamp, colors: ToyColors) => void;

/** Lamp: a lens the colour of the ground, that turns the colour of crystal as it lights. */
export function makeLamp(lenses: InstancePool): DrawLamp {
  const color = new THREE.Color();
  return ({ x, y, on }, { ground, crystal }) => {
    color
      .copy(ground)
      .multiplyScalar(1.15)
      .lerp(crystal, 0.12 + 0.88 * on);
    lenses.put(x, -0.5, y, 0, 1, 1, 1, color, on * 1.1);
  };
}
