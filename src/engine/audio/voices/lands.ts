// What only one land sounds like: wheels that let go, clay under your blades, water that swallows you, moons that leave
// their round, the comb of the Music Box, and the knocks of dolls and duels.
import { TAU } from '../../../math/index.ts';
import type { Note, Voice } from './voice.ts';
import { run, runB, tone } from './voice.ts';

const dies = (t: number, speed: number, attack = 0.004): number =>
  t < 0 ? 0 : Math.min(1, t / attack) * Math.exp(-speed * t);
/** Hertz of the five notes, from the G below middle C. */
const pitch = (step: number): number => 196 * 2 ** ([0, 2, 4, 7, 9][step % 5]! / 12 + Math.floor(step / 5));

/** Noise with its top cut off, and then its bottom. Once a moment. */
function hush(note: Note, top: number, bottom = 0): number {
  note.low += (note.noise - note.low) * top;
  note.lower += (note.low - note.lower) * bottom;
  return note.low - note.lower;
}

/** They all end softly, and a greater one is louder. */
const land = (lasts: number, sound: Voice['sound'], isTuned = false): Voice => ({
  lasts,
  isTuned,
  loud: 1,
  sound: (note) => sound(note) * Math.min(1, (lasts - note.t) / 0.02) * (0.75 + 0.35 * note.size),
});

