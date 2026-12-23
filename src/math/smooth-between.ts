import { smoothstep } from './easing.ts';

/** 0 at `from`, 1 at `to`, with soft ends, like GLSL's smoothstep. `from` may be the larger one. */
export const smoothBetween = (from: number, to: number, value: number): number =>
  smoothstep((value - from) / (to - from));
