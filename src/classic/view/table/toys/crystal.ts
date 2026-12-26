import * as THREE from 'three';
import type { Power } from '../../../model/index.ts';
import { POWERS } from '../../../model/index.ts';
import { POWER_COLOR } from '../../../theme/index.ts';
import type { InstancePool } from '../../geometry/index.ts';
import { gemShape } from '../../geometry/index.ts';
import { crystal } from '../../materials/index.ts';
import type { DrawToy } from './toy.ts';
import type { Workshop } from './workshop.ts';

const WHITE = new THREE.Color(1, 1, 1);
const GEM_SIZE = 1.25;

/** A crystal to take, floating over a steel ring. Both are gone while it is taken. */
export function makeCrystal(workshop: Workshop): DrawToy {
  const gems = Object.fromEntries(
    POWERS.map((power) => [
      power,
      workshop.make(gemShape(power), {
        material: crystal({ color: POWER_COLOR[power], size: 16 }),
        most: 24,
        plain: true,
      }),
    ]),
  ) as Record<Power, InstancePool>;
  const stand = workshop.make(
    (mould) =>
      mould.lathe(
        [
          [17, 0],
          [21, 0],
          [21, 5],
          [17, 6],
        ],
        2,
        32,
      ),
    { material: workshop.metal, most: 40, plain: true, isSmall: true },
  );

  return ({ part, number }, { time }) => {
    const { x, y, power, state, lit } = part;
    const isTaken = state >= 1;
    if (isTaken || !power) return;
    const height = 25 + Math.sin(time * 1.8 + number) * 3;
    const turn = time * 0.8 + number;
    gems[power].put(x, height, y, turn, GEM_SIZE, GEM_SIZE, GEM_SIZE, WHITE, 0.25 + lit);
    stand.put(x, 0, y, 0);
  };
}
