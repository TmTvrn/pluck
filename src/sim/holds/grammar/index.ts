// The grammar every Hold speaks: sleep and waking, wind-ups, swelling cells, aimed glass, damage, letting go.
export { advance, begin, cancel, finish, sayAct } from './acts.ts';
export type { Stage } from './acts.ts';
export { advanceAim, isAiming, takeAim } from './aimed-glass.ts';
export type { HoldBehaviour } from './behaviour.ts';
export {
  angleFrom,
  cellCentre,
  makeArcCell,
  makeGemCell,
  makeJoint,
  placeAt,
  poseRing,
  powerFrom,
} from './body.ts';
export { damageCell, dropCell, isShed, shedCell } from './cells.ts';
export { advanceSwelling, keepFed, swell } from './crystals.ts';
export { DAMAGE } from './damage.ts';
export { carry, fling, pluck, seize, drop } from './grabbing.ts';
export { holdById, makeHold, updateHold } from './living.ts';
export type { HoldMemory } from './memory.ts';
export { memoryOf, remember } from './memory.ts';
export { canBeHurt, damageOrgan, freeHold, isOrganOpen, markFree, stunOrgan } from './organ.ts';
export { pullAt } from './pull.ts';
export { bearing, faceAngle, faceTop, near, nearTop, predictTop, range } from './senses.ts';
export { GLASS_SHOT, lob, recallShots, sendRing, shoot, shootGlass } from './shots.ts';
export type { Gap } from './shots.ts';
export { say } from './speech.ts';
export { sweepCircle } from './sweeps.ts';
export { traceHold, traceHolds } from './trace-holds.ts';
export { recoverHold } from './waking.ts';
