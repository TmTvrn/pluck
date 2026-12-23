import type { InstancePool } from '../../geometry/index.ts';
import { fuse } from '../../geometry/index.ts';
import { matte } from '../../materials/index.ts';
import type { Workshop } from './workshop.ts';

/** Moulded lenses set in the ground, lit from under: lamps, rollover lanes, and the beads that show where a saucer aims. */
export const makeLenses = (workshop: Workshop): InstancePool =>
  workshop.make(
    (mould) => {
      const lens = mould.lathe(
        [
          [11, 0],
          [10, 2.2],
          [6.5, 4],
          [0, 5],
        ],
        0,
        12,
      );
      const rim = { geometry: mould.tyre(11.8, 1.9, 0.6, 14, 4), color: '#342a3c' };
      return fuse([{ geometry: lens, color: '#ffffff', tint: true }, ...(mould.isFine ? [rim] : [])]);
    },
    { material: matte({ color: '#fff', mixed: true, scale: 0.05 }), most: 520, shadow: false },
  );
