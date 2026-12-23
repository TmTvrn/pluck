import { LAND_LOOK } from '../../../../theme/index.ts';
import type { ToyPiece } from '../../../geometry/index.ts';
import { blades } from './crystals.ts';
import type { Flora, PlantShape } from './flora.ts';
import { mixed } from './flora.ts';

const { deep, ridge, vein, toyB } = LAND_LOOK.marrow;

/** Bone that has forgotten which body it was for. */
const bones: PlantShape = (mould) => {
  const limb = (geometry: ToyPiece['geometry']): ToyPiece => ({
    geometry,
    color: ridge,
    surface: 'plaster',
    foot: [0.55, 40],
  });
  const joint = (geometry: ToyPiece['geometry']): ToyPiece => ({
    geometry,
    color: ridge,
    surface: 'plaster',
  });
  return [
    limb(
      mould.tube(
        [
          [-52, -14, 0],
          [-46, 34, 6],
          [-20, 58, 0],
          [12, 46, -8],
          [30, 66, 0],
          [38, 96, 8],
        ],
        9.5,
        20,
        8,
      ),
    ),
    limb(
      mould.tube(
        [
          [12, 46, -8],
          [26, 26, -14],
          [30, -14, -18],
        ],
        8,
        8,
        8,
      ),
    ),
    limb(
      mould.tube(
        [
          [-20, 58, 0],
          [-26, 36, 22],
          [-18, -14, 34],
        ],
        7,
        8,
        8,
      ),
    ),
    joint(mould.ball(15, [38, 98, 8], 0.86, 14)),
    joint(mould.ball(13, [-20, 59, 0], 1, 12)),
  ];
};

/** Bisque drops, stacked while soft. */
const drops: PlantShape = (mould) =>
  (
    [
      [15, 0, 0.9],
      [31, 20, 0.62],
      [12, 50, 1],
      [21, 68, 0.7],
    ] as const
  ).map(([radius, y, flatness], i) => ({
    geometry: mould.ball(radius, [i * i * 1.6, y + radius * 0.6 * flatness, i * 1.5], flatness, 16),
    color: i % 2 ? mixed(vein, 0.1) : i ? toyB : deep,
    surface: 'rubber',
    foot: [0.5, 24],
  }));

/** Three beads. */
const beads: PlantShape = (mould) =>
  (
    [
      [7, 0, 0],
      [4.5, 10, 3],
      [3.2, 3, 11],
    ] as const
  ).map(([radius, x, z]) => ({
    geometry: mould.ball(radius, [x, radius * 0.45, z], 0.75, 12),
    color: mixed(vein, 0.15, deep),
    surface: 'rubber',
    foot: [0.4, 5],
  }));

export const marrow: Flora = { tall: [bones, drops], low: beads, crystal: () => blades(7, 104, 15, 11) };