export const LANDS = {
  // It sings, lets go, and everything that was on it goes past your ears.
  whirl: land(1.15, (note) => {
    const { t } = note;
    const after = t - 0.07;
    const past = 0.5 + 0.5 * Math.cos(TAU * (7.5 * t - 4 * t * t));
    let s =
      run(note, 240 * 2 ** (1.6 * Math.min(1, t / 0.09) - 2.4 * Math.max(0, after))) * dies(t, 3.6) * 0.45;
    s += tone(88 - 34 * Math.min(1, t / 0.3), t) * dies(after, 6) * 0.75;
    s += hush(note, 0.24, 0.03) * past * dies(after, 3.4, 0.05) * 1.1;
    for (let k = 0; k < 4; k++) s += tone([784, 880, 988, 1175][k]!, t) * dies(t - 0.1 - 0.07 * k, 9) * 0.11;
    return s;
  }),
  // A spring lets go, and wobbles.
  boing: land(
    0.42,
    (note) =>
      run(note, 170 + 330 * note.u + 38 * tone(19, note.t) * (1 - note.u)) * dies(note.t, 7, 0.006) * 0.6 +
      runB(note, 340 + 660 * note.u) * dies(note.t, 13, 0.006) * 0.16,
  ),
  // Hollow wood on the floor.
  knock: land(
    0.36,
    (note) =>
      run(note, 128 - 40 * Math.min(1, note.t * 9)) * dies(note.t, 13, 0.002) * 0.85 +
      runB(note, 392) * dies(note.t, 34, 0.001) * 0.4 +
      hush(note, 0.5, 0.1) * dies(note.t, 60, 0.001) * 0.7,
  ),
  // Crack, and pop: the next one is out.
  split: land(0.75, (note) => {
    const { t } = note;
    let s = hush(note, 0.6, 0.12) * (dies(t, 38, 0.001) + 0.7 * dies(t - 0.045, 42, 0.001)) * 1.1;
    s +=
      run(note, 210 * 2 ** (2.2 * Math.min(1, Math.max(0, t - 0.06) / 0.11))) *
      dies(t - 0.06, 9, 0.006) *
      0.5;
    for (let k = 0; k < 3; k++) s += tone([784, 988, 1175][k]!, t) * dies(t - 0.16 - 0.06 * k, 10) * 0.13;
    return s;
  }),
  // Up a straw: a wet flutter that climbs.
  slurp: land(
    0.8,
    (note) =>
      hush(note, 0.5, 0.08) * (0.5 + 0.5 * tone(17 + 22 * note.u, note.t)) * dies(note.t, 3.6, 0.05) * 0.8 +
      run(note, 150 * 2 ** (1.5 * note.u)) * (0.6 + 0.4 * tone(19, note.t)) * dies(note.t, 4, 0.04) * 0.5,
  ),
  // Down it goes, and a small sigh of content after it.
  swallow: land(
    0.6,
    (note) =>
      run(note, 320 * 2 ** (-2.4 * Math.min(1, note.t / 0.16))) * dies(note.t, 11, 0.004) * 0.9 +
      runB(note, 132 * 2 ** (0.35 * Math.sin(Math.PI * note.u))) * dies(note.t - 0.2, 7, 0.05) * 0.42,
  ),
  // A wire through wet clay.
  carve: land(
    0.13,
    (note) =>
      hush(note, 0.42, 0.14) * dies(note.t, 20, 0.008) * 1.2 +
      run(note, 300 + 260 * note.u) * dies(note.t, 26, 0.006) * 0.28,
  ),
  // Wet: the slap comes with it, and then the ground rolls away.
  slam: land(
    0.85,
    (note) =>
      tone(92 - 52 * Math.min(1, note.t * 5), note.t) * dies(note.t, 6, 0.003) * 0.95 +
      hush(note, 0.5, 0.06) * dies(note.t, 26, 0.002) * 0.9 +
      run(note, 46 + 8 * tone(11, note.t)) * dies(note.t - 0.08, 3.4, 0.05) * 0.4,
  ),
  // Down the drain: bubbles, each lower and rounder than the last.
  sink: land(0.5, (note) => {
    const { t, u } = note;
    const each = 0.062;
    const [k, since] = [Math.floor(t / each), t % each];
    return (
      run(note, (620 - 62 * k) * (1 + 6 * since)) * dies(since, 34, 0.004) * 0.6 +
      runB(note, 210 * 2 ** (-1.8 * u)) * dies(t, 5, 0.03) * 0.35
    );
  }),
  // And up again: plop, and a handful of drops.
  gush: land(0.5, (note) => {
    const { t } = note;
    let s = run(note, 170 * 2 ** (2.6 * Math.min(1, t / 0.13))) * dies(t, 11) * 0.7;
    s += hush(note, 0.35, 0.06) * dies(t - 0.03, 9, 0.02) * 0.6;
    for (let k = 0; k < 3; k++)
      s += tone(1175 + 390 * k + 900 * (t - 0.18), t) * dies(t - 0.17 - 0.07 * k, 30) * 0.16;
    return s;
  }),
  // A glass bell with cold fingers.
  tingle: land(
    0.4,
    ({ t }) =>
      (tone(1568, t) * 0.4 + tone(2349, t) * 0.3 + tone(1661, t) * 0.2) *
      (dies(t, 8) * (0.55 + 0.45 * tone(34, t))),
  ),
  // A big stone bowl, struck once.
  moonOff: land(
    0.9,
    (note) =>
      tone(146.8, note.t) * dies(note.t, 3.4) * 0.6 +
      tone(405, note.t) * dies(note.t, 5) * 0.3 +
      (tone(792, note.t) * dies(note.t, 8) * 0.18 + hush(note, 0.6, 0.2) * dies(note.t, 60, 0.001) * 0.6),
  ),
  // A steel tooth of the comb, plucked by a pin.
  tine: land(
    0.85,
    (note) => {
      const { t, chain } = note;
      const f = pitch(chain + 6);
      return (
        tone(f, t) * dies(t, 4.5, 0.002) * 0.6 +
        tone(f * 6.27, t) * dies(t, 22, 0.001) * 0.16 +
        (Math.sin(TAU * f * 2 * t + 0.4) * dies(t, 9, 0.002) * 0.14 +
          hush(note, 0.6, 0.3) * dies(t, 190, 0.001) * 0.4)
      );
    },
    true,
  ),
  // All of them, one after the other so quickly that they are one.
  chord: land(1.5, (note) => {
    const { t } = note;
    let s = 0;
    for (let k = 0; k < 6; k++) {
      const f = pitch([5, 7, 9, 10, 12, 15][k]!);
      const since = t - k * 0.026;
      s += tone(f, since) * dies(since, 2.8, 0.003) * 0.24;
      s += tone(f * 6.27, since) * dies(since, 16, 0.001) * 0.05;
    }
    return s + (tone(98, t) * dies(t, 5, 0.01) * 0.4 + hush(note, 0.5, 0.2) * dies(t, 7, 0.06) * 0.22);
  }),
  // Tin, not skin.
  drum: land(
    0.3,
    (note) =>
      run(note, 190 - 60 * Math.min(1, note.t * 14)) * dies(note.t, 19, 0.002) * 0.7 +
      (tone(1130, note.t) + tone(1710, note.t)) * dies(note.t, 40, 0.001) * 0.13 +
      hush(note, 0.7, 0.2) * dies(note.t, 34, 0.001) * 0.5,
  ),
  noteDown: land(
    0.7,
    ({ t, u }) =>
      tone(293.7, t) * dies(t, 6, 0.002) * 0.5 +
      tone(1840, t) * dies(t, 24, 0.001) * 0.12 +
      tone(120 - 40 * u, t) * dies(t, 14, 0.003) * 0.6,
  ),
  // The hum goes out of it, slower and lower, and it comes to lie on its side.
  humFalls: land(2.2, (note) => {
    const { t, u } = note;
    const f = 220 * 2 ** (-2.2 * u);
    const beats = 0.6 + 0.4 * Math.sin(TAU * (9 * t - 1.7 * t * t));
    return (
      (run(note, f) + 0.5 * runB(note, f * 1.5)) * beats * dies(t, 1.1, 0.02) * 0.5 +
      (tone(74, t - 1.5) * dies(t - 1.5, 9) * 0.8 + hush(note, 0.4, 0.1) * dies(t - 1.5, 26) * 0.5)
    );
  }),
  // And comes back, a step higher every time.
  humTurns: land(
    1.1,
    (note) => {
      const { t, u, chain } = note;
      const f = pitch(chain + 1);
      const swell = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7;
      const hum = (run(note, f) * 0.42 + runB(note, f * 1.5) * 0.22 + tone(f * 2, t) * 0.14) * swell;
      return hum * (0.8 + 0.2 * tone(6 + chain, t)) + tone(f * 4, t) * dies(t, 7) * 0.16;
    },
    true,
  ),
} satisfies Record<string, Voice>;
