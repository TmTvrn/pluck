import * as THREE from 'three';
import { TAU } from '../../../../../math/index.ts';
import { LAND_LOOK } from '../../../../theme/index.ts';
import type { ToyPiece } from '../../../geometry/index.ts';
import { druse } from './crystals.ts';
import type { Flora, PlantShape } from './flora.ts';
import { mixed } from './flora.ts';

const { deep, mid, ridge, hold } = LAND_LOOK.tendon;

/** Three cords twisted together, pulled taut out of the slate and bound where they cross. */
const cords: PlantShape = (mould) => {
  const strands = [0, 1, 2].map((strand): ToyPiece => {
    const path = Array.from({ length: 9 }, (_, i) => {
      const along = i / 8;
      const angle = along * 7 + (strand * TAU) / 3;
      const spread = 7 + 9 * Math.abs(along - 0.5);
      return [
        (along - 0.5) * 150 + Math.cos(angle) * spread * 0.3,
        Math.sin(along * Math.PI) * 74 - 14 + Math.sin(angle) * spread,
        Math.cos(angle) * spread,
      ] as const;
    });
    return {
      geometry: mould.tube(path, 6.2, 26, 7),
      color: mixed(ridge, strand * 0.14, deep),
      surface: 'weave',
      foot: [0.6, 40],
    };
  });
  const bindings = [-34, 34].map((x): ToyPiece => ({
    geometry: mould
      .hoop(15.5, 5, 10, 20)
      .rotateY(Math.PI / 2 + x * 0.018)
      .translate(x, 48, 0),
    color: hold,
  }));
  return [...strands, ...bindings];
};

/** A knot on a leather seat. */
const knot: PlantShape = (mould) => [
  {
    geometry: new THREE.TorusKnotGeometry(22, 8.5, mould.sides(60, 30), mould.sides(8, 5), 2, 3)
      .rotateX(1.2)
      .translate(0, 22, 0),
    color: ridge,
    surface: 'weave',
    foot: [0.6, 34],
  },
  {
    geometry: mould.lathe(
      [
        [40, 0],
        [36, 7],
        [18, 11],
        [0, 11],
      ],
      4,
      20,
    ),
    color: mixed(mid, 0.2),
    surface: 'hide',
    foot: [0.4, 8],
  },
];

/** Three stitches in the ground. */
const stitches: PlantShape = (mould) =>
  [-1, 0, 1].map((i) => ({
    geometry: mould.tube(
      [
        [i * 8 - 3, -3, -9],
        [i * 8, 7, 0],
        [i * 8 + 3, -3, 9],
      ],
      2,
      8,
      6,
    ),
    color: ridge,
    surface: 'weave',
    foot: [0.5, 6],
  }));

export const tendon: Flora = { tall: [cords, knot], low: stitches, crystal: () => druse(6, 120, 13, 17, 4) };
