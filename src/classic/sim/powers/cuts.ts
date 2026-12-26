// What a worn blade or a boring dash does to whatever it passes through.
import type { Vec } from '../../../math/index.ts';
import { alongHeading, angleOf } from '../../../math/index.ts';
import type { World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { damageCell, cellCentre } from '../holds/index.ts';
import { MINION_RADIUS, damageMinion } from '../hostiles/index.ts';

/** Seconds before the same minion can be cut again. */
const MINION_REST = 0.3;
/** No cell of a Hold is further than this from its middle. */
const FARTHEST_CELL = 420;

/** When each minion, cell and organ was last cut. */
const lastCutOf = privateNotes((_: object) => ({ at: -9 }));

/** One pass is one cut: true, and noted, if this was not cut in the last `rest` seconds. */
export function isFreshCut(world: World, target: object, rest: number): boolean {
  const lastCut = lastCutOf(target);
  if (world.time - lastCut.at < rest) return false;
  lastCut.at = world.time;
  return true;
}

export function cutMinions(
  world: World,
  blade: Vec,
  { reach, damage, shove }: { reach: number; damage: number; shove: number },
): void {
  const top = world.top;
  for (const minion of world.minions) {
    if (minion.hp <= 0 || minion.mode === 'docked') continue;
    if (Math.hypot(minion.x - blade.x, minion.y - blade.y) > reach + MINION_RADIUS[minion.kind]) continue;
    if (!isFreshCut(world, minion, MINION_REST)) continue;
    const push = alongHeading(angleOf(minion.x - top.x, minion.y - top.y), shove);
    damageMinion(world, minion, damage, push.x, push.y);
  }
}

export function cutCells(
  world: World,
  blade: Vec,
  { reach, damage, rest }: { reach: number; damage: number; rest: number },
): void {
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined || Math.hypot(hold.x - blade.x, hold.y - blade.y) > FARTHEST_CELL)
      continue;
    hold.cells.forEach((cell, i) => {
      if (cell.hp <= 0) return;
      const middle = cellCentre(cell);
      const size = cell.kind === 'gem' ? cell.r : cell.thickness / 2 + 6;
      if (Math.hypot(middle.x - blade.x, middle.y - blade.y) > reach + size) return;
      if (isFreshCut(world, cell, rest)) damageCell(world, hold, i, damage);
    });
  }
}
