// X opens the field. Any crystal that touches it is yours; black glass passes straight through.
import type { World } from '../../model/index.ts';
import { BONUS, awardPoints } from '../table/index.ts';
import { CARRY_LIMIT, addSpin } from '../top/index.ts';

export const FIELD = {
  /** From the top's centre. */
  reach: 48,
  /** A catch within this many seconds of opening is hot. */
  hot: 0.14,
  capacity: CARRY_LIMIT,
} as const;
/** Breath runs from 1 to 0. Seconds a full one lasts empty-handed and carrying, and seconds it takes to come back. */
const BREATH = {
  lasts: 1.2,
  lastsCarrying: 2.4,
  recovers: 0.85,
  /** What opening costs, and the least that will open it. */
  open: 0.1,
  least: 0.14,
  /** What a catch gives back. */
  caught: 0.2,
  caughtHot: 0.45,
} as const;

export const canOpenField = (world: World): boolean => !world.top.fieldUp && world.top.breath > BREATH.least;

export function openField(world: World): void {
  const top = world.top;
  top.fieldUp = true;
  top.fieldTime = 0;
  top.breath -= BREATH.open;
  world.events.push({ type: 'field-open' });
}

export function closeField(world: World): void {
  world.top.fieldUp = false;
  world.top.fieldTime = 0;
  world.events.push({ type: 'field-close' });
}

/** Each tick the field is up. True if it caught something. */
export function holdFieldOpen(world: World, dt: number): boolean {
  const top = world.top;
  top.fieldTime += dt;
  top.breath = Math.max(0, top.breath - dt / (top.held.length ? BREATH.lastsCarrying : BREATH.lasts));
  return catchCrystals(world);
}

export function recoverBreath(world: World, dt: number): void {
  world.top.breath = Math.min(1, world.top.breath + dt / BREATH.recovers);
}

function catchCrystals(world: World): boolean {
  const top = world.top;
  const hot = top.fieldTime <= FIELD.hot;
  let hasCaught = false;
  for (let i = world.shots.length - 1; i >= 0 && top.held.length < FIELD.capacity; i--) {
    const { x, y, r, power, fromPlayer, ring } = world.shots[i]!;
    if (fromPlayer || !power || ring || Math.hypot(x - top.x, y - top.y) > FIELD.reach + r) continue;
    world.shots.splice(i, 1);
    top.held.push({ power, hot });
    hasCaught = true;
    top.breath = Math.min(1, top.breath + (hot ? BREATH.caughtHot : BREATH.caught));
    if (hot) {
      addSpin(world, 0.075);
      awardPoints(world, BONUS.hotCatch, x, y);
    }
    world.events.push({ type: 'catch', power, hot, count: top.held.length, x, y });
    if (top.held.length === FIELD.capacity) world.events.push({ type: 'field-full' });
  }
  return hasCaught;
}
