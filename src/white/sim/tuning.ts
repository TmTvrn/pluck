// Every number that decides how it feels. Units: ground units and seconds.
import type { EventType } from '../model/index.ts';

export const MOVE = {
  /** Running speed, and how fast you get there, turn round, and stop. */
  cruise: 510,
  start: 2350,
  reverse: 3400,
  stop: 1700,
  /** Above cruising speed you steer the momentum instead: radians a second, and how fast the extra bleeds off. */
  turn: 8,
  bleed: 1.05,
  most: 1200,
  dash: 860,
  dashTime: 0.16,
  dashRest: 0.52,
  /** Small backward nudge on each bolt fired (agreed with P2). */
  shootRecoil: 18,
  r: 24,
};
export const GROOVE = {
  /** Hands-off orbit speed, and top speed when you lean forward along the curve. */
  cruise: 640,
  run: 800,
  gain: 380,
  /** Extra acceleration when you actively lean forward along the curve. */
  leanGain: 280,
  /** Crisp braking along the curve when you push back to whip-reverse out of a locked lane. */
  whipBrake: 3900,
  /** How fast it turns you along itself, and the most it may push you toward its middle line. */
  follow: 12,
  centre: 950,
  /** Pushing this squarely across it always lets you out. */
  escape: 0.55,
  /** Extra speed for a dash out of it, at full whirl. */
  sling: 340,
};
/** The loaded slingshot: whirl until you glow, then dash. The more shield it has to break, the less is left for the heart. */
export const RAM = {
  /** Seconds of whirling to load it, and how long it stays loaded once you leave the groove. */
  wind: 1.15,
  keep: 0.5,
  speed: 1200,
  lasts: 0.52,
  /** Speed lost with every piece of shield. Below `through` it bounces off. */
  perArc: 110,
  through: 910,
  /** What the heart and the thieves feel at full speed. */
  hit: 12,
  foeHit: 6,
  /** It finds the heart by itself when you push within this angle of it. */
  help: 0.65,
  /** How it throws you back out. */
  rebound: 1000,
};
/** After a fall: seconds until you are up, how far from the Still at least, and how far off thieves are swept aside. */
export const RISE = { after: 1.2, clear: 620, sweeps: 420 };
export const STALK = {
  r: 20,
  /** Spring stiffness and damping for the stem's bend and after-wobble. */
  stiff: 240,
  damp: 4.2,
  /** Deepest bend before progressive stiffening holds the stem firm. */
  maxBend: 88,
  /** Minimum bend needed to trigger a tension-loaded fling on release. */
  minFling: 22,
  /** How much livelier a stem is once its ground has colour. */
  colourKick: 0.45,
};
export const FIGHT = {
  boltEvery: 0.14,
  boltSpeed: 1150,
  boltHit: 1,
  thrownHit: 3,
  thrownSpeed: 1250,
  /** Distance at which opening your catch field curves shots in, and where they snap into orbit. */
  catchPull: 225,
  catchReach: 135,
  /** Catching a shot within this distance of your body counts as a brave late catch. */
  lateCatch: 72,
  mostHeld: 8,
  safeAfterHurt: 1.6,
  safeAfterRise: 2,
  bladeLasts: 10,
  chainLasts: 2.8,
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
  firstSpeed: 350,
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
  warn: { shot: 0.78, fan: 0.92, motes: 0.78, comet: 1.05, blast: 1.35 },
  locked: { shot: 0.34, fan: 0.42, motes: 0.32, comet: 0.44, blast: 0.58 },
  /** Rest between acts for each of the three characters: drowsy, curious, frightened. */
  restByWound: [1.55, 1.2, 0.95] as readonly number[],
  rest: 1.35,
  /** How long it must see you through its shield before the big one, how wide that is, and how long it lasts. */
  clearFor: 0.25,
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
  bearerLife: 8,
  runnerLife: 8,
  /** Thieves of a hollow take this much more, so that its own trick beats plain shooting. */
  hollowLife: 6,
  /** Pods most of all: they are there to be fed. */
  hollowPod: 16,
  /** What is left of a throw turns to the next thief this near. */
  passOn: 720,
  /** A dash into one; and how hard one lands on another: at least this much, one more for each step of speed. */
  dashHit: 4,
  bowlHit: 2,
  bowlStep: 90,
  /** Winding up a charge, and the last part of it in which the aim no longer moves. */
  warn: 0.55,
  locked: 0.17,
  charge: 0.9,
  /** Reeling from a blow, when bolts count double; and for how long after a charge that met nothing. */
  dizzy: 1.4,
  spent: 0.85,
  dizzyHit: 2,
  /** Nobody attacks you while you are still on the shore. */
  shore: 8330,
  /** One bursts: those this near get a fright, for so long, and lose their turn. */
  frightNear: 430,
  fright: 0.8,
  /** A pod that has swallowed a thrown shot swells for so long, then flings this many seeds at the others. */
  stuffed: 0.42,
  seeds: 8,
  /** Popping up out of the ground. */
  rise: 0.7,
  /** One knocked away by a dash flies at another that is roughly on its way: how far off, and how wide an angle. */
  bowlReach: 560,
  bowlHelp: 0.7,
  /** A bearer: how far round its shield reaches, how fast it turns, walks, and shoves. */
  shieldHalf: 1.15,
  shieldTurn: 1.5,
  bearerWalk: 130,
  bearerSees: 330,
  bearerWarn: 0.7,
  bearerShove: 640,
  bearerRest: 1.6,
  /** Round Fern Lake: how wide, and how fast before and after they have seen you. */
  skateR: 405,
  skate: 260,
  skateFast: 430,
  /** A runner bolts when you are this near, a little slower than you, and waits when you fall this far behind. */
  runnerSees: 430,
  runner: 465,
  runnerWaits: 640,
  /** How far round it a thief sucks the colour up, how fast, and how much bursts back out of it. */
  drinks: 270,
  drinkRate: 0.05,
  release: 400,
};

