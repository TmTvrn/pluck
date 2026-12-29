// Turns a voice into samples: the same ones every time, never above full scale, and testable in Node.
import { clamp, seededRandom } from '../../../math/index.ts';
import type { Making } from '../bakery.ts';
import { SLICE, finish } from '../bakery.ts';
import { CREATURES } from './creatures.ts';
import { GLASS } from './glass.ts';
import { LANDS } from './lands.ts';
import { PLACES } from './places.ts';
import { THIEVES } from './thieves.ts';
import { TOP } from './top.ts';
import type { Note, Voice } from './voice.ts';

const FAMILIES = { ...GLASS, ...TOP, ...CREATURES, ...THIEVES, ...PLACES, ...LANDS };
export type VoiceKind = keyof typeof FAMILIES;
const VOICES: Record<VoiceKind, Voice> = FAMILIES;
export const ALL_VOICES = Object.keys(VOICES) as VoiceKind[];

/** Five notes to the octave, 12 steps: a run of hits climbs in tune toward a jackpot. */
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28] as const;

export const STEPS = LADDER.length;

/** Whether it goes up the ladder. */
export const isTuned = (kind: VoiceKind): boolean => !!VOICES[kind].isTuned;

export interface VoiceOptions {
  chain?: number;
  size?: number | undefined;
  seed?: number;
}

export const renderVoice = (
  kind: VoiceKind,
  rate = 22050,
  options?: VoiceOptions,
): Float32Array<ArrayBuffer> => finish(makeVoice(kind, rate, options));

export function* makeVoice(
  kind: VoiceKind,
  rate: number,
  { chain = 1, size = 0.6, seed = 7 }: VoiceOptions = {},
): Making {
  const { lasts, loud = 0.95, sound } = VOICES[kind];
  const random = seededRandom(seed);
  const step = LADDER[clamp(chain - 1, 0, LADDER.length - 1)]!;
  const note: Note = {
    t: 0,
    u: 0,
    lasts,
    rate,
    noise: 0,
    hz: 392 * 2 ** (step / 12),
    size: clamp(size, 0.15, 1),
    chain,
    a: 0,
    b: 0,
    c: 0,
    low: 0,
    lower: 0,
  };
  const out = new Float32Array(Math.max(16, Math.ceil(rate * lasts)));
  for (let i = 0; i < out.length; i++) {
    note.t = i / rate;
    note.u = note.t / lasts;
    note.noise = random() * 2 - 1;
    out[i] = Math.tanh(sound(note) * loud);
    if (i % SLICE === SLICE - 1) yield;
  }
  return out;
}
