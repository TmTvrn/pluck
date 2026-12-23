import type { Vec } from './vectors.ts';

/** An arrow of this `length` pointing along `heading`: a velocity, a shove, a step. */
export const alongHeading = (heading: number, length: number): Vec => ({
  x: Math.sin(heading) * length,
  y: -Math.cos(heading) * length,
});
