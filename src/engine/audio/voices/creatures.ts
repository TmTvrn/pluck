// The great creatures: what they warn with, each attack in its own way, and what comes after the warning.
import type { Voice } from './voice.ts';
import { env, hush, run, runB, runC, tone } from './voice.ts';

export const CREATURES = {
  lock: {
    lasts: 0.09,
    // Short, dry and certain: from here on nothing moves any more.
    sound: (note) => (tone(1320, note.t) * 0.55 + hush(note, 0.6) * 0.45) * env(note.t, note.lasts, 0.001),
  },
  warnShot: {
    lasts: 0.55,
    sound: (note) => run(note, 240 * 2 ** (note.u * 1.3)) * env(note.t, note.lasts, 0.02) * 0.5,
  },
  warnFan: {
    lasts: 0.68,
    sound: (note) => {
      const f = 220 * 2 ** (note.u * 1.1);
      return (run(note, f) + 0.5 * runB(note, f * 1.25)) * env(note.t, note.lasts, 0.02) * 0.42;
    },
  },
  warnMotes: {
    lasts: 0.55,
    sound: (note) => run(note, 520 + 180 * tone(14, note.t)) * env(note.t, note.lasts, 0.015) * 0.45,
  },
  warnComet: {
    lasts: 0.92,
    sound: (note) =>
      (run(note, 92 * 2 ** (note.u * 1.7) + 18 * tone(8, note.t)) + 0.35 * Math.sin(note.a * 1.5)) *
      env(note.t, note.lasts, 0.03) *
      0.55,
  },
  warnBlast: {
    lasts: 1.32,
    // A hum that rises, then a breath of silence right before it comes.
    sound: (note) => {
      if (note.u >= 0.86) return 0;
      const p = note.u / 0.86;
      const f = 68 * 2 ** (p * 2.4);
      const rise = Math.min(1, p * 4) * (0.35 + 0.65 * p * p);
      const fades = p > 0.92 ? Math.max(0, (1 - p) / 0.08) : 1;
      return (run(note, f) * 0.5 + runB(note, f * 1.5) * 0.25 + runC(note, 48) * 0.45) * rise * fades;
    },
  },
  blast: {
    lasts: 0.68,
    sound: (note) => {
      const { t, u, lasts } = note;
      return (hush(note, 0.35 - 0.2 * u) * 0.65 + tone(62 - 22 * u, t) * 0.55) * env(t, lasts, 0.008);
    },
  },
  drink: {
    lasts: 1.65,
    // One great breath that draws everything in, then stillness.
    sound: (note) => {
      const share = Math.min(1, note.u / 0.84);
      const breath = note.u < 0.84 ? Math.sin((note.u / 0.84) * Math.PI) : 0;
      return (run(note, 55 * 2 ** (share * 3.1)) * 0.45 + hush(note, 0.04 + 0.28 * share) * 0.65) * breath;
    },
  },
  gasp: {
    lasts: 0.8,
    // Out of breath: a big soft mouth falls open. Air rushes in, and a rising note asks you in.
    sound: (note) => {
      const { t, u } = note;
      const draw = Math.sin(Math.PI * Math.min(1, u * 1.25)) ** 1.4;
      return (
        hush(note, 0.06 + 0.3 * u) * draw * 0.95 +
        run(note, 150 + 210 * u * u) * draw * 0.4 +
        runB(note, 392 + 392 * Math.min(1, t / 0.12)) * env(t, 0.42, 0.01) * 0.3
      );
    },
  },
} satisfies Record<string, Voice>;
