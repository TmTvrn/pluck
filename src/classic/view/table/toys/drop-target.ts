import { ROLE_COLOR } from '../../../theme/index.ts';
import { fuse, join, slab } from '../../geometry/index.ts';
import { matte } from '../../materials/index.ts';
import type { DrawToy } from './toy.ts';
import { ringing } from './toy.ts';
import type { Workshop } from './workshop.ts';

const MOST = 48;
/** How far down its slot a struck tile goes, and how much of its top it still shows. */
const DROP = 45;
const SHOWS = 1.5;

/** Drop target: a tile that clunks down into a slot. */
export function makeDropTarget(workshop: Workshop): DrawToy {
  const tile = workshop.make(
    (mould) =>
      fuse([
        { geometry: mould.slab(50, 46, 13, 5), color: '#ffffff', tint: true, foot: [0.4, 10] },
        { geometry: mould.slab(34, 24, 17, 4).translate(0, 12, 0), color: ROLE_COLOR.ivory },
      ]),
    { material: workshop.rubber, most: MOST },
  );
  const slot = workshop.make(join([slab(64, 5, 24, 2)]), {
    material: matte({ color: '#1b1420', scale: 0.4 }),
    most: MOST,
    plain: true,
    shadow: false,
    isSmall: true,
  });

  return ({ part, motion }, { dt, dye, colors }) => {
    const { x, y, angle, state } = part;
    const before = motion.easedState;
    const falls = state > before;
    motion.easedState += (state - before) * Math.min(1, dt * (falls ? 26 : 9));
    const down = motion.easedState;
    const hasJustClunked = before < 0.5 && down >= 0.5;
    if (hasJustClunked) motion.sinceHit = 0;

    slot.put(x, -2.4, y, angle);
    if (down >= 0.99) {
      tile.put(x, SHOWS - DROP, y, angle, 0.94, 1, 0.94, colors.ground, 0);
      return;
    }
    const wobble = state < 0.5 ? ringing(motion.sinceHit, 30, 6) * 0.2 : 0;
    tile.put(x, -DROP * down, y, angle + Math.PI, 1, 1, 1, dye, part.lit * 0.8, wobble);
  };
}
