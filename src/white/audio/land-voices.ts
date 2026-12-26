// What only one land sounds like: flowers that throw you, wheels that let go, clay under your blades, silk that hums.
import { TAU, clamp } from '../../math/index.ts';
import type { EventType } from '../model/index.ts';

export type LandVoice =
  | 'cupGive'
  | 'toss'
  | 'petalLand'
  | 'sneeze'
  | 'puff'
  | 'whirl'
  | 'carve'
  | 'slam'
  | 'silkHum'
  | 'silkSnap'
  | 'unravel';

export const LAND_VOICES: readonly LandVoice[] = [
  'cupGive',
  'toss',
  'petalLand',
  'sneeze',
  'puff',
  'whirl',
  'carve',
  'slam',
  'silkHum',
  'silkSnap',
  'unravel',
];

/** The voice of an event of one of the lands, and how loud. */
export const LAND_EVENTS: Partial<Record<EventType, readonly [voice: LandVoice, level: number]>> = {
  cup: ['cupGive', 0.4],
  toss: ['toss', 0.66],
  land: ['petalLand', 0.5],
  sneeze: ['sneeze', 0.9],
  puff: ['puff', 0.42],
  whirl: ['whirl', 0.95],
  carve: ['carve', 0.34],
  slam: ['slam', 1],
  'thread-hum': ['silkHum', 0.46],
  'thread-snap': ['silkSnap', 0.8],
  unravel: ['unravel', 0.55],
};

/** Seconds. */
export const LAND_LASTS: Record<LandVoice, number> = {
  cupGive: 0.2,
  toss: 0.52,
  petalLand: 0.3,
  sneeze: 0.72,
  puff: 0.6,
  whirl: 1.15,
  carve: 0.13,
  slam: 0.85,
  silkHum: 0.95,
  silkSnap: 0.6,
  unravel: 0.34,
};

/** Voices with a note of their own, 1 to 12. */
export const isLandPitched = (kind: string): boolean => kind === 'silkHum' || kind === 'toss';

const FIVE = [0, 2, 4, 7, 9];
const noteOf = (n: number): number => {
  const at = clamp(Math.round(n), 1, 12) - 1;
  return 2 ** ((FIVE[at % 5]! + 12 * Math.floor(at / 5)) / 12);
};
const dies = (t: number, speed: number, attack = 0.004): number =>
  t < 0 ? 0 : Math.min(1, t / attack) * Math.exp(-speed * t);

/** One voice, sample by sample. */
export function landSound(
  kind: LandVoice,
  rate: number,
  random: () => number,
  size: number,
  note: number,
): Float32Array {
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
      case 'cupGive':
        // A cushion that gives: a soft purr going down.
        s = run(190 - 70 * u + 24 * Math.sin(TAU * 26 * t)) * dies(t, 15, 0.02) * 0.6;
        s += hush(0.12) * dies(t, 18, 0.01) * 0.4;
        break;
      case 'toss': {
        // A rubber boing, and the petals flutter after you.
        const hz = 150 * noteOf(note) ** 0.6 * 2 ** (1.7 * Math.min(1, t / 0.2));
        s = (run(hz * (1 + 0.13 * Math.sin(TAU * 15 * t) * Math.exp(-6 * t))) + 0.3 * run2(hz * 2.01)) * 0.55;
        s *= dies(t, 7.5);
        s += hush(0.5, 0.2) * (0.5 + 0.5 * Math.sin(TAU * 31 * t)) * dies(t - 0.06, 9, 0.05) * 0.5;
        break;
      }
      case 'petalLand':
        s = run(150 * 2 ** (-2.2 * u)) * dies(t, 13) * 0.65 + hush(0.3, 0.05) * dies(t, 17, 0.012) * 0.7;
        s += Math.sin(TAU * 880 * t) * dies(t - 0.05, 24) * 0.12;
        break;
      case 'sneeze': {
        // Ah... choo.
        const at = t - 0.24;
        if (at < 0) s = run(330 + 420 * (t / 0.24)) * Math.sin((Math.PI * t) / 0.24) * 0.3;
        else {
          s = hush(0.75 - 0.5 * Math.min(1, at / 0.4), 0.04) * dies(at, 6.5, 0.003) * 1.1;
          s += run(620 * 2 ** (-at * 5)) * dies(at, 8, 0.003) * 0.4;
        }
        break;
      }
      case 'puff':
        s = hush(0.08 + 0.3 * u, 0.02) * Math.sin(Math.PI * u) ** 1.4 * 0.9;
        s += run(200 * 2 ** (u * 1.4)) * Math.sin(Math.PI * u) ** 2 * 0.22;
        break;
      case 'whirl': {
        // It sings, lets go, and everything that was on it goes past your ears.
        const after = t - 0.07;
        s = run(240 * 2 ** (1.6 * Math.min(1, t / 0.09) - 2.4 * Math.max(0, after))) * dies(t, 3.6) * 0.45;
        s += Math.sin(TAU * (88 - 34 * Math.min(1, t / 0.3)) * t) * dies(after, 6) * 0.75;
        const past = 0.5 + 0.5 * Math.cos(TAU * (7.5 * t - 4 * t * t));
        s += hush(0.24, 0.03) * past * dies(after, 3.4, 0.05) * 1.1;
        for (let k = 0; k < 4; k++)
          s += Math.sin(TAU * (784 * noteOf(1 + k)) * t) * dies(t - 0.1 - 0.07 * k, 9) * 0.11;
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
      case 'silkHum': {
        // A long string, plucked softly: every overtone dies a little sooner than the one below.
        const hz = 196 * noteOf(note);
        const pull = 1 + 0.012 * Math.exp(-24 * t);
        for (let k = 1; k <= 5; k++)
          s += (Math.sin(TAU * hz * k * pull * t + k) * dies(t, 3.2 + 2.1 * k, 0.003)) / k ** 1.15;
        s *= 0.5;
        break;
      }
      case 'silkSnap': {
        const hz = 392 * 2 ** (1.1 * Math.exp(-13 * t));
        s = (run(hz) + 0.4 * run2(hz * 2.98)) * dies(t, 7, 0.001) * (0.75 + 0.25 * Math.sin(TAU * 38 * t));
        s = s * 0.55 + hush(0.85, 0.3) * dies(t, 48, 0.001) * 0.9;
        break;
      }
      case 'unravel': {
        // Stitch after stitch after stitch.
        const each = 0.034;
        const [k, since] = [Math.floor(t / each), t % each];
        s = run(1250 - 70 * k) * dies(since, 95, 0.001) * (1 - 0.6 * u) * 0.6;
        s += hush(0.7, 0.3) * dies(since, 130, 0.001) * 0.5;
        break;
      }
    }
    const end = Math.min(1, (lasts - t) / 0.02);
    out[i] = Math.tanh(s * end * (0.75 + 0.35 * size));
  }
  return out;
}
