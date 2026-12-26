import { pointAt } from '../../../../math/index.ts';
import type { InstancePool } from '../../geometry/index.ts';
import { fuse } from '../../geometry/index.ts';
import { steel } from '../../materials/index.ts';
import type { DrawToy } from './toy.ts';
import { ringing } from './toy.ts';
import type { Workshop } from './workshop.ts';

const MOST = 12;
const BEADS = 3;

/** Saucer: a steel cup in a rubber collar, and three beads showing where it will send you. */
export function makeSaucer(workshop: Workshop, lenses: InstancePool): DrawToy {
  const cup = workshop.make(
    (mould) =>
      mould.lathe(
        [
          [36, 2],
          [36, 12],
          [33, 14],
          [29, 9],
          [16, 3],
          [0, 2],
        ],
        3,
        40,
      ),
    { material: steel(0.1), most: MOST, plain: true, shadow: false },
  );
  const collar = workshop.make(
    (mould) => fuse([{ geometry: mould.tyre(41, 8, 6), color: '#ffffff', tint: true }]),
    {
      material: workshop.rubber,
      most: MOST,
      isSmall: true,
    },
  );

  return ({ part, motion }, { time, colors }) => {
    const { x, y, r } = part;
    const holding = Math.min(1, part.state * 3);
    const squash = ringing(motion.sinceHit, 24, 5);
    const collarWidth = (r / 40) * (1 + squash * 0.06);
    cup.put(x, 0, y, 0, r / 36);
    collar.put(
      x,
      0,
      y,
      0,
      collarWidth,
      1 - squash * 0.25,
      collarWidth,
      colors.main,
      Math.max(part.lit, holding) * 0.7,
    );
    for (let i = 0; i < BEADS; i++) {
      const bead = pointAt(part, part.angle, r + 28 + i * 24);
      const size = 0.85 - i * 0.16;
      const glow =
        holding > 0
          ? Math.max(0, Math.sin(time * 12 - i * 1.2))
          : 0.12 + 0.2 * Math.max(0, Math.sin(time * 2.4 - i * 0.7));
      lenses.put(bead.x, -0.5, bead.y, 0, size, 1, size, colors.crystal, glow);
    }
  };
}
