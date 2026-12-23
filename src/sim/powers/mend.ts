// Thrown, it slips between the cells and stills the organ: it is not there to break anything. Worn, it gives back spin and breath.
import { stunOrgan } from '../holds/index.ts';
import { addSpin } from '../top/index.ts';
import { knockMinion } from './blows.ts';
import type { PowerBehaviour } from './power-behaviour.ts';

const SPIN_GIVEN = { plain: 0.3, hot: 0.3 * 1.3 } as const;
/** Seconds the organ is stilled, and how many more when a singing top threw it. */
const STUN = { plain: 1.7, hot: 2.6, sung: 0.6 } as const;

export const mend: PowerBehaviour = {
  radius: 12,
  strength: { plain: 1, hot: 1 },
  wornFor: 0,
  passesCells: true,
  strikeHold(world, shot, { hold }) {
    stunOrgan(world, hold, (shot.hot ? STUN.hot : STUN.plain) + (shot.strength > 1 ? STUN.sung : 0));
    return false;
  },
  strikeMinion(world, shot, minion) {
    knockMinion(world, shot, minion, 1);
    return false;
  },
  putOn(world, isHot) {
    addSpin(world, isHot ? SPIN_GIVEN.hot : SPIN_GIVEN.plain);
    world.top.breath = 1;
    world.top.surgeCooldown = 0;
  },
};
