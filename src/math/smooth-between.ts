import { smoothstep } from './easing.ts';

/** 0 at `from`, 1 at `to`, with soft ends, like GLSL's smoothstep. `from` may be the larger one. */
export const smoothBetween = (from: number, to: number, value: number): number =>
  smoothstep((value - from) / (to - from));

/** Up between the first two, there till the third, down till the last. */
export const during = (a: number, b: number, c: number, d: number, value: number): number =>
  smoothBetween(a, b, value) * (1 - smoothBetween(c, d, value));
