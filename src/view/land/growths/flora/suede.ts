import { LAND_LOOK } from '../../../../theme/index.ts';
import { druse } from './crystals.ts';
import type { Flora, PlantShape } from './flora.ts';
import { mixed } from './flora.ts';

const { ridge, vein, hold, accent } = LAND_LOOK.suede;

/** Fat pile-covered loops that dive in and out of the ground, buttoned in sea glass. */
const loops: PlantShape = (mould) => [
  {
    geometry: mould.tube(
      [
        [-44, -18, 6],
        [-40, 26, 2],
        [-14, 60, -4],
        [16, 52, 2],
        [34, 24, 8],
        [40, -18, 4],
      ],
      17,
      20,
      10,
    ),
    color: mixed(ridge, 0.06),
    surface: 'flock',
    foot: [0.62, 46],
  },
  {
    geometry: mould.tube(
      [
        [14, -16, -26],
        [20, 12, -22],
        [38, 26, -6],
        [52, 12, 14],
        [56, -16, 20],
      ],
      11,
      14,
      9,
    ),
    color: mixed(vein, 0.05),
    surface: 'flock',
    foot: [0.6, 26],
  },
  { geometry: mould.hoop(17.5, 4.2, 7, 18).rotateX(1.35).translate(-42, 17, 3), color: hold },
  { geometry: mould.hoop(17.5, 4.2, 7, 18).rotateX(1.45).rotateZ(0.3).translate(35, 21, 7), color: hold },
];

/** Soft drums piled up, each a different size. */
const drums: PlantShape = (mould) =>
  (
    [
      [21, 0],
      [35, 15],
      [15, 40],
      [27, 51],
    ] as const
  ).map(([radius, y], i) => ({
    geometry: mould
      .lathe(
        [
          [0, y - 2],
          [radius * 0.72, y],
          [radius, y + radius * 0.36],
          [radius * 0.62, y + radius * 0.78],
          [0, y + radius * 0.68],
        ],
        5,
        16,
      )
      .translate(i * i * 1.4, 0, -i * 2),
    color: mixed(i % 2 ? ridge : vein, i * 0.08, accent),
    surface: 'flock',
    foot: [0.5, 24],
  }));

/** A tuft of short fat fingers. */
const tuft: PlantShape = (mould) =>
  (
    [
      [0, 0, 15, 4.4],
      [7, 5, 11, 3.8],
      [-6, 6, 9, 3.6],
      [-7, -5, 12, 4],
      [5, -8, 8, 3.4],
    ] as const
  ).map(([x, z, height, radius], i) => ({
    geometry: mould
      .lathe(
        [
          [radius * 0.8, -2],
          [radius, height * 0.6],
          [radius * 0.75, height * 0.95],
          [0, height],
        ],
        0,
        7,
      )
      .rotateZ(-x * 0.045)
      .rotateX(z * 0.045)
      .translate(x, 0, z),
    color: mixed(vein, 0.3 + i * 0.14, ridge),
    surface: 'flock',
    foot: [0.7, 10],
  }));

export const suede: Flora = { tall: [loops, drums], low: tuft, crystal: () => druse(9, 92, 12, 3) };
