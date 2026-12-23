// What a moving circle meets first of a Hold: a cell, or the organ.
import type { Hold, HoldImpact, World } from '../../../model/index.ts';
import { memoryOf } from './memory.ts';
import { beginSweep, contact, sweepArc, sweepBall } from './sweeps.ts';

/** What the sweep calls the organ; cells go by their index. */
const ORGAN = -1;

/** First cell or organ of one Hold on the way. x,y is where the surfaces meet, n the normal there, t is 0..1 along the move.
 * `skipCells` leaves only the organ. */
export function traceHold(
  hold: Hold,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  skipCells = false,
): HoldImpact | undefined {
  // Freed, it lies open, and nothing about it is hard any more.
  if (hold.freedAt !== undefined) return undefined;
  const dx = x1 - x0;
  const dy = y1 - y0;
  beginSweep(dx, dy, radius);
  if (!skipCells) sweepCells(hold, x0, y0);
  sweepBall(x0 - hold.x, y0 - hold.y, hold.organ.r, ORGAN);
  const { t, nx, ny, target } = contact;
  if (t > 1) return undefined;
  const x = x0 + dx * t - nx * radius;
  const y = y0 + dy * t - ny * radius;
  return target === ORGAN
    ? { kind: 'organ', hold, x, y, nx, ny, t }
    : { kind: 'cell', hold, cell: target, x, y, nx, ny, t };
}

function sweepCells(hold: Hold, x0: number, y0: number): void {
  for (let i = 0; i < hold.cells.length; i++) {
    const cell = hold.cells[i]!;
    if (cell.hp <= 0) continue;
    if (cell.kind === 'gem') sweepBall(x0 - cell.x, y0 - cell.y, cell.r, i);
    else sweepArc(x0 - cell.x, y0 - cell.y, cell, i);
  }
}

/** The same, for whichever Hold is met first. */
export function traceHolds(
  world: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): HoldImpact | undefined {
  const length = Math.hypot(x1 - x0, y1 - y0);
  let first: HoldImpact | undefined;
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined) continue;
    const dx = x0 - hold.x;
    const dy = y0 - hold.y;
    const reach = memoryOf(hold).extent + radius + length + 8;
    if (dx * dx + dy * dy > reach * reach) continue;
    const impact = traceHold(hold, x0, y0, x1, y1, radius);
    if (impact && (!first || impact.t < first.t)) first = impact;
  }
  return first;
}
