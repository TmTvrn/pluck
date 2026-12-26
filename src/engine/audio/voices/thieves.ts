// The thieves: how they notice you, and what some of them say.
import { TAU } from '../../../math/index.ts';
import type { Voice } from './voice.ts';
import { env, hush, row, run, runB, tone } from './voice.ts';

const TRILL = [659.25, 783.99, 987.77, 1174.66] as const;
const CHIME = [392, 493.88, 587.33, 739.99, 880, 1174.66] as const;

export const THIEVES = {
  notice: {
    lasts: 0.34,
    // Several small voices, one after another: oh! oh!
    sound: ({ t }) =>
      row(3, t, 0.075, (k, dt) => {
        const f = [587, 494, 740][k]!;
        const bend = TAU * (f * dt + f * 1.4 * dt * dt);
        return (Math.sin(bend) + 0.35 * Math.sin(bend * 2)) * env(dt, 0.15, 0.012) * 0.42;
      }),
  },
  popUp: {
    lasts: 0.2,
    sound: (note) =>
      run(note, 170 + 620 * Math.min(1, note.t / 0.07)) * env(note.t, 0.17, 0.004) * 0.85 +
      hush(note, 0.3) * env(note.t, 0.05, 0.001) * 0.7,
  },
  gulp: {
    lasts: 0.62,
    // Down it goes, and then the belly strains.
    sound: (note) => {
      const { t, lasts } = note;
      const swallowed = Math.min(1, t / 0.13);
      const strains = t > 0.16 ? 0.5 + 0.5 * tone(21, t) : 1;
      return (
        run(note, 420 - 290 * swallowed + 260 * Math.max(0, t - 0.16)) *
        strains *
        (t < 0.16 ? 1 : 0.6) *
        env(t, lasts, 0.006) *
        0.95
      );
    },
  },
  courierFlee: {
    lasts: 0.38,
    // A trill of little bells as it bolts.
    sound: (note) =>
      hush(note, 0.25) * env(note.t, note.lasts * 0.55, 0.008) * 0.14 +
      row(TRILL.length, note.t, 0.068, (k, dt) => {
        const f = TRILL[k]!;
        return (tone(f, dt) + 0.28 * tone(f * 2.5, dt)) * env(dt, 0.13, 0.003) * 0.34;
      }),
  },
  courierBurst: {
    lasts: 0.82,
    // All the colour it carried.
    sound: ({ t }) =>
      row(CHIME.length, t, 0.055, (k, dt) => {
        const f = CHIME[k]!;
        return (tone(f, dt) + 0.35 * tone(f * 1.005, dt)) * env(dt, 0.45, 0.005) * 0.24;
      }),
  },
  poppyPull: {
    lasts: 0.52,
    // A vase that breathes in.
    sound: (note) => {
      const { u } = note;
      const f = 310 + 250 * u * u;
      const shape = Math.sin(Math.PI * u) ** 0.7;
      return (run(note, f) * 0.4 + runB(note, f * 1.5) * 0.18 + hush(note, 0.08 + 0.18 * u) * 0.32) * shape;
    },
  },
  honeyGuard: {
    lasts: 0.44,
    // A heavy clank with a golden bell in it.
    sound: (note) => {
      const { t, lasts } = note;
      const clank = tone(262, t) * 0.42 + tone(524, t) * 0.3 + tone(786, t) * 0.2 * Math.exp(-t * 8);
      return clank * env(t, lasts, 0.003) + hush(note, 0.4) * env(t, 0.06, 0.001) * 0.26;
    },
  },
  fernCall: {
    lasts: 0.4,
    // Two reeds: one calls, the other answers.
    sound: ({ t }) => {
      const dt = t - 0.14;
      return (
        tone(740, t) * env(t, 0.19, 0.006) * 0.42 +
        (dt > 0 ? tone(987.77, dt) * env(dt, 0.24, 0.006) * 0.42 : 0)
      );
    },
  },
} satisfies Record<string, Voice>;
