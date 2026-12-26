// What it takes for something hostile to hurt the top.
import type { World } from '../../model/index.ts';
import { isPiercing } from '../top/index.ts';

/** The part of the top that can be hurt: a good deal smaller than it looks. */
export const TOP_HIT_RADIUS = 19;

export function canHitTop(world: World): boolean {
  const { top } = world;
  return (
    world.phase === 'play' &&
    top.safeFor <= 0 &&
    top.mode !== 'down' &&
    top.mode !== 'held' &&
    !isPiercing(top)
  );
}
