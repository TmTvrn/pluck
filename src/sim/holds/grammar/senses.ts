// What a Hold knows of the top.
import type { Vec } from '../../../math/index.ts';
import { angleOf, pointAt, shortestTurn, turnToward } from '../../../math/index.ts';
import type { Cell, Hold, Rail, World } from '../../../model/index.ts';
import { angleFrom, cellCentre } from './body.ts';

/** Share of your speed a Hold allows for when it aims ahead of you: never quite enough. */
export const LEAD = 0.65;
/** It looks no further ahead than this many seconds. */
const FORESIGHT = 0.9;

export const bearing = (world: World, hold: Hold): number =>
  angleOf(world.top.x - hold.x, world.top.y - hold.y);

export const range = (world: World, hold: Hold): number =>
  Math.hypot(world.top.x - hold.x, world.top.y - hold.y);

export function faceAngle(hold: Hold, angle: number, step: number): void {
  hold.organ.facing = turnToward(hold.organ.facing, angle, step);
}

export const faceTop = (world: World, hold: Hold, step: number): void =>
  faceAngle(hold, bearing(world, hold), step);

/** The rail the top is riding. */
export function railUnderTop({ top, rails }: World): Rail | undefined {
  return top.mode === 'rail' ? rails.find((rail) => rail.id === top.railId) : undefined;
}

/** Where the top will roughly be: along its rail if it rides one, straight on if it is loose. */
export function predictTop(world: World, seconds: number): Vec {
  const top = world.top;
  const ahead = Math.min(FORESIGHT, seconds) * LEAD;
  const rail = railUnderTop(world);
  if (rail && !rail.spiral) return pointAt(rail, top.angle + top.orbit * ahead, rail.r);
  return { x: top.x + top.vx * ahead, y: top.y + top.vy * ahead };
}

/** How badly a cell is placed. Anything over 9 is out of the question. */
export type CellCost = (cell: Cell, index: number) => number;

/** Prefers cells near an angle seen from the organ, and rules out those more than `within` from it. */
export const near =
  (hold: Hold, angle: number, within: number): CellCost =>
  (cell) => {
    const off = Math.abs(shortestTurn(angle, angleFrom(hold, cellCentre(cell))));
    return off < within ? off : 99;
  };

/** Prefers cells on the top's side. */
export const nearTop = (world: World, hold: Hold, within: number): CellCost =>
  near(hold, bearing(world, hold), within);
