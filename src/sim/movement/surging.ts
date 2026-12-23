import type { World } from '../../model/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { makeNoise } from '../top/index.ts';

/** `wait` is the rest between surges. A press up to `buffer` seconds early still counts. */
export const SURGE = { impulse: 390, cap: 880, time: 0.34, wait: 2.2, buffer: 0.15 } as const;

export const canSurge = (world: World, motion: MotionNotes): boolean =>
  motion.surgeAskedLeft > 0 && world.top.surgeCooldown <= 0;

/** The top has surged along this heading. Its new speed is the caller's business. */
export function noteSurge(world: World, motion: MotionNotes, heading: number): void {
  const top = world.top;
  motion.surgeAskedLeft = 0;
  top.surgeLeft = SURGE.time;
  top.surgeCooldown = SURGE.wait;
  makeNoise(world, top.x, top.y, 0.7);
  world.events.push({ type: 'surge', x: top.x, y: top.y, angle: heading });
}
