// The way through the lands: one opens, you enter it, and at last it ends.
import { LAND_LOOK } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import type { Reactions } from './context.ts';

/** Several lands opening within this many seconds are one event. */
const OPENING_COOLDOWN = 1;

export const JOURNEY_REACTIONS: Reactions = {
  'open-land'(_event, context) {
    const { feel, world, freeing, landOpenedAt } = context;
    if (freeing || world.time - landOpenedAt < OPENING_COOLDOWN) return;
    context.landOpenedAt = world.time;
    startRipple(world.top.x, world.top.y, 30, 1500, 80, 14, 2.2);
    feel.tremble(1.6, 0.8);
  },

  enter({ land }, { debris, world: { top } }) {
    debris.puff(top.x, top.y, LAND_LOOK[land], { count: 10, speed: 160, startRadius: 30 });
  },

  ending(_event, { world: { top } }) {
    for (let i = 0; i < 3; i++) startRipple(top.x, top.y, 20, 1900, 130, 18 - i * 4, 5, i * 1.1, 1.4);
  },
};
