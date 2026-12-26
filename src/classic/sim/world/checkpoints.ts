// The rail a topple sends you back to.
import type { Hold, Rail, World } from '../../model/index.ts';
import { holdById } from '../holds/index.ts';
import { railById } from '../top/index.ts';
import { isFree } from './lookup.ts';

export const START_RAIL = 'looker:1';

export const checkpointRail = (world: World): Rail =>
  railById(world, world.checkpoint) ?? railById(world, START_RAIL)!;

/** A rail with nobody holding on to it. */
function isQuiet(world: World, rail: Rail): boolean {
  if (rail.spiral) return false;
  const hold = rail.holdId ? holdById(world, rail.holdId) : undefined;
  return !rail.holdId || (hold !== undefined && isFree(hold));
}

/** Remembers a rail you have landed on, if it is a safe one to come back to. */
export function rememberRail(world: World, railId: string): void {
  const rail = railById(world, railId);
  if (!rail) return;
  if (isQuiet(world, rail)) world.checkpoint = rail.id;
  else if (rail.holdId) rememberQuietRailNear(world, holdById(world, rail.holdId)!);
}

/** Coming in to fight, remember the nearest quiet rail of this land, so a topple never costs a journey. */
export function rememberQuietRailNear(world: World, hold: Hold): void {
  if (railById(world, world.checkpoint)?.land === hold.land) return;
  let nearest: Rail | undefined;
  let least = Infinity;
  for (const rail of world.rails) {
    if (rail.holdId || rail.spiral || rail.land !== hold.land) continue;
    const distance = Math.hypot(rail.x - world.top.x, rail.y - world.top.y);
    if (distance < least) {
      least = distance;
      nearest = rail;
    }
  }
  if (nearest) world.checkpoint = nearest.id;
}
