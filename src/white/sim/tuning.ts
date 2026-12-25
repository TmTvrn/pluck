// Every number that decides how it feels. Units: ground units and seconds.
import type { BossAct } from '../model/index.ts';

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
  lifePerWound: [72, 78, 92],
  wounds: 3,
  /** It starts bare. This many hits make it grow its first ring; each wound adds another. */
  firstRing: 30,
  /** What each thing you hit it with is worth while its mouth is shut, and while it is open or you meet it winding up. */
  shut: { bolt: 0.5, thrown: 1, ram: 0.25 },
  soft: { bolt: 1.5, thrown: 2, ram: 1.5 },
  /** Seconds nothing can touch you after ramming it shut. Open, it is what every ram gives. */
  shutSafe: 0.3,
  /** What is left of a bolt that has flown further than this. */
  boltReach: 440,
  tired: 0.4,
  /** A ram down its throat makes it swallow: its mouth stays open no longer than this. */
  afterRam: 0.4,
  /**
   * Its attacks in each phase: one or two acts, then a breath with its mouth open. The first `lessons` come in this order,
   * the rest by chance, never the same twice running. The big one is in none of them: it comes when you open a way out.
   */
  attacks: [
    [['shot', 'shot'], ['shot', 'shot'], ['fan'], ['shot', 'fan']],
    [['fan', 'shot'], ['motes'], ['comet'], ['shot', 'fan'], ['motes', 'shot']],
    [
      ['fan', 'fan'],
      ['comet', 'fan'],
      ['motes', 'shot', 'shot'],
      ['shot', 'fan', 'shot'],
      ['comet', 'shot'],
    ],
  ] as readonly (readonly (readonly BossAct[])[])[],
  lessons: [3, 3, 2],
  /** Seconds between two acts of one attack, by phase. */
  beat: [0.45, 0.3, 0.12],
  /** The longest it waits for what it threw to reach you. */
  landing: 1.5,
  /** How long it stands open: you got out of the way, or you caught some of it. If it hit you it only smirks this long. */
  openMissed: 1.2,
  openCaught: 2.1,
  smirk: 0.7,
  /** Its shield turns this much slower meanwhile, so that a gap stays a gap. */
  openTurn: 0.25,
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
  /** How its shots quicken, phase by phase. */
  shotPace: [0.8, 1, 1.1],
  shotGap: 0.16,
  fanSpeed: 380,
  fanApart: 0.24,
  moteSpeed: 195,
  comet: { life: 6, speed: 340, least: 130, drag: 0.35, turn: 1.9, lasts: 6.5, worth: 4 },
  /** Seconds of going nowhere before it loses patience. */
  boredom: 2.4,
  /** How well it guesses where you will be: 0 not at all, 1 perfectly. Going round and round for ever must not save you. */
  lead: 1,
  blastLead: 0.9,
  /** Seconds it takes to notice that you go another way. */
  notices: 0.25,
  /** Winding up, from the first sign to the act; for the last part of it the aim is locked. */
  warn: { shot: 0.78, fan: 0.92, motes: 0.78, comet: 1.05, blast: 1.35 },
  locked: { shot: 0.34, fan: 0.42, motes: 0.32, comet: 0.44, blast: 0.58 },
  /** Rest between attacks for each of the three characters: drowsy, curious, frightened. */
  restByWound: [0.7, 0.5, 0.3] as readonly number[],
  /** How long it must see you through its shield before the big one, how wide that is, and how long it lasts. */
  clearFor: 0.25,
  blastHalf: 62,
  blastFor: 0.55,
  /** At least this long between two of them. */
  blastEvery: 5,
  reel: 1.7,
  /** Reeling, mouth open, from a thrown shot or a ram that met it while it was winding up. */
  counterReel: 1.5,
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

/** A hollow whose thieves are all gone. */
export const HOLLOW = {
  r: 800,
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
