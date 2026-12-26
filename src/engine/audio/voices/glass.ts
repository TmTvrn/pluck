// Porcelain and glass: bells, taps, cracks, and the coins.
import type { Voice } from './voice.ts';
import { env, hush, row, run, runB, runC, tone } from './voice.ts';

const bell = (f: number, t: number): number =>
  tone(f, t) + 0.35 * tone(f * 2.76, t) * Math.exp(-t * 8) + 0.14 * tone(f * 5.4, t) * Math.exp(-t * 14);

const chord = (lasts: number, root: number): Voice => ({
  lasts,
  sound: (note) =>
    (run(note, root) + 0.6 * runB(note, root * 1.5) + 0.45 * runC(note, root * 2)) *
    0.38 *
    env(note.t, lasts, 0.01),
});

export const GLASS = {
  ding: {
    lasts: 0.34,
    isTuned: true,
    // The top of a run adds a warm octave.
    sound: ({ t, lasts, hz, chain }) =>
      bell(hz, t) * env(t, lasts, 0.004) + (chain >= 8 ? 0.35 * tone(hz * 2, t) * env(t, lasts, 0.015) : 0),
  },
  catch: {
    lasts: 0.34,
    isTuned: true,
    // So does a brave late catch.
    sound: ({ t, lasts, hz, chain, size }) =>
      bell(hz * 1.25, t) * env(t, lasts, 0.004) +
      (chain >= 8 || size >= 0.95 ? 0.35 * tone(hz * 1.25 * 2, t) * env(t, lasts, 0.015) : 0),
  },
  glazeTap: {
    lasts: 0.18,
    isTuned: true,
    sound: ({ t, lasts, hz }) =>
      (tone(hz * 1.15, t) + 0.45 * tone(hz * 1.15 * 3.12, t)) * env(t, lasts, 0.002),
  },
  glazeCrack: {
    lasts: 0.24,
    isTuned: true,
    sound: (note) => {
      const { t, lasts, hz } = note;
      const tap = (tone(hz * 0.92, t) + 0.45 * tone(hz * 0.92 * 3.12, t)) * env(t, lasts, 0.002);
      return tap + hush(note, 0.35) * 0.45 * env(Math.max(0, t - 0.02), lasts * 0.6, 0.002);
    },
  },
  glazeBurst: {
    lasts: 0.42,
    isTuned: true,
    sound: (note) => {
      const { t, lasts, hz } = note;
      const burst =
        tone(hz, t) * env(t, lasts * 0.65, 0.003) * 0.55 +
        hush(note, 0.45) * env(t, lasts * 0.45, 0.002) * 0.6;
      // Shards land after it.
      return (
        burst + row(3, t - 0.06, 0.055, (k, dt) => tone(1500 + k * 420, dt) * env(dt, 0.14, 0.002) * 0.22)
      );
    },
  },
  shedCollapse: {
    lasts: 0.68,
    isTuned: true,
    // One great fall of tiles, higher for each ring of the three.
    sound: (note) => {
      const { t, lasts, chain } = note;
      const lift = 1 + (Math.min(3, Math.max(1, chain)) - 1) * 0.22;
      return (
        hush(note, 0.3) * env(t, lasts * 0.8, 0.01) * 0.45 +
        row(6, t, 0.075, (k, dt) => tone((780 + k * 190) * lift, dt) * env(dt, 0.22, 0.003) * 0.22)
      );
    },
  },
  block: {
    lasts: 0.14,
    // A dull, thick plate: no ring to it, so that you hear it did nothing.
    sound: ({ t, noise }) =>
      (tone(311, t) * 0.6 + tone(503, t) * 0.35) * env(t, 0.11, 0.001) + noise * env(t, 0.012, 0.0005) * 0.5,
  },
  cupLand: {
    lasts: 0.62,
    // A cup set down on a table: a wooden thump, a ring, and it settles.
    sound: ({ t, lasts }) => {
      const thump = tone(138 - 58 * Math.min(1, t * 14), t) * env(t, 0.11, 0.002) * 0.52;
      const ring =
        (tone(1180, t) * 0.36 +
          tone(2460, t) * 0.22 * Math.exp(-t * 9) +
          tone(3890, t) * 0.1 * Math.exp(-t * 16)) *
        env(t, lasts, 0.002);
      const dt = t - 0.072;
      const settles = dt > 0 ? (tone(1340, dt) * 0.22 + tone(2690, dt) * 0.1) * env(dt, 0.22, 0.002) : 0;
      return thump + ring + settles;
    },
  },
  charged: {
    lasts: 0.45,
    // Wound up: a quick climb into one clear, ready note.
    sound: (note) => {
      const { t, lasts } = note;
      const dt = Math.max(0, t - 0.08);
      const ready =
        dt > 0 ? (tone(1046.5, dt) * 0.5 + tone(1568, dt) * 0.25) * env(dt, lasts - 0.08, 0.004) : 0;
      return run(note, 520 + 527 * Math.min(1, t / 0.09)) * env(t, 0.2, 0.006) * 0.4 + ready;
    },
  },
  payout: {
    lasts: 0.46,
    // Coins on glass.
    sound: ({ t }) =>
      row(3, t, 0.07, (k, dt) => {
        const f = [1174.66, 1568, 1975.5][k]!;
        return (tone(f, dt) + 0.4 * tone(f * 2.71, dt)) * env(dt, 0.3, 0.002) * 0.36;
      }),
  },
  jackpot: {
    lasts: 1.25,
    // A whole bell struck fast, over a rising run.
    sound: ({ t }) => {
      const strikes = row(13, t, 0.066, (k, dt) => {
        const f = k % 2 ? 1568 : 1174.66;
        return (tone(f, dt) + 0.4 * tone(f * 2.71, dt)) * env(dt, 0.24, 0.002) * 0.24;
      });
      const step = Math.min(9, Math.floor(t / 0.09));
      const dt = t - step * 0.09;
      const f = 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 24][step]! / 12);
      return strikes + tone(f, dt) * env(dt, 0.34, 0.004) * 0.34;
    },
  },
  spill: {
    lasts: 0.62,
    // The pot tips over: coins tumble down and away.
    sound: ({ t }) =>
      row(8, t, 0.055, (k, late) => {
        const dt = late - 0.012 * ((k * 3) % 4);
        if (dt < 0) return 0;
        const f = 1175 * 2 ** (-[0, 3, 5, 8, 10, 12, 15, 17][k]! / 12);
        return (tone(f, dt) + 0.3 * tone(f * 2.4, dt)) * env(dt, 0.13, 0.002) * 0.4;
      }),
  },
  hollowWon: {
    lasts: 1.6,
    // A little fanfare: three steps up, the top note struck twice, and the chord left ringing.
    sound: ({ t, lasts }) => {
      let tune = 0;
      for (const [f, at] of FANFARE) {
        const dt = t - at;
        if (dt < 0) continue;
        const ring = env(dt, at < 0.5 ? 0.42 : lasts - at, 0.004);
        tune += (tone(f, dt) + 0.3 * tone(f * 2.76, dt) * Math.exp(-dt * 9)) * ring * 0.27;
      }
      return tune;
    },
  },
  counter: chord(0.68, 523.25),
  wound: chord(0.92, 293.66),
  freed: {
    lasts: 2.6,
    // The chord of the whole land opens up, warm and a little out of tune with itself.
    sound: ({ t, lasts }) => {
      const tail = t > lasts - 0.12 ? Math.max(0, (lasts - t) / 0.12) : 1;
      return (
        tail *
        row(CHORD.length, t, 0.14, (k, dt) => {
          const f = CHORD[k]!;
          const bloom = Math.min(1, dt / 0.18) * Math.exp(-dt * (0.85 + k * 0.15));
          return (tone(f, dt) + 0.5 * tone(f * 1.004, dt)) * (k < 2 ? 0.32 : k < 5 ? 0.22 : 0.12) * bloom;
        })
      );
    },
  },
} satisfies Record<string, Voice>;

/** Hertz, and when. */
const FANFARE = [
  [392, 0],
  [493.88, 0.1],
  [587.33, 0.2],
  [783.99, 0.32],
  [783.99, 0.46],
  [987.77, 0.6],
  [1174.66, 0.6],
  [392, 0.6],
] as const;
/** G major with a ninth on top. */
const CHORD = [196, 293.66, 392, 493.88, 587.33, 880, 1568] as const;
