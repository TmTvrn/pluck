// The score: what each movement's castle looks like and sings.
export const TAU = Math.PI * 2;

/** Voices, outermost wall to innermost, plus the keep's own heartbeat. */
export type Voice = 0 | 1 | 2 | 3;
export const LOW = 0, MID = 1, HIGH = 2, HEART = 3;

export interface Movement {
  numeral: string; name: string; line: string;
  /** Windows per wall, which is also steps per turn of the hand. */
  steps: number;
  /** Seconds per step. */
  beat: number;
  /** Steps between wall turns, and how many windows each wall turns by. */
  every: number; turns: [number, number, number];
  /** Lantern hands: starting window and direction. */
  hands: { from: number; dir: 1 | -1 }[];
  /** Lit windows per wall. */
  lit: [number, number, number];
  /** Notes to return in the coda before the eye closes. */
  heart: number;
  root: number; scale: number[];
  /** A bat comes hunting. */
  bat?: boolean;
  /** Walls change direction after this many turns of theirs. */
  reverse?: number;
  seed: number;
}

export const MOVEMENTS: Movement[] = [
  { numeral: 'I', name: 'Andante', line: 'The castle was told to keep watch until someone answered. No one ever has.', steps: 16, beat: 0.30, every: 4, turns: [0, 0, 0], hands: [{ from: 0, dir: 1 }], lit: [3, 4, 5], heart: 1, root: 50, scale: [0, 2, 4, 7, 9], seed: 11 },
  { numeral: 'II', name: 'Con moto', line: 'It walks its walls to stay awake.', steps: 16, beat: 0.285, every: 4, turns: [1, -1, 1], hands: [{ from: 0, dir: 1 }], lit: [3, 4, 6], heart: 2, root: 47, scale: [0, 3, 5, 7, 10], seed: 23 },
  { numeral: 'III', name: 'Duetto', line: 'It has lit a second lantern, for company.', steps: 16, beat: 0.29, every: 4, turns: [0, 1, -1], hands: [{ from: 0, dir: 1 }, { from: 8, dir: 1 }], lit: [3, 4, 5], heart: 2, root: 52, scale: [0, 2, 3, 7, 9], seed: 37 },
  { numeral: 'IV', name: 'Valse', line: 'It is dancing with itself now. And something in the dark has heard you.', steps: 12, beat: 0.26, every: 3, turns: [1, 0, -1], hands: [{ from: 0, dir: 1 }, { from: 6, dir: -1 }], lit: [3, 4, 5], heart: 2, root: 53, scale: [0, 2, 4, 6, 9], bat: true, seed: 41 },
  { numeral: 'V', name: 'Presto', line: 'Nearly morning. It is trying so hard.', steps: 16, beat: 0.215, every: 4, turns: [1, -1, 1], hands: [{ from: 0, dir: 1 }, { from: 8, dir: -1 }], lit: [4, 4, 6], heart: 3, root: 50, scale: [0, 2, 3, 7, 10], bat: true, reverse: 8, seed: 59 },
];

export function rng(seed: number): () => number {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Euclidean rhythm: k onsets spread as evenly as possible over n steps. */
export function euclid(k: number, n: number, shift: number): boolean[] {
  return Array.from({ length: n }, (_, i) => (((i + shift) % n) * k) % n < k);
}

const OCTAVE = [-12, 12, 24, 0];

/** One wall's phrase: a MIDI pitch per lit window, -1 for a dark one. */
export function phrase(m: Movement, voice: Voice, random: () => number): number[] {
  const lit = euclid(m.lit[voice as 0 | 1 | 2], m.steps, Math.floor(random() * m.steps));
  const n = m.scale.length;
  let degree = voice === LOW ? 0 : Math.floor(random() * n);
  return lit.map((on) => {
    if (!on) return -1;
    const octave = Math.floor(degree / n);
    const pitch = m.root + OCTAVE[voice]! + octave * 12 + m.scale[((degree % n) + n) % n]!;
    // Small steps with the odd leap, folded back into a one-and-a-half octave range.
    degree += [-2, -1, 1, 1, 2, 3][Math.floor(random() * 6)]!;
    const top = voice === LOW ? 4 : 7;
    if (degree > top) degree -= 5;
    if (degree < 0) degree += 3;
    return pitch;
  });
}

/** After the finale: endless castles assembled from the same parts. */
export function encore(index: number): Movement {
  const r = rng(1980 + index * 977);
  const steps = r() < 0.3 ? 12 : 16;
  const three = steps === 12;
  const turn = (): number => Math.floor(r() * 3) - 1;
  const counter = r() < 0.5;
  return {
    numeral: `+${index + 1}`, name: 'Encore', line: 'Another castle, over the hill.', steps, bat: r() < 0.6, ...(r() < 0.5 ? { reverse: 8 } : {}),
    beat: Math.max(0.17, 0.225 - index * 0.006), every: three ? 3 : 4,
    turns: [turn(), turn() || 1, turn()],
    hands: [{ from: 0, dir: 1 }, { from: steps / 2, dir: counter ? -1 : 1 }],
    lit: three ? [3, 3, 4] : [4, 5, 6], heart: 3,
    root: 46 + Math.floor(r() * 8),
    scale: [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 3, 7, 10], [0, 2, 4, 6, 9]][Math.floor(r() * 4)]!,
    seed: Math.floor(r() * 1e6),
  };
}
