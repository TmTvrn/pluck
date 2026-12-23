// Every rail: those round the Holds, and the free ones the tables lay down.
//
// An open rail is a groove with no Hold and spiral.inner === r. With turns < 1 it is an arc (a ramp), clockwise from `from`.
// Riding off either end lets you go along the tangent.
import type { Rail } from '../../model/index.ts';
import type { HoldSpec } from './hold-specs.ts';
import { HOLD_SPECS } from './hold-specs.ts';
import { TABLES } from './parts.ts';

export const FREE_RAILS: readonly Rail[] = TABLES.flatMap((table) => table.rails);

/** Innermost first: the spiral if it has one, then its circles. */
function railsOf(spec: HoldSpec): Rail[] {
  const lanes: Pick<Rail, 'r' | 'spiral'>[] = spec.rails.map((r) => ({ r }));
  if (spec.spiral) {
    const { r, ...spiral } = spec.spiral;
    lanes.unshift({ r, spiral });
  }
  return lanes.map((shape, lane) => ({
    id: `${spec.id}:${lane}`,
    holdId: spec.id,
    land: spec.land,
    x: spec.x,
    y: spec.y,
    lane,
    ...shape,
  }));
}

/** A fresh copy of every rail, for a new world. */
export const makeRails = (): Rail[] => [
  ...HOLD_SPECS.flatMap(railsOf),
  ...FREE_RAILS.map((rail) => ({ ...rail })),
];
