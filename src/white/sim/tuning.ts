// Every number that decides how it feels. Units: ground units and seconds.
export const MOVE = {
  /** Running speed, and how fast you get there, turn round, and stop. */
  cruise: 510,
  start: 2350,
  reverse: 3400,
  stop: 1700,
  /** Above cruising speed you steer the momentum instead: radians a second, and how fast the extra bleeds off. */
  turn: 7.4,
  bleed: 0.95,
  most: 1200,
  dash: 860,
  dashTime: 0.16,
  dashRest: 0.52,
  r: 24,
};
export const GROOVE = {
  /** Speed it works you up to, and how fast. */
  run: 760,
  gain: 420,
  /** Extra build-up when you actively lean forward along the curve. */
  leanGain: 140,
  /** How fast it turns you along itself, and the most it may push you toward its middle line. */
  follow: 12,
  centre: 950,
  /** Pushing this squarely across it always lets you out. */
  escape: 0.55,
  /** Extra speed for a dash out of it, at full whirl. */
  sling: 340,
};
export const STALK = {
  r: 20,
  /** Spring stiffness and damping for the stem's bend and after-wobble. */
  stiff: 240,
  damp: 4.2,
  /** Deepest bend before progressive stiffening holds the stem firm. */
  maxBend: 88,
  /** Minimum bend needed to trigger a tension-loaded fling on release. */
  minFling: 16,
  /** How much livelier a stem is once its ground has colour. */
  colourKick: 0.45,
};
export const FIGHT = {
  boltEvery: 0.13,
  boltSpeed: 1150,
  boltHit: 1,
  thrownHit: 3,
  thrownSpeed: 1250,
  catchReach: 135,
  mostHeld: 8,
  safeAfterHurt: 1.6,
  safeAfterRise: 2,
  bladeLasts: 10,
  chainLasts: 2.2,
  /** Half the angle in which bolts find something to hit by themselves. */
  aimHelp: 0.6,
  aimReach: 900,
};
export const BOSS = {
  r: 92,
  wakeWithin: 760,
  /** Hits for each of its three wounds. */
  lifePerWound: 26,
  wounds: 3,
  ringRadii: [180, 275, 370],
  ringSpeeds: [0.34, -0.26, 0.2],
  arcs: 12,
  arcLife: 2,
  arcHalf: 22,
  /** A burst arc grows back after this long. */
  regrow: 20,
  fanSpeed: 300,
  /** How well it guesses where you will be: 0 not at all, 1 perfectly. */
  lead: 0.85,
  warn: { motes: 0.7, fan: 0.75, blast: 1.05 },
  rest: 1.5,
  /** How long it must see you through its shield before the big one, how wide that is, and how long it lasts. */
  clearFor: 0.45,
  blastHalf: 62,
  blastFor: 0.55,
  reel: 1.7,
};
export const FOES = {
  rivalSees: 400,
  rivalCharge: 620,
  rivalLife: 6,
  podSees: 620,
  podEvery: 2.6,
  podLife: 5,
};
