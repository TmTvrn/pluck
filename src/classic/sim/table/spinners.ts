// Rolled through, it spins: `state` is how fast, rad/s, and pays for every turn. `angle` is the way through and never changes.
import { TAU, clamp } from '../../../math/index.ts';
import type { Part } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { BONUS, awardPoints, scoreHit } from './scoring.ts';

const SPINNING = { least: 14, most: 62, slowing: 0.9, stops: 0.5 } as const;
/** It flicks a free top on its way at this speed, if it came through faster than `from`. */
const FLICK = { speed: 70, from: 80 } as const;

const notesOn = privateNotes((_: Part) => ({ turned: 0, isTopUnder: false }));

export const spinner: PartBehaviour = {
  rollOver(world, part, { distance, speed, contact }) {
    const notes = notesOn(part);
    const wasUnder = notes.isTopUnder;
    notes.isTopUnder = distance <= part.r + 6;
    if (!notes.isTopUnder || wasUnder) return;
    const way = part.state < 0 ? -1 : 1;
    part.state = way * clamp(Math.abs(part.state) * 0.5 + speed / 14, SPINNING.least, SPINNING.most);
    scoreHit(world, part, contact, speed);
    const top = world.top;
    if (top.mode === 'free' && speed > FLICK.from) {
      top.vx += contact.nx * FLICK.speed;
      top.vy += contact.ny * FLICK.speed;
    }
  },
  update(world, part, dt) {
    if (!part.state) return;
    const notes = notesOn(part);
    notes.turned += Math.abs(part.state) * dt;
    if (notes.turned > TAU) {
      notes.turned -= TAU;
      awardPoints(world, BONUS.spinnerTurn, part.x, part.y);
    }
    part.state *= Math.exp(-dt * SPINNING.slowing);
    if (Math.abs(part.state) < SPINNING.stops) part.state = 0;
  },
};
