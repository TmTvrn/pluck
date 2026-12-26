import type { Vec } from '../../math/index.ts';

/** Looks down at (x, y) on the ground from `distance`, tilted `tilt` radians from straight down. */
export interface Camera extends Vec {
  distance: number;
  tilt: number;
  turn: number;
  vx: number;
  vy: number;
}
