import type { Vec } from '../../../math/index.ts';
import { clamp } from '../../../math/index.ts';
import type { HoldKind, World } from '../../model/index.ts';

/** Distance at which a sound is half as loud, and at which it is fully to one side. */
const EARSHOT = 620;
const WIDEST_PAN = 0.6;

/** Where a sound comes from, as heard by the top. */
export interface Place {
  /** -1 left, 1 right. */
  pan: number;
  /** 1 on top of you, falling to 0 far away. */
  nearness: number;
}

export function placeOf({ top }: World, { x, y }: Vec): Place {
  const distance = Math.hypot(x - top.x, y - top.y);
  return {
    pan: clamp((x - top.x) / EARSHOT, -1, 1) * WIDEST_PAN,
    nearness: 1 / (1 + (distance / EARSHOT) ** 2),
  };
}

/** A Hold that is not there is out of earshot. */
export function placeOfHold(world: World, holdId: string): Place {
  const hold = world.holds.find((other) => other.id === holdId);
  return hold ? placeOf(world, hold) : { pan: 0, nearness: 0 };
}

export const kindOfHold = (world: World, holdId: string): HoldKind =>
  world.holds.find((other) => other.id === holdId)?.kind ?? 'looker';
