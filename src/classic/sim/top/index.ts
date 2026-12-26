export { NearMissWatch, rammed } from './close-calls.ts';
export { grabTimeLeft, grabTop, releaseTop, struggle } from './grabs.ts';
export { makeNoise } from './noise.ts';
export {
  railById,
  railRadiusAt,
  railRadiusToward,
  railSlope,
  riddenRail,
  spiralEnd,
  windingAt,
} from './rails.ts';
export {
  ACROSS_RAIL_LIMIT,
  TOP_SPEED_LIMIT,
  kickBack,
  launchTop,
  leanDirection,
  limitSpeed,
} from './shoves.ts';
export { SPIN, addSpin, isSinging, updateSpin } from './spin.ts';
export { strikeTop } from './strikes.ts';
export { holdInReach } from './target.ts';
export { CARRY_LIMIT, TOP_RADIUS, isPiercing, makeTop } from './top.ts';

// For sim/movement alone: the state it shares with whatever strikes, shoves and grabs the top.
export { RAIL_SPRING, forgetSwing, motionOf } from './motion-notes.ts';
export type { ArrowAxis, MotionNotes, Swing } from './motion-notes.ts';
