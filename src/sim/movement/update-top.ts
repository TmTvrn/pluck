// One tick of the top's motion, in order.
import type { Intent, Top, World } from '../../model/index.ts';
import { traceHolds } from '../holds/index.ts';
import { swingFlipper, traceParts } from '../table/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { TOP_RADIUS, forgetSwing, motionOf, riddenRail, struggle, updateSpin } from '../top/index.ts';
import { readArrows } from './arrows.ts';
import { fly } from './flying.ts';
import { ride } from './riding.ts';
import { steer } from './steering.ts';
import { SURGE } from './surging.ts';

export function updateTop(world: World, dt: number, intent: Intent): void {
  const top = world.top;
  const motion = motionOf(top);
  runTimers(top, motion, dt);
  motion.surgeAskedLeft = intent.surge ? SURGE.buffer : Math.max(0, motion.surgeAskedLeft - dt);
  updateSpin(world, dt);
  if (wasPlacedBySomeone(top, motion)) forgetSprings(motion);
  if (top.mode === 'rail' && !riddenRail(world)) {
    top.mode = 'free';
    top.railId = undefined;
  }

  const presses = readArrows(motion, intent);
  if (top.mode === 'down') slideToRest(world, dt);
  else if (top.mode === 'held') struggle(world, dt, presses.length + Number(intent.surge));
  else {
    answerSurgeKey(world, motion, intent);
    const railBefore = riddenRail(world);
    if (railBefore) steer(world, motion, railBefore, presses, dt);
    // It may have hopped, crossed or let go.
    const rail = riddenRail(world);
    if (rail) ride(world, motion, rail, dt, intent);
    else fly(world, motion, dt, intent);
  }

  noteLooseArrows(motion, dt);
  const { lastSeen } = motion;
  lastSeen.railId = top.railId;
  lastSeen.x = top.x;
  lastSeen.y = top.y;
}

function runTimers(top: Top, motion: MotionNotes, dt: number): void {
  top.safeFor = Math.max(0, top.safeFor - dt);
  top.surgeLeft = Math.max(0, top.surgeLeft - dt);
  top.surgeCooldown = Math.max(0, top.surgeCooldown - dt);
  top.recoil = Math.max(0, top.recoil - dt * 6);
  motion.crossedLeft = Math.max(0, motion.crossedLeft - dt);
  motion.leftRail.waitLeft = Math.max(0, motion.leftRail.waitLeft - dt);
  motion.glideLeft = Math.max(0, motion.glideLeft - dt);
  motion.sinceBounce += dt;
  motion.bumpQuietLeft = Math.max(0, motion.bumpQuietLeft - dt);
  motion.ramRestLeft = Math.max(0, motion.ramRestLeft - dt);
  motion.slipLeft = Math.max(0, motion.slipLeft - dt);
  motion.slideLeft = Math.max(0, motion.slideLeft - dt);
  motion.jolt *= Math.exp(-dt * 3);
}

const wasPlacedBySomeone = (top: Top, { lastSeen }: MotionNotes): boolean =>
  lastSeen.railId !== top.railId || Math.hypot(top.x - lastSeen.x, top.y - lastSeen.y) > 1;

/** After a reset or a story beat the top starts clean, never flung by an old spring. */
function forgetSprings(motion: MotionNotes): void {
  motion.spring.offset = motion.spring.speed = 0;
  forgetSwing(motion.swing);
  motion.hopLeft = 0;
  motion.nextLane = undefined;
  motion.touchingGap = Infinity;
}

function slideToRest(world: World, dt: number): void {
  const top = world.top;
  const slowing = Math.exp(-dt * 3);
  top.vx *= slowing;
  top.vy *= slowing;
  top.orbit = 0;
  const x = top.x + top.vx * dt;
  const y = top.y + top.vy * dt;
  if (traceParts(world, top.x, top.y, x, y, TOP_RADIUS) || traceHolds(world, top.x, top.y, x, y, TOP_RADIUS))
    return;
  top.x = x;
  top.y = y;
}

/** The surge key swings a flipper if one has the top in reach. Failing that the press waits for ride or fly to use it. */
function answerSurgeKey(world: World, motion: MotionNotes, intent: Intent): void {
  if (motion.surgeAskedLeft > 0 && swingFlipper(world)) motion.surgeAskedLeft = 0;
  else if (intent.surge && world.top.surgeCooldown > SURGE.buffer) world.events.push({ type: 'no-surge' });
}

function noteLooseArrows({ arrows, swing }: MotionNotes, dt: number): void {
  if (arrows.x.held || arrows.y.held) {
    arrows.looseFor = 0;
    return;
  }
  if (swing.way) swing.before = swing.way;
  swing.way = 0;
  arrows.looseFor += dt;
}
