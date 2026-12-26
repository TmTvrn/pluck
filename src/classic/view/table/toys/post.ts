import type { Pegs } from './pegs.ts';
import type { DrawToy } from './toy.ts';
import { ringing } from './toy.ts';

/** The radius that pegs are drawn for. */
const RADIUS = 15;

/** Post: a single peg to bounce off. */
export const makePost =
  ({ peg, stud }: Pegs): DrawToy =>
  ({ part, motion }, { dye }) => {
    const { x, y, lit } = part;
    const scale = part.r / RADIUS;
    const squash = ringing(motion.sinceHit, 40, 8);
    const width = scale * (1 + squash * 0.12);
    peg.put(x, 0, y, 0, width, scale * (1 - squash * 0.18), width, dye, lit);
    stud.put(x, -squash * 6, y, 0, scale);
  };
