// The table and the top: rubber, springs and steel.
import { plate, rubber } from './materials.ts';
import { recipe } from './recipe.ts';

export const MACHINE_RECIPES = {
  /** Rubber on rubber. */
  thunk: recipe(0.38, (tape) =>
    tape.ring(0, 1, rubber(88, 0.2), 0.0015).touch(0, 0.8, { milliseconds: 26, hz: 620 }),
  ),

  /** A bumper: solenoid, skirt, ring, all at once. */
  pop: recipe(0.26, (tape) =>
    tape
      .touch(0, 0.5, { milliseconds: 5, hz: 2600 })
      .ring(0, 0.3, [
        [318, 1, 0.07],
        [521, 0.8, 0.055],
        [1240, 0.35, 0.03],
      ])
      .ring(0.004, 1, rubber(104, 0.16), 0.0015)
      .ring(0.03, 0.16, [
        [410, 1, 0.05],
        [905, 0.5, 0.03],
      ]),
  ),

  /** A flipper thrown to its stop, and the wobble of its return. */
  clack: recipe(0.34, (tape) =>
    tape
      .touch(0, 0.45, { milliseconds: 6, hz: 1900 })
      .ring(0, 0.8, rubber(132, 0.12), 0.001)
      .ring(0.012, 0.6, [
        [430, 1, 0.055],
        [985, 0.6, 0.04],
        [1710, 0.3, 0.025],
      ])
      .ring(0.13 + tape.random() * 0.03, 0.2, [
        [360, 1, 0.05],
        [820, 0.5, 0.03],
      ])
      .touch(0.13, 0.12, { milliseconds: 8, hz: 1200 }),
  ),

  /** A target going down into its slot. */
  clunk: recipe(0.34, (tape) =>
    tape
      .ring(0, 0.8, [
        [212, 1, 0.15, 0.2],
        [540, 0.6, 0.09],
        [1130, 0.25, 0.035],
      ])
      .touch(0, 0.4, { milliseconds: 9, hz: 1500 })
      .ring(0.055 + tape.random() * 0.02, 0.7, [
        [146, 1, 0.2, 0.2],
        [392, 0.45, 0.1],
        [760, 0.2, 0.04],
      ])
      .touch(0.06, 0.3, { milliseconds: 12, hz: 900 }),
  ),

  /** A stretched band let go against rubber. */
  snap: recipe(0.3, (tape) =>
    tape.touch(0, 0.6, { milliseconds: 8, hz: 1700 }).ring(
      0,
      1,
      [
        [150, 1, 0.26, 1.5],
        [226, 0.6, 0.16, 1.2],
        [470, 0.35, 0.06, 0.8],
      ],
      0.001,
    ),
  ),

  /** A spinner running down: flicks that come slower and slower. */
  whirr: recipe(1.15, (tape) => {
    let at = 0;
    let gap = 0.024;
    let gain = 1;
    while (at < 1) {
      tape
        .ring(
          at,
          gain * tape.vary(0.7, 0.3),
          [
            [1180, 1, 0.022],
            [2050, 0.4, 0.014],
            [610, 0.7, 0.03],
          ],
          0.0009,
          0.05,
        )
        .touch(at, gain * 0.25, { milliseconds: 4, hz: 1700 });
      at += tape.vary(gap, 0.08);
      gap *= 1.09;
      gain *= 0.945;
    }
  }),

  /** Steel touched by steel. */
  steel: recipe(0.45, (tape) =>
    tape.ring(0, 1, plate(1180, 0.34), 0.0014).touch(0, 0.2, { milliseconds: 4, hz: 1500 }),
  ),

  /** A heavy wheel dropping onto a rail. */
  clank: recipe(0.55, (tape) =>
    tape
      .ring(0, 0.8, plate(430, 0.42), 0.0012)
      .ring(0, 1, [[118, 1, 0.22, 0.4]], 0.0015)
      .touch(0, 0.4, { milliseconds: 10, hz: 1300 })
      .ring(0.04 + tape.random() * 0.02, 0.25, plate(610, 0.2), 0.0012),
  ),

  /** A top running down on a table: round and round, lower, faster, still. */
  settle: recipe(1.7, (tape) => {
    let at = 0;
    let gap = 0.15;
    let gain = 1;
    while (at < 1.55 && gap > 0.012) {
      tape
        .ring(
          at,
          gain * tape.vary(0.8, 0.25),
          [
            [690, 1, 0.05],
            [1210, 0.5, 0.035],
            [260, 0.8, 0.06],
          ],
          0.0014,
          0.03,
        )
        .touch(at, gain * 0.2, { milliseconds: 5, hz: 1200 });
      at += gap;
      gap *= 0.925;
      gain *= 0.955;
    }
  }),
};
