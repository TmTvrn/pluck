// While the top's mode is 'held', whoever holds it moves it. Mashing the arrows and Z shortens the wait.
import { alongHeading, angleOf } from '../../../math/index.ts';
import type { World } from '../../model/index.ts';
import { forgetSwing, motionOf } from './motion-notes.ts';
import { holdInReach } from './target.ts';

/** Seconds each mash of a key takes off the grip. */
const MASH = 0.11;
/** Kept this long past the end of a grip, the top tears itself loose at `speed`. */
const OVERDUE = { after: 0.6, speed: 420 } as const;

/** Something takes hold of the top for `seconds`. It should let go when grabTimeLeft is 0. */
export function grabTop(world: World, seconds = 1): void {
  const top = world.top;
  if (top.mode === 'down' || top.mode === 'held') return;
  top.mode = 'held';
  top.railId = undefined;
  top.vx = top.vy = top.orbit = 0;
  const { grip } = motionOf(top);
  grip.left = seconds;
  grip.overdue = 0;
}

/** Seconds the grip still has; 0 when it should let go, or nothing is held. */
export const grabTimeLeft = (world: World): number =>
  world.top.mode === 'held' ? Math.max(0, motionOf(world.top).grip.left) : 0;

/** Lets the top go at a speed. Rails will not take it back at once. */
export function releaseTop(world: World, vx: number, vy: number): void {
  const top = world.top;
  if (top.mode !== 'held') return;
  top.mode = 'free';
  top.vx = vx;
  top.vy = vy;
  const motion = motionOf(top);
  motion.sinceBounce = 0;
  motion.airTime = 0;
  motion.lastSeen.x = top.x;
  motion.lastSeen.y = top.y;
  forgetSwing(motion.swing);
}

/** Each tick of being held. */
export function struggle(world: World, dt: number, mashes: number): void {
  const top = world.top;
  const motion = motionOf(top);
  const { grip } = motion;
  grip.left -= dt + mashes * MASH;
  motion.airTime = 0;
  if (grip.left > 0) {
    grip.overdue = 0;
    return;
  }
  // Whoever holds it should have let go by now.
  grip.overdue += dt;
  if (grip.overdue <= OVERDUE.after) return;
  const hold = holdInReach(world);
  const away = hold ? angleOf(top.x - hold.x, top.y - hold.y) : top.facing;
  const velocity = alongHeading(away, OVERDUE.speed);
  releaseTop(world, velocity.x, velocity.y);
  grip.overdue = 0;
}
