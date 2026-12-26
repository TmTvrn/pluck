// What only one land sounds like: wheels that let go, clay under your blades, water that
// swallows you, moons that leave their round.
import { TAU } from '../../math/index.ts';
import type { EventType } from '../model/index.ts';

export type LandVoice = 'whirl' | 'carve' | 'slam' | 'sink' | 'gush' | 'tingle' | 'moonOff';

export const LAND_VOICES: readonly LandVoice[] = [
  'whirl',
  'carve',
  'slam',
  'sink',
  'gush',
  'tingle',
  'moonOff',
];

/** The voice of an event of one of the lands, and how loud. */
export const LAND_EVENTS: Partial<Record<EventType, readonly [voice: LandVoice, level: number]>> = {
  whirl: ['whirl', 0.95],
  carve: ['carve', 0.34],
  slam: ['slam', 1],
  sink: ['sink', 0.7],
  gush: ['gush', 0.62],
  tingle: ['tingle', 0.6],
  'moon-off': ['moonOff', 0.72],
};

/** Seconds. */
export const LAND_LASTS: Record<LandVoice, number> = {
  whirl: 1.15,
  carve: 0.13,
  slam: 0.85,
  sink: 0.5,
  gush: 0.5,
  tingle: 0.4,
  moonOff: 0.9,
};

const dies = (t: number, speed: number, attack = 0.004): number =>
  t < 0 ? 0 : Math.min(1, t / attack) * Math.exp(-speed * t);

/** One voice, sample by sample. */
export function landSound(kind: LandVoice, rate: number, random: () => number, size: number): Float32Array {
  const lasts = LAND_LASTS[kind];
  const out = new Float32Array(Math.ceil(rate * lasts));
  let [phase, other, low, lower] = [0, 0, 0, 0];
  /** Runs an oscillator on, whatever its pitch does. */
  const run = (hz: number): number => Math.sin((phase += (TAU * hz) / rate));
  const run2 = (hz: number): number => Math.sin((other += (TAU * hz) / rate));
  /** Noise with the top cut off, then with the bottom cut off too. */
  const hush = (top: number, bottom = 0): number => {
    low += (random() * 2 - 1 - low) * top;
    lower += (low - lower) * bottom;
    return low - lower;
  };
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    const u = t / lasts;
    let s = 0;
    switch (kind) {
      case 'whirl': {
        // It sings, lets go, and everything that was on it goes past your ears.
        const after = t - 0.07;
        s = run(240 * 2 ** (1.6 * Math.min(1, t / 0.09) - 2.4 * Math.max(0, after))) * dies(t, 3.6) * 0.45;
        s += Math.sin(TAU * (88 - 34 * Math.min(1, t / 0.3)) * t) * dies(after, 6) * 0.75;
        const past = 0.5 + 0.5 * Math.cos(TAU * (7.5 * t - 4 * t * t));
        s += hush(0.24, 0.03) * past * dies(after, 3.4, 0.05) * 1.1;
        for (let k = 0; k < 4; k++)
          s += Math.sin(TAU * [784, 880, 988, 1175][k]! * t) * dies(t - 0.1 - 0.07 * k, 9) * 0.11;
        break;
      }
      case 'carve':
        // A wire through wet clay.
        s = hush(0.42, 0.14) * dies(t, 20, 0.008) * 1.2 + run(300 + 260 * u) * dies(t, 26, 0.006) * 0.28;
        break;
      case 'slam': {
        const thud = Math.sin(TAU * (92 - 52 * Math.min(1, t * 5)) * t) * dies(t, 6, 0.003);
        // Wet: the slap comes with it, and then the ground rolls away.
        s = thud * 0.95 + hush(0.5, 0.06) * dies(t, 26, 0.002) * 0.9;
        s += run(46 + 8 * Math.sin(TAU * 11 * t)) * dies(t - 0.08, 3.4, 0.05) * 0.4;
        break;
      }
      case 'sink': {
        // Down the drain: bubbles, each lower and rounder than the last.
        const each = 0.062;
        const [k, since] = [Math.floor(t / each), t % each];
        s = run((620 - 62 * k) * (1 + 6 * since)) * dies(since, 34, 0.004) * 0.6;
        s += run2(210 * 2 ** (-1.8 * u)) * dies(t, 5, 0.03) * 0.35;
        break;
      }
      case 'gush':
        // And up again: plop, and a handful of drops.
        s = run(170 * 2 ** (2.6 * Math.min(1, t / 0.13))) * dies(t, 11) * 0.7;
        s += hush(0.35, 0.06) * dies(t - 0.03, 9, 0.02) * 0.6;
        for (let k = 0; k < 3; k++)
          s += Math.sin(TAU * (1175 + 390 * k + 900 * (t - 0.18)) * t) * dies(t - 0.17 - 0.07 * k, 30) * 0.16;
        break;
      case 'tingle':
        // A glass bell with cold fingers.
        s = Math.sin(TAU * 1568 * t) * 0.4 + Math.sin(TAU * 2349 * t) * 0.3 + Math.sin(TAU * 1661 * t) * 0.2;
        s *= dies(t, 8) * (0.55 + 0.45 * Math.sin(TAU * 34 * t));
        break;
      case 'moonOff':
        // A big stone bowl, struck once.
        s = Math.sin(TAU * 146.8 * t) * dies(t, 3.4) * 0.6 + Math.sin(TAU * 405 * t) * dies(t, 5) * 0.3;
        s += Math.sin(TAU * 792 * t) * dies(t, 8) * 0.18 + hush(0.6, 0.2) * dies(t, 60, 0.001) * 0.6;
        break;
    }
    const end = Math.min(1, (lasts - t) / 0.02);
    out[i] = Math.tanh(s * end * (0.75 + 0.35 * size));
  }
  return out;
}
