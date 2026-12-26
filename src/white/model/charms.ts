// Charms: small things you pick up between hollows and carry for the rest of the journey. Each changes how you play.
import type { Vec } from '../../math/index.ts';

/** One of two that rise beside a spring. Roll over it and it is yours; the other sinks back. */
export interface Gift extends Vec {
  charm: string;
  /** The hollow it rose in. */
  which: number;
  /** Seconds since it began to rise. */
  age: number;
  /** You have been clear of it since it rose, so that nothing is ever chosen by accident. */
  isReady: boolean;
  /** You have been clear of the spring since it rose: from then on the spring may throw you on without it. */
  isPassed?: boolean;
  /** Seconds since it was taken, or since the other was, or -1. */
  taken: number;
  sunk: number;
}

/** A stretch of the light a dash leaves behind. */
export interface Glide extends Vec {
  age: number;
}

/** What the charms you carry are in the middle of. */
export interface Toys {
  /** Oldest first. */
  ribbon: Glide[];
  /** Seconds left in which everybody else is slow, and before that can happen again. */
  breath: number;
  breathRest: number;
  /** Seconds the creature stays frozen, and before it can freeze again. */
  chill: number;
  chillRest: number;
  /** The seventh blade is on. It comes when the combo climbs above `sevenAt`. */
  hasSeventh: boolean;
  sevenAt: number;
  /** Seconds to the next spark off your rim, and to the next cut of the carousel into the creature. */
  sparkIn: number;
  cutIn: number;
  /** You were ramming a tick ago. */
  wasRam: boolean;
  /** Bursts about to knock their neighbours over. */
  falling: (Vec & { in: number; isArc?: boolean })[];
  /** Shots that have run into the silk. */
  stuck: number[];
}
export const noToys = (): Toys => ({
  ribbon: [],
  breath: 0,
  breathRest: 0,
  chill: 0,
  chillRest: 0,
  hasSeventh: false,
  sevenAt: 0,
  sparkIn: 0,
  cutIn: 0,
  wasRam: false,
  falling: [],
  stuck: [],
});

/** plain: as it was made. restless: a freed land again, faster and harder. creature: only its creature, nobody else. */
export type Way = 'plain' | 'restless' | 'creature';
