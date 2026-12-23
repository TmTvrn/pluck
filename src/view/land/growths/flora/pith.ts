import { LAND_LOOK } from '../../../../theme/index.ts';
import type { ToyPiece } from '../../../geometry/index.ts';
import { cubes } from './crystals.ts';
import type { Flora, PlantShape } from './flora.ts';
import { mixed } from './flora.ts';

const { deep, ridge, hold, accent } = LAND_LOOK.pith;

/** Washers of foam threaded on a leaning rubber rod. */
const washers: PlantShape = (mould) => {
  const rod = mould.tube(
    [
      [0, -12, 0],
      [6, 40, 2],
      [16, 88, 6],
    ],
    5.5,
    6,
    7,
  );
  const foam = (
    [
      [19, 17, 0],
      [31, 9, 19],
      [15, 15, 30],
      [42, 14, 47],
      [22, 9, 63],
    ] as const
  ).map(([radius, height, y], i): ToyPiece => {
    const hole = 9 + (i % 2) * 3;
    return {
      geometry: mould
        .lathe(
          [
            [radius - 4, 0, 0],
            [radius, height * 0.5, 5],
            [radius - 4, height, 0],
            [hole, height, 0],
            [hole, height * 0.3, 0],
          ],
          2.5,
          14,
        )
        .rotateZ(-0.05 - i * 0.075)
        .rotateY(i)
        .translate(y * 0.16, y, i),
      color: i % 2 ? mixed(ridge, i * 0.1) : mixed(deep, i * 0.14, accent),
      surface: 'pores',
      foot: [0.45, 24],
    };
  });
  return [{ geometry: rod, color: hold }, ...foam, { geometry: mould.ball(9, [17, 92, 6]), color: hold }];
};

/** Cups that each keep one thing safe. */
const cups: PlantShape = (mould) =>
  (
    [
      [27, 0, 0, 0.1],
      [17, 37, 13, -0.35],
      [12, 6, 36, 0.4],
    ] as const
  ).flatMap(([radius, x, z, lean], i): ToyPiece[] => [
    {
      geometry: mould
        .lathe(
          [
            [radius * 0.45, 0],
            [radius, radius * 0.5],
            [radius * 0.92, radius * 1.12],
            [radius * 0.7, radius * 1.12],
            [radius * 0.66, radius * 0.6, 0],
            [0, radius * 0.34],
          ],
          2.5,
          14,
        )
        .rotateZ(lean)
        .translate(x, -2, z),
      color: i === 1 ? deep : mixed(ridge, i * 0.12),
      surface: 'pores',
      foot: [0.42, radius * 0.7],
    },
    { geometry: mould.ball(radius * 0.5, [x - lean * radius * 0.7, radius * 0.82, z], 1, 11), color: hold },
  ]);

/** Three rings of foam, dropped. */
const crumbs: PlantShape = (mould) =>
  (
    [
      [8, 0, 0],
      [5.5, 13, 5],
      [4, -5, 12],
    ] as const
  ).map(([radius, x, z], i) => ({
    geometry: mould
      .hoop(radius, radius * 0.46, 6, 12)
      .rotateX(Math.PI / 2 + 0.2 * (i - 1))
      .translate(x, radius * 0.34, z),
    color: i === 1 ? hold : ridge,
    surface: 'pores',
    foot: [0.35, 5],
  }));

export const pith: Flora = { tall: [washers, cups], low: crumbs, crystal: () => cubes(7, 44, 9) };
