// Listening to a place, and pulling toward it. The Listener's habit, and the Still's.
import type { Vec } from '../../../../math/index.ts';
import type { Hold, Joint } from '../../../model/index.ts';
import type { HoldMemory } from '../grammar/index.ts';
import { memoryOf } from '../grammar/index.ts';

export interface EarMemory extends HoldMemory {
  /** The place it is listening to. */
  earX: number;
  earY: number;
  /** 0..1: how sure it is. */
  sure: number;
  /** Strength of the pull toward that place. */
  tug: number;
}

/** Seconds a yank lasts. */
export const YANK_TIME = 0.9;
/** The pull is felt this far from the place, and eases off within TUG_SOFT of it. */
const TUG_REACH = 620;
const TUG_SOFT = 60;

export const newEar = (place: Vec): Omit<EarMemory, keyof HoldMemory> => ({
  earX: place.x,
  earY: place.y,
  sure: 0,
  tug: 0,
});

export function attendTo(hold: Hold, place: Vec): void {
  const memory = memoryOf<EarMemory>(hold);
  memory.earX = place.x;
  memory.earY = place.y;
}

/** Shows the place it listens to on a joint. */
export function poseEar(hold: Hold, joint: Joint): void {
  const memory = memoryOf<EarMemory>(hold);
  joint.x = memory.earX;
  joint.y = memory.earY;
  joint.value = memory.sure;
}

/** Swells and dies away over a yank. */
export const yankStrength = (strongest: number, elapsed: number): number =>
  strongest * Math.sin(Math.min(1, elapsed / YANK_TIME) * Math.PI);

export function tugTowardEar(hold: Hold, point: Vec): Vec | undefined {
  const { earX, earY, tug } = memoryOf<EarMemory>(hold);
  if (tug <= 0) return undefined;
  const dx = earX - point.x;
  const dy = earY - point.y;
  const distance = Math.hypot(dx, dy);
  if (distance > TUG_REACH || distance < 1) return undefined;
  const strength = tug * Math.min(1, distance / TUG_SOFT) * (1 - distance / TUG_REACH);
  return { x: (dx / distance) * strength, y: (dy / distance) * strength };
}
