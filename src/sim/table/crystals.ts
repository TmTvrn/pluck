// A crystal lying on the table is yours when you roll over it: state 1 is taken. One with a bank comes back when that bank is cleared.
import { CARRY_LIMIT, TOP_RADIUS } from '../top/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { comeBackWhenDue, useUp } from './returning.ts';
import { scoreHit } from './scoring.ts';

/** How far away you must be before it grows again. */
const GROWS_BEYOND = 160;

export const crystal: PartBehaviour = {
  rollOver(world, part, { distance, speed, contact }) {
    const { held } = world.top;
    const { power, x, y } = part;
    if (distance > part.r + TOP_RADIUS || part.state === 1 || !power || held.length >= CARRY_LIMIT) return;
    useUp(world, part, 'crystal');
    held.push({ power, hot: false });
    scoreHit(world, part, contact, speed);
    world.events.push({ type: 'catch', power, hot: false, count: held.length, x, y });
    if (held.length === CARRY_LIMIT) world.events.push({ type: 'field-full' });
  },
  update: (world, part) => comeBackWhenDue(world, part, GROWS_BEYOND, 1),
};
