// A Hold lets go: the land about it wakes, and the next lands swing open.
import { smoothstep } from '../../../math/index.ts';
import type { Hold, Land, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { holdById } from '../holds/index.ts';
import { LAND_SPECS } from '../layout/index.ts';
import { addSpin } from '../top/index.ts';
import { replanRoute } from './lamps.ts';
import { isFree, landById } from './lookup.ts';

/** Seconds the world takes to wake when a Hold lets go. */
export const FREEING_TIME = 4.6;
/** When, within that, the camera has risen and the next lands begin to open. */
export const RISE_TIME = 1.5;
/** After that each land waits a little longer than the last, and takes this long to open. */
const FIRST_OPENING = RISE_TIME + 0.15;
const BETWEEN_OPENINGS = 0.32;
const OPENING_TIME = 1.5;
/** Spin given back for freeing a Hold. */
const FREEING_SPIN = 0.4;

interface Opening {
  land: Land;
  startsAt: number;
}
const plansOf = privateNotes((): { openings: Opening[] } => ({ openings: [] }));

/** Lands swinging open in this freeing. */
export const openingLands = (world: World): Land[] => plansOf(world).openings.map(({ land }) => land);

export function beginFreeing(world: World, hold: Hold): void {
  world.phase = 'freeing';
  world.phaseTime = 0;
  world.shots = world.shots.filter((shot) => shot.fromPlayer);
  world.minions = world.minions.filter(
    (minion) => minion.homeId !== hold.id && minion.mode !== 'hunting' && minion.mode !== 'warning',
  );
  if (world.top.mode === 'held') world.top.mode = 'free';
  world.top.fieldUp = false;
  addSpin(world, FREEING_SPIN);
  const land = landById(world, hold.land);
  land.done = land.holds.every((id) => isFree(holdById(world, id)!));
  plansOf(world).openings = planOpenings(world);
  const outerRail = world.rails.filter((rail) => rail.holdId === hold.id).at(-1);
  if (outerRail) world.checkpoint = outerRail.id;
}

function planOpenings(world: World): Opening[] {
  return LAND_SPECS.map((spec) => ({ land: landById(world, spec.id), after: spec.after }))
    .filter(({ land, after }) => land.open === 0 && after.every((landId) => landById(world, landId).done))
    .map(({ land }, i) => ({ land, startsAt: FIRST_OPENING + i * BETWEEN_OPENINGS }));
}

export function continueFreeing(world: World): void {
  world.shots = world.shots.filter((shot) => shot.fromPlayer);
  world.top.safeFor = Math.max(world.top.safeFor, 1);
  for (const land of world.lands)
    if (land.done && land.moving < 1)
      land.moving = Math.max(land.moving, smoothstep((world.phaseTime - 0.5) / (FREEING_TIME - 0.7)));
  for (const { land, startsAt } of plansOf(world).openings) {
    const t = (world.phaseTime - startsAt) / OPENING_TIME;
    if (land.open === 0 && t > 0) world.events.push({ type: 'open-land', land: land.id });
    land.open = t <= 0 ? 0 : Math.max(0.001, smoothstep(t));
  }
  if (world.phaseTime >= FREEING_TIME) endFreeing(world);
}

function endFreeing(world: World): void {
  for (const { land } of plansOf(world).openings) land.open = 1;
  for (const land of world.lands) if (land.done) land.moving = 1;
  plansOf(world).openings = [];
  replanRoute(world);
  const isLast = world.holds.every(isFree);
  world.phase = isLast ? 'ending' : 'play';
  world.phaseTime = 0;
  if (!isLast) return;
  world.minions = [];
  world.events.push({ type: 'ending' });
}
