// Every number that decides how the Moon Pool feels. Units: ground units, seconds, radians.

/** A whirlpool. Its eye is a way down, and the eye it belongs to is the way up again. */
export const WELL = {
  reach: 235,
  eye: 40,
  /** How it draws you in and takes you round: gentle at the edge. Pushing away always wins. */
  pull: 620,
  swirl: 760,
  /** Thieves who have lost their footing go down like corks. */
  thiefPull: 2300,
  thiefSwirl: 900,
  /** Seconds under water, then this fast out of the other one, for this long, and this high. */
  under: 0.32,
  out: 780,
  hop: 0.36,
  high: 85,
  /** Before the same eye takes you again. */
  rest: 0.55,
  shotRest: 0.35,
  sinks: 40,
};

/** Shut it is a stone on ice: nothing gets in, but it slides beautifully. Open, there is a pearl in it. */
export const CLAM = {
  r: 32,
  life: 15,
  sees: 640,
  every: 2.5,
  warn: 0.75,
  open: 1.25,
  pearl: 265,
  shut: 0.25,
  slide: 0.75,
  dizzy: 1.7,
};

/** Drifts round the eye it lives over, and now and then everything near it tingles. */
export const JELLY = {
  r: 26,
  life: 9,
  drift: 0.62,
  sees: 330,
  every: 2.1,
  warn: 0.85,
  shock: 128,
  lasts: 0.22,
  dizzy: 1.6,
};

export const MOON = {
  r: 35,
  radii: [235, 325, 415],
  speeds: [0.62, -0.46, 0.34],
  /** How many on each round, by wounds. */
  counts: [[4], [3, 5], [3, 4, 6]] as readonly (readonly number[])[],
  /** Knocks before it leaves its round, and what each thing is worth. */
  holds: 3,
  bolt: 1,
  thrown: 3,
  /** How fast it goes then. */
  byBolt: 500,
  byThrown: 760,
  byDash: 720,
  byRam: 980,
  /** Aimed roughly at the heart it goes to the heart. */
  helps: 0.55,
  /** It falls round Gulp like a moon does, and slowly loses its swing: in the end each one comes down on it. */
  gravity: 2.6e7,
  drag: 0.28,
  /** The bank they bounce off, also where a way leads out. */
  bowl: 870,
  /** What it does to come down on Gulp. */
  hits: 8,
  grows: 0.9,
  /** One that Gulp has thrown is hot for so long. */
  hot: 1.3,
};

export const GULP = {
  r: 96,
  wakeWithin: 740,
  life: [80, 136, 190],
  rest: [1.1, 0.8, 0.6],
  acts: [
    [['fan'], ['swallow'], ['fan', 'fan'], ['swallow']],
    [['tide'], ['swallow'], ['moonfall', 'fan'], ['tide', 'swallow']],
    [
      ['moonfall', 'tide'],
      ['fan', 'swallow'],
      ['tide', 'tide'],
      ['moonfall', 'moonfall', 'swallow'],
    ],
  ] as readonly (readonly (readonly Act[])[])[],
  warn: { fan: 0.95, swallow: 0.95, tide: 1.05, moonfall: 1 } as Record<Act, number>,
  locked: 0.42,
  fan: [3, 5, 7],
  fanSpeed: 370,
  /** It breathes in: how long, how hard it draws you, and from how far. Running away always works. */
  inhale: 2.1,
  draws: 250,
  from: 860,
  /** What it cannot keep down comes out all round. */
  burp: [8, 11, 14],
  burpSpeed: 250,
  /** A ring of water with two ways through. */
  tideSpeed: 430,
  tideFrom: 130,
  tideTo: 830,
  tideHalf: 20,
  gap: 0.42,
  thrown: 640,
  open: 1.6,
  /** Without a moon left it does not know what to do. */
  bare: 3.6,
  choke: 2.2,
};
export type Act = 'fan' | 'swallow' | 'tide' | 'moonfall';
