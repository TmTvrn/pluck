// Falling over, and coming back spinning.
import type { Vec } from '../../../math/index.ts';
import { TAU, angleOf, pointAt } from '../../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import { recoverHold } from '../holds/index.ts';
import { makeTop } from '../top/index.ts';
import { checkpointRail } from './checkpoints.ts';
import { isFree } from './lookup.ts';
import { nextHold } from './routes.ts';

/** Seconds from toppling to spinning again. */
export const TOPPLE_TIME = 1.15;
/** What a reset gives back. */
export const RESET_SPIN = 0.6;
const SAFE_AFTER_RESET = 2;
/** Places round the rail to try, and how far off danger is far enough. */
const PLACES = 24;
const FAR_ENOUGH = 260;

/** `isTold` when the topple has already been announced. */
export function fallOver(world: World, isTold: boolean): void {
  const top = world.top;
  if (!isTold) world.events.push({ type: 'topple', x: top.x, y: top.y });
  top.mode = 'down';
  top.railId = undefined;
  top.spin = 0;
  top.fieldUp = false;
  world.combo = 0;
  world.phase = 'down';
  world.phaseTime = 0;
}

/** Rolls to a stop, then gets up. */
export function lieDown(world: World, dt: number): void {
  const top = world.top;
  top.wobble = 1;
  top.x += top.vx * dt;
  top.y += top.vy * dt;
  const kept = Math.exp(-4 * dt);
  top.vx *= kept;
  top.vy *= kept;
  if (world.phaseTime >= TOPPLE_TIME) getUp(world);
}

function getUp(world: World): void {
  calm(world);
  const rail = checkpointRail(world);
  world.top = {
    ...makeTop(rail, safestAngle(world, rail)),
    spin: RESET_SPIN,
    safeFor: SAFE_AFTER_RESET,
    totalTurn: world.top.totalTurn,
  };
  world.combo = 0;
  world.currentLand = rail.land;
  world.phase = 'play';
  world.phaseTime = 0;
  world.events.push({ type: 'reset', x: world.top.x, y: world.top.y });
}

/** Sweeps away what was after you, and lets every Hold you disturbed lie down again. */
function calm(world: World): void {
  world.shots = world.shots.filter((shot) => shot.fromPlayer);
  world.minions = world.minions.filter((minion) => minion.mode === 'patrol' || minion.mode === 'docked');
  for (const hold of world.holds)
    if (!isFree(hold) && (hold.awake || hold.organ.hp < hold.organ.maxHp)) recoverHold(world, hold);
}

/** Facing the next Hold, or behind its back if this is its own rail, but round the rail from any danger. */
function safestAngle(world: World, rail: Rail): number {
  const wanted = wantedAngle(world, rail);
  let safest = wanted;
  let best = -Infinity;
  for (let i = 0; i < PLACES; i++) {
    const angle = wanted + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * TAU) / PLACES;
    const score = Math.min(FAR_ENOUGH, distanceToDanger(world, pointAt(rail, angle, rail.r))) - i * 3;
    if (score > best) {
      best = score;
      safest = angle;
    }
  }
  return safest;
}

function wantedAngle(world: World, rail: Rail): number {
  const goal = nextHold(world);
  if (!goal) return Math.PI;
  if (goal.id === rail.holdId) return goal.organ.facing + Math.PI;
  return angleOf(goal.x - rail.x, goal.y - rail.y);
}

function distanceToDanger(world: World, place: Vec): number {
  let least = 600;
  for (const shot of world.shots)
    if (!shot.fromPlayer) least = Math.min(least, Math.hypot(shot.x - place.x, shot.y - place.y) - shot.r);
  for (const minion of world.minions)
    if (minion.mode !== 'docked') least = Math.min(least, Math.hypot(minion.x - place.x, minion.y - place.y));
  return least;
}
