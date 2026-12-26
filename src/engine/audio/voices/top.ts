// You: what your hands do, and what becomes of you.
import { clamp } from '../../../math/index.ts';
import type { Voice } from './voice.ts';
import { env, hush, row, run, runB, tone } from './voice.ts';

export const TOP = {
  shoot: {
    lasts: 0.06,
    sound: (note) => run(note, 920 * 2 ** (-note.u * 1.15)) * env(note.t, note.lasts, 0.002) * 0.45,
  },
  ricochet: {
    lasts: 0.06,
    sound: (note) => run(note, 1480 * 2 ** (note.u * 0.35)) * env(note.t, note.lasts, 0.001) * 0.38,
  },
  throw: {
    lasts: 0.24,
    sound: (note) =>
      (run(note, 210 * 2 ** (note.u * 1.9)) + 0.35 * Math.sin(note.a * 2)) *
      env(note.t, note.lasts, 0.004) *
      0.6,
  },
  dash: {
    lasts: 0.18,
    sound: (note) => run(note, 160 * 2 ** (note.u * 1.5)) * env(note.t, note.lasts, 0.005) * 0.55,
  },
  slingshot: {
    lasts: 0.34,
    sound: (note) =>
      run(note, 110 * 2 ** (note.u * 2.2)) * env(note.t, note.lasts, 0.005) * 0.55 +
      tone(68, note.t) * env(note.t, 0.16, 0.004) * 0.65,
  },
  ram: {
    lasts: 1,
    // The heaviest hit you can deal: a crack, a kettledrum that falls through the floor, a struck bowl, then shards.
    sound: (note) => {
      const { t, lasts } = note;
      const crack = hush(note, 0.7 * Math.exp(-t * 22) + 0.08) * env(t, 0.16, 0.001) * 0.9;
      const drum = run(note, 44 + 130 * Math.exp(-t * 17)) * env(t, 0.75, 0.002) * 0.95;
      const bowl =
        (tone(233, t) * 0.3 +
          tone(641, t) * 0.2 * Math.exp(-t * 4) +
          tone(1190, t) * 0.12 * Math.exp(-t * 9)) *
        env(t, lasts, 0.003);
      const shards = row(7, t - 0.13, 0.062, (k, late) => {
        const dt = late - 0.011 * ((k * 5) % 3);
        return dt > 0 ? tone(1320 + ((k * 7) % 5) * 330, dt) * env(dt, 0.15, 0.002) * 0.13 : 0;
      });
      return drum + crack + bowl + shards;
    },
  },
  hurt: {
    lasts: 0.42,
    sound: (note) =>
      (run(note, 190 * 2 ** (-note.u * 1.8)) * 0.65 + hush(note, 0.18) * 0.45) *
      env(note.t, note.lasts, 0.004),
  },
  whiff: {
    lasts: 0.24,
    sound: (note) => {
      const pass = Math.sin(Math.PI * note.u) ** 2;
      return hush(note, 0.12 + 0.45 * pass) * pass * 1.1 + run(note, 980 - 420 * note.u) * pass * 0.16;
    },
  },
  grooveIn: {
    lasts: 0.11,
    // A soft click as you sit down in the groove.
    sound: ({ t, lasts, size }) => {
      const f = 520 + 240 * size;
      return (tone(f, t) * 0.6 + tone(f * 2.4, t) * 0.25) * env(t, lasts, 0.002);
    },
  },
  stalk: {
    lasts: 0.34,
    sound: (note) => {
      const { t, lasts, size } = note;
      return (
        run(note, 220 * (1 + 0.65 * tone(7.5, t) * Math.exp(-t * 5))) *
        env(t, lasts, 0.004) *
        (0.5 + 0.4 * size)
      );
    },
  },
  springUp: {
    lasts: 1.7,
    // Boing: a coil let go, wobbling as it dies away, and the wind of the flight over it.
    sound: (note) => {
      const { t, u, lasts } = note;
      const wobble = tone(11 - 4 * u, t) * Math.exp(-t * 3.6);
      const coil =
        (run(note, 118 + 150 * Math.min(1, t * 7) + 96 * wobble) * 0.6 + Math.sin(note.a * 2.01) * 0.22) *
        env(t, 0.95, 0.003);
      const arc = Math.sin(Math.PI * clamp((t - 0.05) / (lasts - 0.05), 0, 1)) ** 0.8;
      return coil + (hush(note, 0.05 + 0.2 * arc) * 0.5 + runB(note, 240 + 260 * arc) * 0.09) * arc;
    },
  },
  launchFlight: {
    lasts: 2.62,
    // The Still grunts in its sleep, flicks its wrist, and the wind of the whole land goes by.
    sound: (note) => {
      const { t, lasts, noise } = note;
      let s = 0;
      if (t < 0.14) {
        const f = 94 - 22 * (t / 0.14);
        s += (tone(f, t) * 0.42 + tone(f * 2.02, t) * 0.18) * Math.sin(Math.PI * clamp(t / 0.12, 0, 1));
      }
      const flick = t - 0.115;
      if (flick >= 0 && flick < 0.14)
        s += (tone(420 + 680 * Math.exp(-flick * 38), flick) * 0.55 + noise * 0.28) * env(flick, 0.11, 0.002);
      const wind = t - 0.16;
      if (wind > 0) {
        const arc = Math.sin(Math.PI * clamp(wind / (lasts - 0.18), 0, 1)) ** 0.72;
        const tail = t > lasts - 0.08 ? Math.max(0, (lasts - t) / 0.08) : 1;
        s +=
          (hush(note, 0.06 + 0.22 * arc) * 0.52 +
            run(note, 210 + 190 * arc) * 0.14 +
            runB(note, 420 + 360 * arc) * 0.06) *
          arc *
          tail;
      }
      return s;
    },
  },
} satisfies Record<string, Voice>;
