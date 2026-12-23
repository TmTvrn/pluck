import type { Hold, World } from '../../model/index.ts';

/** The Hold you are up against, if any. */
export function awakeHold(world: World): Hold | undefined {
  for (const hold of world.holds) if (hold.awake && hold.freedAt === undefined) return hold;
  return undefined;
}
