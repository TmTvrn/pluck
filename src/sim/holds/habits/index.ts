// Habits more than one Hold has. Each was one Hold's own before the Still took it.
export { giveHand, handOf } from './hand.ts';
export type { HandShape } from './hand.ts';
export { beginHandMove, continueHandMove, newHandMemory } from './hand-moves.ts';
export type { HandMemory, HandTempo, OpeningMove } from './hand-moves.ts';
export { YANK_TIME, attendTo, newEar, poseEar, tugTowardEar, yankStrength } from './listening.ts';
export type { EarMemory } from './listening.ts';
export {
  INHALE_RISE,
  beginGale,
  blowGale,
  chew,
  jawAngle,
  jawOpening,
  mouthDraught,
  newMouth,
  swallow,
} from './mouth.ts';
export type { MouthMemory } from './mouth.ts';
export { towardSpringy } from './springy.ts';
