import type { Hold, World } from '../../model/index.ts';
import { riddenRail } from './rails.ts';

/** In the open, how far away the nearest Hold may be and still be what you mean. */
const OPEN_REACH = 700;

/** The Hold a throw will go to: the one whose rail you ride, or in the open the nearest that is awake. */
export function holdInReach(world: World): Hold | undefined {
  return holdOfRiddenRail(world) ?? nearestAwakeHold(world);
}

function holdOfRiddenRail(world: World): Hold | undefined {
  const holdId = riddenRail(world)?.holdId;
  if (holdId === undefined) return undefined;
  return world.holds.find((hold) => hold.id === holdId && hold.freedAt === undefined);
}

function nearestAwakeHold(world: World): Hold | undefined {
  const top = world.top;
  let nearest: Hold | undefined;
  let least = OPEN_REACH;
  for (const hold of world.holds) {
    if (!hold.awake || hold.freedAt !== undefined) continue;
    const distance = Math.hypot(hold.x - top.x, hold.y - top.y);
    if (distance < least) {
      least = distance;
      nearest = hold;
    }
  }
  return nearest;
}
