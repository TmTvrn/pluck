// Hundreds of parts, never more than a few of them near anything that moves. Parts stand still for the whole game, so
// where they are is worked out once.
import type { Part, World } from '../../model/index.ts';
import { listIndex } from '../../model/index.ts';
import { halfThickness, isSegment } from './shapes.ts';

/** Size of the squares the ground is sorted into. */
const SQUARE = 240;
/** Each square also knows the parts this far outside it. */
export const NEARBY = 200;
/** Room for this many squares either side of the middle, in each direction. */
const MOST_SQUARES = 4096;

const squareNumber = (x: number, y: number): number =>
  Math.floor(x / SQUARE) * MOST_SQUARES * 2 + Math.floor(y / SQUARE);

/** Every part that comes within NEARBY of x,y, and perhaps some that do not, in their usual order. Wells are left out: they touch nothing. */
export const partsNear = (world: World, x: number, y: number): readonly Part[] =>
  partsBySquare(world.parts).get(squareNumber(x, y)) ?? NONE;
const NONE: readonly Part[] = [];

export const flippersOf = (world: World): readonly Part[] => flippers(world.parts);
export const wellsOf = (world: World): readonly Part[] => wells(world.parts);
const flippers = listIndex((parts: readonly Part[]) => parts.filter((part) => part.kind === 'flipper'));
const wells = listIndex((parts: readonly Part[]) => parts.filter((part) => part.kind === 'well'));

const partsBySquare = listIndex((parts: readonly Part[]) => {
  const squares = new Map<number, Part[]>();
  for (const part of parts) {
    if (part.kind === 'well') continue;
    const { left, right, top, bottom } = boundsOf(part);
    for (let x = Math.floor(left / SQUARE); x <= Math.floor(right / SQUARE); x++)
      for (let y = Math.floor(top / SQUARE); y <= Math.floor(bottom / SQUARE); y++) {
        const key = x * MOST_SQUARES * 2 + y;
        const square = squares.get(key);
        if (square) square.push(part);
        else squares.set(key, [part]);
      }
  }
  return squares;
});

/** Everywhere from which the part is NEARBY, wherever it may swing. */
function boundsOf(part: Part): { left: number; right: number; top: number; bottom: number } {
  const { x, y } = part;
  const isLong = isSegment(part);
  const farX = isLong ? part.x2 : x;
  const farY = isLong ? part.y2 : y;
  const swing = part.kind === 'flipper' ? Math.hypot(farX - x, farY - y) : 0;
  const margin = NEARBY + swing + (isLong ? halfThickness(part) : part.r);
  return {
    left: Math.min(x, farX) - margin,
    right: Math.max(x, farX) + margin,
    top: Math.min(y, farY) - margin,
    bottom: Math.max(y, farY) + margin,
  };
}
