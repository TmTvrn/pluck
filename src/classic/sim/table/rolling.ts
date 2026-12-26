import type { Part, World } from '../../model/index.ts';
import { TOP_RADIUS } from '../top/index.ts';
import { PART_BEHAVIOURS } from './part-behaviours.ts';
import { partsNear } from './part-index.ts';
import { shareAlong } from './sweeps.ts';

/** Looks this much further than a part can matter, so a spinner sees the top leave. */
const MARGIN = 30;

/** The top has moved from one point to another in a straight line: what did it roll over? */
export function rollOver(world: World, x0: number, y0: number, x1: number, y1: number): void {
  const top = world.top;
  for (const part of partsNear(world, x1, y1)) {
    const behaviour = PART_BEHAVIOURS[part.kind];
    if (!behaviour.rollOver) continue;
    const reach = part.r + TOP_RADIUS + MARGIN;
    if (Math.abs(part.x - x1) > reach || Math.abs(part.y - y1) > reach) continue;
    const speed = Math.hypot(top.vx, top.vy);
    behaviour.rollOver(world, part, {
      distance: distanceToPath(part, x0, y0, x1, y1),
      speed,
      contact: {
        x: part.x,
        y: part.y,
        nx: speed > 1 ? top.vx / speed : 0,
        ny: speed > 1 ? top.vy / speed : -1,
      },
    });
    // Caught by a saucer, it rolls no further.
    if (top.mode === 'held') return;
  }
}

function distanceToPath(part: Part, x0: number, y0: number, x1: number, y1: number): number {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const share = shareAlong(part.x - x0, part.y - y0, dx, dy);
  return Math.hypot(part.x - x0 - dx * share, part.y - y0 - dy * share);
}
