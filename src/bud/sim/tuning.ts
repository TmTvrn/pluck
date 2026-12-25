// Every number that decides how the Bud feels. Units: ground units and seconds.
export const BUD = {
  /** Hits on its heart for each of its three wounds. */
  heartLife: [20, 28, 36] as readonly number[],
  /** From the inside out: where the petals are hinged, how far they reach when they lie flat, and how many. */
  layers: [
    { r: 138, long: 120, petals: 5 },
    { r: 226, long: 132, petals: 7 },
    { r: 314, long: 140, petals: 9 },
  ] as readonly { r: number; long: number; petals: number }[],
  /** How fast each layer turns: against its neighbours. */
  turns: [0.26, -0.2, 0.15] as readonly number[],
  /** Half as thick as a shut petal is. */
  half: 24,
  /** The rhythm, for each wound: shut, then swelling as a warning, then open, then trembling before it folds. */
  shut: [2.3, 2, 1.7] as readonly number[],
  swell: 0.95,
  /** For the last part of the swelling it no longer turns: what the ground shows is what will be hit. */
  still: 0.5,
  open: [3.4, 3.5, 3.6] as readonly number[],
  tremble: 0.6,
  /** Between one layer and the next: they open from the outside in and fold from the inside out. */
  apart: 0.24,
  /** The spring in every petal. */
  stiff: 700,
  damp: 26,
  /** A shut petal swallows this many bolts, then throws them back as one. */
  swallows: 3,
  returnSpeed: 340,
  /** Two caught shots thrown back break a shut petal. */
  petalLife: 2,
  regrow: 14,
  /** How it hurries you out from under petals that are folding. */
  shove: 3000,
  /** While it is open: how soon it aims, and how many lanes. */
  aimAfter: 0.55,
  fan: [3, 5, 7] as readonly number[],
  reel: 1.7,
  counterReel: 0.9,
  grow: 0.9,
};
