// What a Hold remembers from one tick to the next. The model keeps it as a bag of numbers, which is all others need;
// inside the Holds each kind names what it keeps there with an interface of its own.
//
// Read from outside, so renaming these means looking there too: t, going, rest, windFor, grip, extent, turn, sure,
// and what a hand is doing (f, g, b, dir, tx, ty).
import type { Hold } from '../../../model/index.ts';

export interface HoldMemory {
  // The act in progress.
  /** Seconds the wind-up is to last. */
  windFor: number;
  /** Seconds into the wind-up, and after it into the act itself. */
  t: number;
  /** 1 once the wind-up is over. */
  going: number;
  /** Seconds before it may begin another act, and how many it has begun. */
  rest: number;
  step: number;

  // The organ.
  /** How open it would like to be: 0 shut, 1 open. */
  want: number;
  /** Seconds left of holding still and open after it has done something. */
  quiet: number;

  // Living.
  /** Seconds the top has been too far off to care about. */
  away: number;
  /** 1 once it has woken for the first time. */
  met: number;
  /** When it last spoke, and seconds before it speaks unprompted. */
  said: number;
  idle: number;
  /** Seconds before a broken cell grows back by itself. */
  mend: number;
  /** How far from its centre its solid parts reach. */
  extent: number;
  /** 1 while it has the top in hand. */
  grip: number;

  // Shooting.
  /** Seconds since it last sent something you could catch, and how many it has coughed up itself. */
  fed: number;
  coughs: number;
  /** Shots of black glass still to come in a burst, seconds before the next, and which way. */
  burst: number;
  burstIn: number;
  burstAt: number;
}

export const newMemory = (): HoldMemory => ({
  windFor: 1,
  t: 0,
  going: 0,
  rest: 1.5,
  step: 0,
  want: 0,
  quiet: 0,
  away: 0,
  met: 0,
  said: -9,
  idle: 9,
  mend: 6,
  extent: 0,
  grip: 0,
  fed: 0,
  coughs: 0,
  burst: 0,
  burstIn: 0,
  burstAt: 0,
});

/** The Hold's memory, by the names its own kind gives it. */
export const memoryOf = <Memory extends HoldMemory = HoldMemory>(hold: Hold): Memory =>
  hold.memory as object as Memory;

/** Adds what its own kind remembers. */
export function remember<Memory extends HoldMemory>(hold: Hold, own: Omit<Memory, keyof HoldMemory>): void {
  Object.assign(hold.memory, own);
}
