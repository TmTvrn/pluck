// Whatever a Hold throws, it throws toward something to bounce off if there is anything that way.
import type { Vec } from '../../../../math/index.ts';
import { angleOf, shortestTurn } from '../../../../math/index.ts';
import type { PartKind, World } from '../../../model/index.ts';

/** The way to the springy part nearest to `heading`, within `reach` units and `widest` radians; `heading` itself if there is none. */
export function towardSpringy(
  world: World,
  from: Vec,
  heading: number,
  kinds: readonly PartKind[],
  reach: number,
  widest: number,
): number {
  let best = heading;
  let least = widest;
  for (const part of world.parts) {
    if (!kinds.includes(part.kind)) continue;
    const dx = part.x - from.x;
    const dy = part.y - from.y;
    if (Math.hypot(dx, dy) > reach) continue;
    const angle = angleOf(dx, dy);
    const off = Math.abs(shortestTurn(heading, angle));
    if (off < least) {
      least = off;
      best = angle;
    }
  }
  return best;
}
