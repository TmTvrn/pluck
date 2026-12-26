import { LAND_LOOK } from '../../../../theme/index.ts';
import type { ToyPiece } from '../../../geometry/index.ts';
import { druse } from './crystals.ts';
import type { Flora, PlantShape } from './flora.ts';
import { mixed } from './flora.ts';

const { mid, ridge, vein, hold } = LAND_LOOK.gill;

/** Ribbed bellows, leaning to listen with one cupped ear. */
const bellows: PlantShape = (mould) => {
  const ribs = Array.from({ length: 8 }, (_, i): ToyPiece => {
    const up = i / 7;
    const radius = (17 + 13 * Math.abs(Math.sin(i * 1.15 + 0.7))) * (1 - up * 0.2);
    return {
      geometry: mould
        .lathe(
          [
            [radius * 0.55, 0],
            [radius, 4],
            [radius, 7],
            [radius * 0.5, 11],
          ],
          0,
          18,
        )
        .rotateZ(-0.05 * i)
        .translate(i * i * 0.75, i * 10.5, 0),
      color: mixed(mid, 0.25 + 0.55 * up, ridge),
      foot: [0.45, 34],
    };
  });
  const ear = mould.lathe(
    [
      [0, 10],
      [9, 6],
      [19, 9],
      [24, 17],
      [20, 20],
      [15, 14],
      [0, 5],
    ],
    2,
    24,
  );
  return [
    ...ribs,
    { geometry: ear.rotateZ(-0.5).translate(39, 78, 0), color: ridge },
    { geometry: mould.ball(8, [45, 89, 0], 0.8), color: hold },
  ];
};

/** A long pleated lip: hoops side by side, highest in the middle. */
const pleats: PlantShape = (mould) =>
  Array.from({ length: 9 }, (_, i) => {
    const across = i / 8 - 0.5;
    const height = 52 * (1 - 3 * across * across) + 8;
    return {
      geometry: mould
        .hoop(height * 0.5, 5.2, 7, 14, Math.PI)
        .scale(1, 1.25, 1)
        .rotateY(Math.PI / 2 + across * 0.9)
        .translate(across * 128, -2, Math.sin(across * 5) * 14),
      color: mixed(vein, 0.75 * (1 - 2 * Math.abs(across)), ridge),
      foot: [0.6, 28],
    };
  });

/** Three little arches, one inside the other. */
const arches: PlantShape = (mould) =>
  [0, 1, 2].map((i) => ({
    geometry: mould
      .hoop(8 + i * 5, 2.1, 6, 14, Math.PI)
      .rotateY(0.3 * i)
      .translate(0, 0, (i - 1) * 6),
    color: mixed(vein, 0.2 + i * 0.3, ridge),
    foot: [0.5, 8],
  }));

export const gill: Flora = { tall: [bellows, pleats], low: arches, crystal: () => druse(13, 118, 6.5, 5, 5) };
