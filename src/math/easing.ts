import { TAU, shortestTurn } from './angles.ts';
import { clamp, mod } from './scalars.ts';

/** 0..1 with soft ends. Values outside are clamped. */
export const smoothstep = (t: number): number => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};

/** How much of the remaining distance to cover in `dt` seconds when closing in at `rate` per second. */
export const followShare = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Closes in on `target`, quickly at first. Frame-rate independent. */
export const approach = (value: number, target: number, rate: number, dt: number): number =>
  value + (target - value) * followShare(rate, dt);

/** Moves toward `target` by at most `step`. */
export const stepToward = (value: number, target: number, step: number): number =>
  value + clamp(target - value, -step, step);

/** Turns a heading toward `target` by at most `step`, the shorter way round. */
export const turnToward = (angle: number, target: number, step: number): number =>
  mod(angle + clamp(shortestTurn(angle, target), -step, step), TAU);
