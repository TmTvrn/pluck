// Cut stone and glass: struck, brushed, filling and falling to pieces.
import { TAU } from '../../../math/index.ts';
import { rubber, stone } from './materials.ts';
import { recipe } from './recipe.ts';
import type { Tape } from './tape.ts';

export const CRYSTAL_RECIPES = {
  /** A chip of glass. */
  glass: recipe(0.4, (tape) =>
    tape.ring(0, 1, stone(1560, 0.42), 0.0012, 0.04).touch(0, 0.12, { milliseconds: 3, hz: 2400 }),
  ),

  /** A whole cut stone knocked by another. */
  gem: recipe(0.6, (tape) =>
    tape
      .ring(0, 1, stone(820, 0.44), 0.0012)
      .ring(0.018 + tape.random() * 0.012, 0.35, stone(1130, 0.24), 0.0012)
      .touch(0, 0.2, { milliseconds: 5, hz: 1500 }),
  ),

  /** One stone hanging in air, brushed. */
  chime: recipe(2.4, (tape) =>
    tape
      .ring(0, 1, stone(760, 2.1), 0.007, 0.03)
      .ring(0.03 + tape.random() * 0.1, 0.35, stone(1010 + tape.random() * 260, 1.4), 0.008),
  ),

  /** A wet finger round a rim. */
  rim: recipe(1.8, (tape) => {
    singRim(tape, 540);
    tape.gurgle(
      0,
      1.6,
      0.16,
      () => 1300,
      4,
      (t) => (1 - t) * Math.min(1, t * 5),
    );
  }),

  /** A crystal bursting: one crack, then its pieces finding the floor. */
  smash: recipe(0.95, (tape) => {
    const { random } = tape;
    tape
      .ring(0, 1, stone(690, 0.2), 0.001)
      .touch(0, 0.9, { milliseconds: 16, hz: 2300 })
      .ring(0, 0.7, rubber(140, 0.09));
    for (let i = 0; i < 15; i++)
      tape.ring(
        0.012 + random() ** 1.9 * 0.62,
        0.42 * (1 - i / 20) * random(),
        stone(1100 + random() * 2300, 0.09 + random() * 0.16),
        0.001,
        0.05,
      );
  }),

  /** Only the pieces. */
  spill: recipe(1.1, (tape) => {
    const { random } = tape;
    for (let i = 0; i < 17; i++)
      tape.ring(
        random() ** 1.5 * 0.75,
        0.25 + 0.6 * random() * (1 - i / 22),
        stone(1000 + random() * 2100, 0.1 + random() * 0.22),
        0.0016,
        0.05,
      );
  }),

  /** Black glass let go: dry, short, close. */
  crack: recipe(0.5, (tape) =>
    tape
      .touch(0, 1.3, { milliseconds: 13, hz: 3000 })
      .ring(
        0,
        0.8,
        [
          [205, 1, 0.22, 1.4],
          [388, 0.6, 0.08, 0.8],
        ],
        0.0008,
      )
      .ring(0.006, 0.3, stone(930, 0.16), 0.001)
      .touch(0.045, 0.3, { milliseconds: 90, hz: 700 }),
  ),

  /** A cell filling. */
  swell: recipe(0.6, (tape) => {
    const { random } = tape;
    tape.gurgle(
      0,
      0.52,
      0.4,
      (t) => 260 + 620 * t * t,
      6,
      (t) => t ** 1.4 * (1 - t ** 12),
    );
    for (let i = 0; i < 5; i++)
      tape.ring(0.12 + i * 0.09 + random() * 0.03, 0.06 + 0.03 * i, stone(900 + random() * 700, 0.08), 0.004);
  }),
};

/** Two pure tones that swell and fade, wavering slightly. */
function singRim(tape: Tape, hz: number): void {
  const { samples, sampleRate, random } = tape;
  let lowPhase = 0;
  let highPhase = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / samples.length;
    const loudness = Math.min(1, t * 5) ** 2 * (1 - t) ** 1.6;
    const waver = 1 + 0.0025 * Math.sin(t * 38 + random() * 0.02);
    lowPhase += (TAU * hz * waver) / sampleRate;
    highPhase += (TAU * hz * 2.314 * waver) / sampleRate;
    samples[i] =
      loudness * (Math.sin(lowPhase) * (0.8 + 0.2 * Math.sin(t * 31)) + 0.07 * Math.sin(highPhase));
  }
}
