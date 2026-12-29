// What the ground and its plants sound like: water, flowers, down, silk.
import { TAU, clamp } from '../../../math/index.ts';
import type { Voice } from './voice.ts';
import { env, hush, row, run, runB, tone } from './voice.ts';

/** A thick string, plucked a quarter of the way along: it starts a little sharp, and its high voices die first. */
function pluck({ t, lasts, a }: { t: number; lasts: number; a: number }): number {
  let s = 0;
  for (let k = 1; k <= 8; k++)
    s += (Math.sin(k * 0.8) / k) * Math.sin(a * k) * Math.exp(-t * (2.2 + 1.5 * k));
  return s * 0.95 * Math.min(1, t / 0.002) * Math.min(1, (lasts - t) / 0.05);
}

export const PLACES = {
  brookLoop: {
    lasts: 2,
    // Water over porcelain, with drops in it. Both ends are quiet, so that it can go round and round.
    sound: (note) => {
      const { t, noise, lasts } = note;
      const low = hush(note, 0.12 + 0.06 * tone(1.5, t));
      const babble = 0.55 + 0.25 * tone(2.5, t) + 0.2 * Math.sin(TAU * 4 * t + 1.1);
      const drop = tone(920 + 260 * tone(3, t), t) * Math.max(0, tone(5.5, t)) ** 6 * 0.12;
      const edge = Math.min(1, t / 0.05) * Math.min(1, (lasts - t) / 0.05);
      return (low * 0.42 * babble + (noise - low) * 0.09 + drop) * edge;
    },
  },
  toss: {
    lasts: 0.38,
    // A stem let go: up in a bound, with a wobble, and petals fluttering after it.
    sound: (note) => {
      const { t, lasts, size } = note;
      const bound = 1 - Math.exp(-t * 11);
      const wobble = 1 + 0.07 * tone(13, t) * Math.exp(-t * 5);
      const flutter = (0.5 + 0.5 * tone(27, t)) * Math.exp(-Math.max(0, t - 0.06) * 9);
      return (
        (run(note, (190 + 430 * bound * (0.6 + 0.5 * size)) * wobble) + 0.28 * Math.sin(note.a * 2)) *
          env(t, lasts, 0.004) *
          0.72 +
        hush(note, 0.3) * flutter * 0.34
      );
    },
  },
  plop: {
    lasts: 0.38,
    // Down on something soft: a round low thump and a little glass in it.
    sound: (note) => {
      const { t, lasts, size, hz } = note;
      return (
        run(note, 92 + 150 * Math.exp(-t * 26)) * env(t, lasts, 0.003) * (0.6 + 0.3 * size) +
        hush(note, 0.22) * Math.exp(-t * 20) * 0.5 +
        tone(hz * 2, t) * Math.exp(-t * 13) * 0.16
      );
    },
  },
  puffIn: {
    lasts: 0.85,
    // Ah, ah: two breaths in, the second higher.
    sound: (note) => {
      const { t, lasts } = note;
      const second = t < 0.34 ? 0 : 1;
      const breath = second ? (t - 0.34) / (lasts - 0.34) : t / 0.34;
      const swell = Math.sin(Math.PI * Math.min(1, breath)) ** 0.7;
      return (
        (run(note, 300 + 130 * second + 170 * breath) * 0.34 + hush(note, 0.2 + 0.3 * breath) * 0.52) *
        swell *
        (0.7 + 0.3 * second) *
        clamp((lasts - t) / 0.03, 0, 1)
      );
    },
  },
  sneeze: {
    lasts: 0.5,
    // Tchoo: a sharp breath through the teeth, then a round hoot that falls.
    sound: (note) => {
      const { t, lasts, size } = note;
      const sharp = Math.exp(-t * 24);
      const hoot = t > 0.035 ? env(t - 0.035, lasts - 0.035, 0.012) : 0;
      return (
        (hush(note, 0.75 * sharp + 0.12) * (0.75 * sharp + 0.5 * Math.exp(-t * 6)) +
          (run(note, 240 + 420 * Math.exp(-t * 9)) + 0.3 * Math.sin(2 * note.a)) * hoot * 0.55) *
        clamp((lasts - t) / 0.03, 0, 1) *
        (0.7 + 0.25 * size)
      );
    },
  },
  silk: {
    lasts: 0.95,
    isTuned: true,
    sound: (note) => {
      run(note, note.hz * 0.5 * (1 + 0.03 * Math.exp(-note.t * 22)));
      return pluck(note);
    },
  },
  silkSnap: {
    lasts: 0.6,
    isTuned: true,
    // The crack of a whip, and both ends flying home.
    sound: (note) => {
      const { t, hz } = note;
      run(note, hz * 0.36 * (1 + 0.03 * Math.exp(-t * 22)));
      return (
        pluck(note) * 0.55 +
        hush(note, 0.6) * 0.8 * env(t, 0.09, 0.001) +
        0.3 * runB(note, 420 + 1500 * Math.exp(-t * 16)) * env(t, 0.24, 0.002)
      );
    },
  },
  unpick: {
    lasts: 0.2,
    isTuned: true,
    // A few stitches slipping off, one after the other.
    sound: (note) =>
      row(4, note.t, 0.034, (k, dt) => tone(note.hz * (1 + 0.06 * k), dt) * env(dt, 0.07, 0.002) * 0.4) +
      hush(note, 0.2) * 0.35 * env(note.t, note.lasts, 0.01),
  },
} satisfies Record<string, Voice>;
