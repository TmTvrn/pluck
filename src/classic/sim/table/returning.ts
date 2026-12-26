// Parts that are used up by a hit (state 1) and come back after a while.
import type { Part, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';

/** Seconds before each comes back by itself. */
export const RETURN_AFTER = { drop: 9, lane: 2.5, crystal: 14 } as const;

const returnOf = privateNotes(() => ({ at: 0 }));

/** Used up. With a bank it stays so until the bank is cleared. */
export function useUp(world: World, part: Part, kind: keyof typeof RETURN_AFTER): void {
  part.state = 1;
  returnOf(part).at = part.bank ? Infinity : world.time + RETURN_AFTER[kind];
}

/** Its bank has been cleared: it comes back after the usual wait. */
export function comeBackWithBank(world: World, part: Part, kind: keyof typeof RETURN_AFTER): void {
  returnOf(part).at = world.time + RETURN_AFTER[kind];
}

/** Each tick: once its time has come and the top is `clearance` away, it is there again. */
export function comeBackWhenDue(world: World, part: Part, clearance: number, glow: number): void {
  if (part.state !== 1 || world.time < returnOf(part).at) return;
  if (Math.hypot(world.top.x - part.x, world.top.y - part.y) <= clearance) return;
  part.state = 0;
  part.lit = glow;
}
