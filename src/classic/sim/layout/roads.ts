// The roads between the lands.
import type { Vec } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import { atClock, landSpec } from './lands.ts';

/** `a` and `b` are the lands it joins, and `points` its bends from one Hold to the other. */
export interface Road {
  id: string;
  a: LandId;
  b: LandId;
  points: Vec[];
  halfWidth: number;
}

const road = (a: LandId, b: LandId, ...bends: Vec[]): Road => ({
  id: `${a}-${b}`,
  a,
  b,
  points: [landSpec(a), ...bends, landSpec(b)].map(({ x, y }) => ({ x, y })),
  halfWidth: 300,
});

export const ROADS: readonly Road[] = [
  road('suede', 'gill'),
  road('suede', 'pith'),
  road('suede', 'marrow'),
  road('suede', 'tendon'),
  road('suede', 'plaster'),
  road('gill', 'marrow'),
  road('pith', 'tendon'),
  road('gill', 'plaster'),
  road('pith', 'plaster'),
  // The low road, by way of the loop south of Suede.
  road('marrow', 'tendon', atClock('suede', [180, 1430])),
];

/** Length of a road from its `a` end to its `b` end. */
export function roadLength({ points }: Road): number {
  let length = 0;
  for (let i = 1; i < points.length; i++)
    length += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return length;
}
