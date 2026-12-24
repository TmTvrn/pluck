// Every number that decides how it feels. Units: ground units and seconds.
export const MOVE = {
  /** Running speed, and how fast you get there, turn round, and stop. */
  cruise: 480,
  start: 2200,
  reverse: 3000,
  stop: 1500,
  /** Above cruising speed you steer the momentum instead: radians a second, and how fast the extra bleeds off. */
  turn: 8,
  bleed: 1.1,
  most: 1050,
  dash: 800,
  dashTime: 0.18,
  dashRest: 0.55,
  r: 24,
};
export const GROOVE = {
  /** Speed it works you up to, and how fast. */
  run: 680,
  gain: 520,
  /** How fast it turns you along itself, and the most it may push you toward its middle line. */
  follow: 11,
  centre: 900,
  /** Pushing this squarely across it always lets you out. */
  escape: 0.62,
  /** Extra speed for a dash out of it. */
  sling: 260,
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
  /** What glances off a hit: how many, how far apart, how fast, for how long. */
  chips: 2,
  chipApart: 0.56,
  chipSpeed: 820,
  chipLasts: 0.26,
  /** Half the angle in which bolts find something to hit by themselves. */
  aimHelp: 0.6,
  aimReach: 900,
};
export const BOSS = {
  r: 92,
  wakeWithin: 760,
  /** Its first breath: how long, how far it sucks the colour in from, and how hard it draws you. */
  drinkFor: 1.7,
  drinkFrom: 900,
  drinkPull: 520,
  /** Hits for each of its three wounds. */
  lifePerWound: [22, 36, 50],
  wounds: 3,
  /** It starts bare. This many hits make it grow its first ring; each wound adds another. */
  firstRing: 6,
  ringWarn: 0.85,
  /** From its first wound on, the rings turn the other way this often, after this much warning. */
  turnEvery: 7,
  turnWarn: 0.9,
  ringRadii: [180, 275, 370],
  ringSpeeds: [0.34, -0.26, 0.2],
  arcs: 12,
  arcLife: 2,
  arcHalf: 22,
  /** A burst arc grows back after this long. */
  regrow: 20,
  shotSpeed: 560,
  shotGap: 0.16,
  fanSpeed: 380,
  fanApart: 0.24,
  moteSpeed: 195,
  comet: { life: 6, speed: 340, least: 130, drag: 0.35, turn: 1.9, lasts: 6.5, worth: 4 },
  /** Seconds of going nowhere before it loses patience. */
  boredom: 2.4,
  /** How well it guesses where you will be: 0 not at all, 1 perfectly. */
  lead: 0.85,
  /** Winding up, from the first sign to the act; for the last part of it the aim is locked. */
  warn: { shot: 0.75, fan: 0.9, motes: 0.75, comet: 1, blast: 1.25 },
  locked: { shot: 0.3, fan: 0.38, motes: 0.3, comet: 0.4, blast: 0.5 },
  rest: 1.35,
  /** How long it must see you through its shield before the big one, how wide that is, and how long it lasts. */
  clearFor: 0.45,
  blastHalf: 62,
  blastFor: 0.55,
  /** At least this long between two of them. */
  blastEvery: 5,
  reel: 1.7,
  /** Reeling from a thrown shot that met it while it was winding up. */
  counterReel: 0.9,
};
export const FOES = {
  rivalSees: 400,
  rivalCharge: 620,
  rivalLife: 6,
  podSees: 620,
  podEvery: 2.6,
  podLife: 5,
  /** How far round it a thief sucks the colour up, how fast, and how much bursts back out of it. */
  drinks: 270,
  drinkRate: 0.05,
  release: 400,
};
