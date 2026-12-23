import type { Random } from './tape.ts';
import { Tape } from './tape.ts';

/** Makes one take of an object being struck, as samples between -1 and 1. No two takes are alike. */
export type Recipe = (sampleRate: number, random: Random) => Float32Array;

/** A recipe that plays onto a blank tape of the given length. */
export const recipe =
  (seconds: number, perform: (tape: Tape) => void): Recipe =>
  (sampleRate, random) => {
    const tape = new Tape(sampleRate, seconds, random);
    perform(tape);
    return tape.finish();
  };
