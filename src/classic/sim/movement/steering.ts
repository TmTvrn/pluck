// What an arrow means to a riding top: which way round to swing, or a change of lane.
import type { Vec } from '../../../math/index.ts';
import type { Rail, World } from '../../model/index.ts';
import type { MotionNotes, Swing } from '../top/index.ts';
import { forgetSwing } from '../top/index.ts';
import type { Press } from './arrows.ts';
import { changeLane, neighbourRail, touchingRail } from './lanes.ts';
import { RIDING_TUNING } from './riding-tuning.ts';

/** A swing younger than this, in seconds, was only the first finger of a pair landing. */
const YOUNG_SWING = 0.09;
/** Seconds after the last arrow lifts that its swing still counts. */
const SWING_LINGERS = 0.22;

/** Acts on this tick's presses, then on a change of lane that was waiting for the last hop to end. */
export function steer(
  world: World,
  motion: MotionNotes,
  rail: Rail,
  presses: readonly Press[],
  dt: number,
): void {
  const top = world.top;
  for (const press of presses) if (top.mode === 'rail') obeyPress(world, motion, rail, press);
  motion.swing.age += dt;
  motion.hopLeft = Math.max(0, motion.hopLeft - dt);
  const next = motion.nextLane;
  if (!next || top.mode !== 'rail') return;
  next.secondsLeft -= dt;
  if (next.secondsLeft <= 0) motion.nextLane = undefined;
  else if (motion.hopLeft <= 0) {
    motion.nextLane = undefined;
    changeLane(world, motion, rail, next.isOutward, next);
  }
}

function obeyPress(world: World, motion: MotionNotes, rail: Rail, press: Press): void {
  const { arrows, swing } = motion;
  if (press.resumedSwing !== undefined) {
    if (press.resumedSwing) beginSwing(swing, press.resumedSwing, press);
    return;
  }
  const top = world.top;
  const outX = Math.sin(top.angle);
  const outY = -Math.cos(top.angle);
  const isPair = arrows.x.held !== 0 && arrows.y.held !== 0;
  const isYoung = swing.age < YOUNG_SWING;

  // On the diagonals only two arrows together point straight in or out, so a pair is read first.
  if (isPair && !press.isWhole) {
    const outward = (arrows.x.held * outX + arrows.y.held * outY) * Math.SQRT1_2;
    if (Math.abs(outward) > Math.cos(RIDING_TUNING.pair)) {
      if (isYoung) forgetSwing(swing);
      const direction = { x: arrows.x.held * Math.SQRT1_2, y: arrows.y.held * Math.SQRT1_2 };
      changeLane(world, motion, rail, outward > 0, direction);
      return;
    }
  }

  const outward = press.x * outX + press.y * outY;
  const along = -press.x * outY + press.y * outX;
  const isOutward = outward > 0;
  const swingNow = swing.way || (arrows.looseFor < SWING_LINGERS ? swing.before : 0);
  const wouldLetGo =
    rail.spiral !== undefined ||
    (isOutward &&
      !neighbourRail(world, rail, 1) &&
      !touchingRail(world, rail, press, RIDING_TUNING.touchAsk));
  // Rolling a finger on to the next arrow a little early is still "keep going", not "dive in".
  const isRolling = swing.way !== 0 && isPair && along * swing.way > 0;
  const cone = wouldLetGo ? RIDING_TUNING.letGo : isRolling ? RIDING_TUNING.pair : RIDING_TUNING.lane;
  if (Math.abs(outward) > Math.cos(cone)) {
    if (press.isWhole && isYoung) forgetSwing(swing);
    if (isOutward || rail.spiral || neighbourRail(world, rail, -1)) {
      changeLane(world, motion, rail, isOutward, press);
      return;
    }
    // The innermost rail: there is nothing further in.
    if (swing.way || (rail.holdId !== undefined && Math.abs(along) < 0.2)) return;
  }

  // The arrow opposite the one that began this swing always turns it back, wherever the top has got to.
  const isOpposite = press.x * swing.arrowX + press.y * swing.arrowY < -0.9;
  if (swingNow && isOpposite) beginSwing(swing, -swingNow, press);
  else beginSwing(swing, Math.abs(along) < 0.05 ? swing.last : Math.sign(along), press);
}

function beginSwing(swing: Swing, way: number, arrow: Vec): void {
  if (way !== swing.way) swing.age = 0;
  swing.way = swing.last = way;
  swing.arrowX = arrow.x;
  swing.arrowY = arrow.y;
}