/** A hollow whose thieves are all gone. */
export const HOLLOW = {
  r: 800,
  /** Its thieves see you all at once this near its middle, and lose interest this far off. */
  sees: 690,
  forgets: 1050,
  /** From seeing you to the first attack, and between the first of each of them. */
  first: 0.7,
  /** With this many left standing, the second wave pops up. */
  nearly: 1,
  /** For each hollow: seconds between two attacks, how many may be at it at once, and how fast they charge. */
  gap: [1.1, 1.05, 0.85],
  atOnce: [1, 1, 2],
  charge: [560, 620, 690],
  /** Drops in its lap of honour. */
  lap: 14,
  /** Seconds before its spring can be used, how near you must come, and how long the flight takes. */
  rises: 1.2,
  pad: 50,
  flight: 1.7,
};

/** Trails of spilled colour between the hollows. */
export const DROPS = {
  apart: 105,
  /** Round the first groove. */
  ring: 12,
  pulls: 150,
  pullSpeed: 330,
  reach: MOVE.r + 26,
  /** How far each one spreads its colour, and the last of a trail. */
  spill: 105,
  last: 340,
  spin: 0.035,
  push: 26,
};

/** What good play pays. Points go into a pot, and the combo multiplies it: a blow spills the pot, a pause pays it out. */
export const SCORE = {
  /** Points in the pot, and how far each good thing drives the combo. Bolts drive it little, daring a lot. */
  worth: {
    'foe-hit': [10, 0.25],
    'foe-burst': [150, 2],
    'arc-hit': [10, 0.1],
    'arc-crack': [10, 0.1],
    'arc-burst': [30, 0.4],
    'ring-gone': [300, 3],
    'comet-hit': [10, 0.2],
    'comet-burst': [200, 3],
    'mote-burst': [40, 0.7],
    'boss-hit': [10, 0.12],
    'boss-counter': [300, 5],
    ram: [400, 6],
    drop: [10, 0.4],
    'drops-all': [200, 3],
    near: [50, 3],
    catch: [30, 1],
  } as Partial<Record<EventType, readonly [number, number]>>,
  /** A catch at the last moment. */
  brave: [100, 3],
  /** Paid at once, times the combo, with everything in the pot. Wounds one, two, three. */
  hollow: 3000,
  wounds: [1500, 2000, 3000],
  /** How far it must be driven for twice, three times and so on. */
  steps: [4, 10, 20, 34, 52, 76, 110],
  /** How close a shot or a charging thief must pass to count as a near miss, edge to edge. */
  near: 34,
  /** Share of the points a fall costs. */
  fall: 0.1,
  /** Counting a payout in: how many coins at most, and seconds between two. */
  coins: 16,
  coinEvery: 0.055,
  /** At the end: a point rate for every second under `par`, and for each blade, trail and hollow. */
  par: 240,
  second: 25,
  blade: 400,
  trail: 250,
  allHollows: 5000,
  /** What the medals ask for. */
  ranks: [
    ['Bud', 0],
    ['Bloom', 40000],
    ['Garland', 80000],
    ['Rainbow', 150000],
  ] as readonly (readonly [string, number])[],
};
