import { angleOf, shortestTurn } from '../../../math/index.ts';
import type { Hold, World } from '../../model/index.ts';
import { cellCentre, traceHold } from '../holds/index.ts';
import { holdInReach, leanDirection } from '../top/index.ts';

/** A target within `assist` radians of the aim, and `reach` units, finishes the job. */
export const AIM = { assist: (38 * Math.PI) / 180, reach: 760 } as const;
/** Of several, the least cost wins: distance, plus this much for each radian off the aim, plus a bias for what it is. */
const COST_PER_RADIAN = 300;
const BIAS = { minion: 0, cell: 40, drop: 120, organInSight: -340, organHidden: 60 } as const;
/** Size of a crystal, for seeing whether an organ can be reached. */
const CRYSTAL = 11;

/** Riding, or hands off the arrows: at the Hold. Otherwise the arrows aim, and a target nearly in line takes the throw. */
export function aimThrow(world: World): number {
  const top = world.top;
  const hold = holdInReach(world);
  const arrows = leanDirection(top);
  if (hold && (top.mode === 'rail' || !arrows)) return angleOf(hold.x - top.x, hold.y - top.y);
  const wanted = top.mode !== 'rail' && arrows ? angleOf(arrows.x, arrows.y) : top.facing;
  return bestTargetNear(world, wanted) ?? wanted;
}

/** The heading of the best target near a wanted one, if there is any. */
function bestTargetNear(world: World, wanted: number): number | undefined {
  const top = world.top;
  let best: number | undefined;
  let least = Infinity;
  const offer = (x: number, y: number, bias: number): void => {
    const dx = x - top.x;
    const dy = y - top.y;
    const distance = Math.hypot(dx, dy);
    if (distance > AIM.reach || distance < 1) return;
    const angle = angleOf(dx, dy);
    const off = Math.abs(shortestTurn(wanted, angle));
    const cost = off * COST_PER_RADIAN + distance + bias;
    if (off > AIM.assist || cost >= least) return;
    least = cost;
    best = angle;
  };
  for (const minion of world.minions)
    if (minion.mode !== 'docked' && minion.hp > 0) offer(minion.x, minion.y, BIAS.minion);
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined || Math.hypot(hold.x - top.x, hold.y - top.y) > AIM.reach + 300) continue;
    offer(hold.x, hold.y, isOrganInSight(world, hold) ? BIAS.organInSight : BIAS.organHidden);
    for (const cell of hold.cells) {
      if (cell.hp <= 0) continue;
      const middle = cellCentre(cell);
      offer(middle.x, middle.y, BIAS.cell);
    }
  }
  for (const part of world.parts)
    if (part.kind === 'drop' && part.state < 1) offer(part.x, part.y, BIAS.drop);
  return best;
}

const isOrganInSight = (world: World, hold: Hold): boolean =>
  traceHold(hold, world.top.x, world.top.y, hold.x, hold.y, CRYSTAL)?.kind === 'organ';
