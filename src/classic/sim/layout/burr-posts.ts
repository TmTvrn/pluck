// Where the burrs that walk the open ground start from.
import type { Vec } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import type { ClockPosition } from './lands.ts';
import { atClock } from './lands.ts';

const POSTS: readonly (readonly [LandId, ClockPosition])[] = [
  ['gill', [285, 720]],
  ['gill', [148, 1050]],
  ['pith', [292, 880]],
  ['pith', [128, 900]],
  ['marrow', [320, 900]],
  ['marrow', [60, 940]],
  ['tendon', [198, 1040]],
  ['tendon', [350, 1050]],
  ['plaster', [245, 1000]],
  ['plaster', [114, 1000]],
  ['plaster', [345, 1000]],
];

export interface BurrPost extends Vec {
  land: LandId;
}

export const BURR_POSTS: readonly BurrPost[] = POSTS.map(([land, position]) => ({
  land,
  ...atClock(land, position),
}));
