// The Holds and their lands: skin, foam, bone and wet things.
import { TAU } from '../../../math/index.ts';
import { rubber } from './materials.ts';
import { recipe } from './recipe.ts';
import type { Tape } from './tape.ts';

export const FLESH_RECIPES = {
  /** Rubber crumbs. */
  crumble: recipe(0.6, (tape) => {
    const { random } = tape;
    tape.touch(0, 0.5, { milliseconds: 34, hz: 760 });
    for (let i = 0; i < 11; i++)
      tape.ring(
        random() ** 1.6 * 0.42,
        0.25 + 0.5 * random(),
        rubber(150 + random() * 210, 0.05 + random() * 0.04),
        0.0014,
        0.05,
      );
  }),

  /** A cork, a lip, a socket giving something up. */
  cork: recipe(0.18, (tape) =>
    tape.bubble(0, 210, 0.075, 1, 2.1).touch(0, 0.35, { milliseconds: 7, hz: 1200 }),
  ),

  /** Caught in soft hands. */
  cup: recipe(0.24, (tape) =>
    tape
      .ring(
        0,
        1,
        [
          [172, 1, 0.19, -0.25],
          [262, 0.35, 0.12, -0.2],
        ],
        0.004,
      )
      .touch(0, 0.5, { milliseconds: 30, hz: 520 }),
  ),

  /** A blow into jelly: it gives, then wobbles. */
  jelly: recipe(0.6, (tape) => {
    tape.touch(0, 0.7, { milliseconds: 30, hz: 900 }).ring(0, 1, rubber(76, 0.34), 0.002);
    wobble(tape, tape.vary(96, 0.08));
    tape.gurgle(
      0.02,
      0.2,
      0.22,
      (t) => 380 + 900 * Math.sin(t * Math.PI),
      5,
      (t) => (1 - t) ** 1.5,
    );
  }),

  /** A lid coming unstuck, a swallow. */
  wet: recipe(0.34, (tape) => {
    const { random } = tape;
    tape.gurgle(
      0,
      0.16,
      0.6,
      (t) => 320 + 950 * t ** 1.6,
      7,
      (t) => Math.sin(t * Math.PI) ** 0.7,
    );
    for (let i = 0; i < 4; i++)
      tape.bubble(
        0.02 + random() * 0.16,
        260 + random() * 420,
        0.03 + random() * 0.04,
        0.35 + 0.4 * random(),
        1.6 + random(),
      );
  }),

  drip: recipe(0.4, (tape) =>
    tape
      .bubble(0, 520 + tape.random() * 160, 0.05, 0.8, 1.9)
      .bubble(0.07 + tape.random() * 0.05, 820 + tape.random() * 200, 0.06, 0.4, 1.5),
  ),

  /** Foam giving back a breath. */
  puff: recipe(0.6, (tape) =>
    tape.gurgle(
      0,
      0.55,
      0.5,
      (t) => 620 - 330 * t,
      1.4,
      (t) => Math.sin((Math.min(1, t * 3) * Math.PI) / 2) * (1 - t) ** 1.6,
    ),
  ),

  /** Bone, hollow. */
  tock: recipe(0.24, (tape) =>
    tape
      .ring(
        0,
        1,
        [
          [345, 1, 0.14],
          [812, 0.45, 0.08],
          [1390, 0.2, 0.03],
        ],
        0.0016,
      )
      .ring(
        0.09 + tape.random() * 0.03,
        0.3,
        [
          [372, 1, 0.07],
          [860, 0.4, 0.04],
        ],
        0.0016,
      ),
  ),

  creak: recipe(1, (tape) =>
    tape.creak(0, 0.8, 0.4, (t) => 34 + 46 * Math.sin(t * 2.4), [
      [236, 1, 0.045],
      [508, 0.6, 0.03],
      [905, 0.25, 0.02],
    ]),
  ),

  /** Something big and rubber pulled tight. */
  stretch: recipe(0.85, (tape) =>
    tape
      .creak(0, 0.66, 0.4, (t) => 46 + 90 * t * t, [
        [158, 1, 0.06],
        [340, 0.5, 0.04],
        [610, 0.2, 0.025],
      ])
      .gurgle(
        0,
        0.7,
        0.12,
        (t) => 240 + 420 * t,
        5,
        (t) => Math.sin(t * Math.PI),
      ),
  ),

  /** Two soft blows from inside. */
  heart: recipe(0.62, (tape) =>
    tape
      .ring(
        0,
        1,
        [
          [50, 1, 0.42, 0.35],
          [83, 0.35, 0.24, 0.3],
        ],
        0.012,
      )
      .ring(
        0.235,
        0.62,
        [
          [60, 1, 0.34, 0.3],
          [97, 0.3, 0.2, 0.2],
        ],
        0.01,
      ),
  ),
};

/** A low tone that shakes as it dies. */
function wobble({ samples, sampleRate }: Tape, hz: number): void {
  let phase = 0;
  for (let i = 0; i < samples.length; i++) {
    const seconds = i / sampleRate;
    phase += (TAU * hz * (1 + 0.28 * Math.sin(TAU * 11 * seconds) * Math.exp(-seconds * 5))) / sampleRate;
    samples[i] = samples[i]! + 0.55 * Math.sin(phase) * Math.exp(-seconds * 9) * Math.min(1, seconds * 90);
  }
}
