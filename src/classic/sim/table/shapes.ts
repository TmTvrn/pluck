import type { Part } from '../../model/index.ts';

/** Half thickness of a segment that says 0. */
const THIN = 7;

/** Segments are capsules from x,y to x2,y2 with half thickness r. Everything else is round, with radius r. */
export const isSegment = (part: Part): boolean =>
  part.kind === 'sling' || part.kind === 'wall' || part.kind === 'gate' || part.kind === 'flipper';

export const halfThickness = (part: Part): number => (part.r > 0 ? part.r : THIN);
