// What a voice is, and the few tools all of them are made with. No clicks, no clipping, and the same every time.
import { TAU } from '../../../math/index.ts';

/** One moment of a voice, and what it has to remember from one to the next. */
export interface Note {
  /** Seconds into it, and the same as a share of the whole. */
  t: number;
  u: number;
  readonly lasts: number;
  readonly rate: number;
  /** -1 to 1, fresh every moment. */
  noise: number;
  /** The step of the ladder it is on, as a pitch. */
  readonly hz: number;
  readonly size: number;
  readonly chain: number;
  /** Up to three oscillators, each as far round as it has come. */
  a: number;
  b: number;
  c: number;
  /** Noise with its top cut off, and that once more. */
  low: number;
  lower: number;
}

export interface Voice {
  /** Seconds. */
  lasts: number;
  /** Goes up the ladder with a run of hits. */
  isTuned?: boolean;
  /** 0.95 unless it says so. */
  loud?: number;
  sound(note: Note): number;
}

/** Up quickly, down slowly, and silent at the end. */
export function env(t: number, lasts: number, attack = 0.005): number {
  const up = Math.min(1, t / Math.max(0.001, attack));
  const down = Math.exp((-4.8 * Math.max(0, t - attack)) / Math.max(0.01, lasts - attack));
  const tail = t > lasts - 0.01 ? Math.max(0, (lasts - t) / 0.01) : 1;
  return up * down * tail;
}

/** A pitch that stays where it is. */
export const tone = (hz: number, t: number): number => Math.sin(TAU * hz * t);

/** Pitches that may slide: each turns its own oscillator on. */
export const run = (note: Note, hz: number): number => Math.sin((note.a += (TAU * hz) / note.rate));
export const runB = (note: Note, hz: number): number => Math.sin((note.b += (TAU * hz) / note.rate));
export const runC = (note: Note, hz: number): number => Math.sin((note.c += (TAU * hz) / note.rate));

/** Noise with the top cut off: the smaller the share, the darker. Once a moment. */
export const hush = (note: Note, share: number): number => (note.low += (note.noise - note.low) * share);

/** The same thing `many` times, one after the other: `each` gets its number and its own seconds. */
export function row(many: number, t: number, apart: number, each: (k: number, dt: number) => number): number {
  let sum = 0;
  for (let k = 0; k < many; k++) {
    const dt = t - k * apart;
    if (dt > 0) sum += each(k, dt);
  }
  return sum;
}
