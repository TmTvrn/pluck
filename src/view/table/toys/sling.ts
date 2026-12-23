import { ROLE_COLOR } from '../../../theme/index.ts';
import { fuse } from '../../geometry/index.ts';
import type { Pegs } from './pegs.ts';
import type { DrawToy } from './toy.ts';
import { bowing } from './toy.ts';
import type { Workshop } from './workshop.ts';
import { QUARTER_TURN } from './workshop.ts';

const MOST = 64;

/** Sling: two rubber bands stretched between pegs, over an ivory bed. They bow when struck. */
export function makeSling(workshop: Workshop, pegs: Pegs): DrawToy {
  const bed = workshop.make(
    (mould) => fuse([{ geometry: mould.slab(1, 9, 30, 3), color: ROLE_COLOR.ivory, foot: [0.4, 9] }]),
    { material: workshop.rubber, most: MOST, plain: true, isSmall: true },
  );
  const bands = workshop.make(
    (mould) =>
      fuse([
        { geometry: mould.strap(9, 9).translate(0, 14, 0), color: '#fff0e0' },
        { geometry: mould.strap(13, 14).translate(0, 27, 0), color: '#ffffff', tint: true },
      ]),
    { material: workshop.stretched, most: MOST, bend: true, keepsShadow: true },
  );

  return ({ part, motion }, { dye, colors }) => {
    const { x, y, x2, y2, lit } = part;
    const middleX = (x + x2) / 2;
    const middleY = (y + y2) / 2;
    const length = Math.hypot(x2 - x, y2 - y);
    const turn = part.angle - QUARTER_TURN;
    const bend = bowing(motion, 22, 34, 5);
    const thinning = 1 - Math.abs(bend) * 0.008;
    bed.put(middleX, 0, middleY, turn, length, 1, 1);
    bands.put(middleX, 0, middleY, turn, length, thinning, 1, dye, lit * 0.7, 0, 0, bend);
    pegs.put(x, y, colors.ground);
    pegs.put(x2, y2, colors.ground);
  };
}
