// Which voice speaks for which event, and how loudly. Whatever is not here makes no sound.
import type { BossAct, EventType, GameEvent } from '../model/index.ts';
import type { VoiceKind } from './voices/render.ts';

export interface Cue {
  voice: VoiceKind;
  level: number;
}

/** What most things are worth. What comes seven times a second is far softer, what counts most is louder. */
const PLAIN = 0.52;

const CUES: Partial<Record<EventType, VoiceKind | readonly [VoiceKind, number]>> = {
  // You
  shoot: ['shoot', 0.16],
  ricochet: ['ricochet', 0.22],
  throw: ['throw', 0.68],
  dash: 'dash',
  slingshot: ['slingshot', 0.68],
  charged: ['charged', 0.4],
  'groove-in': ['grooveIn', 0.34],
  stalk: ['stalk', 0.68],
  spring: ['springUp', 0.88],
  near: 'whiff',
  cup: 'whiff',
  hurt: ['hurt', 0.88],
  topple: 'hurt',
  'blade-gone': 'glazeCrack',
  'blade-back': 'ding',
  // The boss and its shield
  'arc-hit': ['glazeTap', 0.46],
  'arc-crack': ['glazeCrack', 0.46],
  'arc-burst': ['glazeBurst', 0.68],
  'arc-shed': ['shedCollapse', 0.88],
  'comet-hit': ['glazeTap', 0.46],
  'comet-burst': ['glazeBurst', 0.68],
  'comet-through': 'ding',
  'ring-gone': 'wound',
  'ring-warn': 'throw',
  'ring-grow': 'throw',
  'rings-warn': 'ding',
  'rings-turn': 'throw',
  'boss-drink': ['drink', 0.88],
  'boss-lock': 'lock',
  'boss-spit': 'throw',
  'boss-blast': ['blast', 0.88],
  'boss-open': ['gasp', 0.8],
  'boss-hit': ['ding', 0.46],
  'boss-counter': ['counter', 0.88],
  'boss-wound': ['wound', 0.88],
  'boss-freed': ['freed', 0.88],
  won: 'freed',
  // The thieves
  'foe-notice': 'notice',
  'foe-rise': 'popUp',
  'foe-hit': ['glazeTap', 0.46],
  'foe-block': ['block', 0.4],
  'foe-gulp': 'gulp',
  'foe-burst': ['glazeBurst', 0.68],
  'ring-out': ['whirl', 0.9],
  'doll-leap': ['boing', 0.45],
  'doll-land': ['knock', 0.7],
  'doll-crack': ['split', 0.85],
  // The road
  peak: ['drum', 0.95],
  trip: ['boing', 0.9],
  feed: ['slurp', 0.5],
  guard: ['slurp', 0.95],
  morsel: ['slurp', 0.28],
  swallow: ['swallow', 0.7],
  'morsel-free': 'payout',
  'help-rise': 'popUp',
  help: ['springUp', 0.88],
  // Points and presents
  drop: ['ding', 0.34],
  coin: ['ding', 0.24],
  milestone: 'ding',
  payout: ['payout', 0.4],
  jackpot: ['jackpot', 0.7],
  spill: 'spill',
  hollow: ['hollowWon', 0.88],
  'charm-rise': 'popUp',
  charm: ['payout', 0.74],
  freeze: 'glazeCrack',
  // The garden
  land: 'plop',
  puff: ['puffIn', 0.42],
  sneeze: ['sneeze', 0.68],
  // The loom
  'thread-snap': 'silkSnap',
  unravel: ['unpick', 0.3],
  // The wheelhouse
  whirl: ['whirl', 0.95],
  carve: ['carve', 0.34],
  slam: ['slam', 1],
  // The moon pool
  sink: ['sink', 0.7],
  gush: ['gush', 0.62],
  tingle: ['tingle', 0.6],
  'moon-off': ['moonOff', 0.72],
  // The music box
  chime: ['tine', 0.6],
  chord: ['chord', 0.85],
  drum: ['drum', 0.6],
  'note-down': ['noteDown', 0.5],
  'hum-falls': ['humFalls', 0.9],
  'hum-turns': ['humTurns', 0.75],
  // Duels, the Cup and the Carousel
  'duel-drop': ['boing', 0.5],
  'duel-land': ['slam', 0.8],
  'duel-ready': ['drum', 0.7],
  'duel-go': ['chord', 0.6],
  'duel-hit': ['knock', 0.9],
  'duel-spent': ['humTurns', 0.35],
  'duel-out': ['whirl', 1],
  'duel-lost': ['gush', 0.8],
  'duel-won': ['split', 0.9],
  'cup-won': ['chord', 1],
  'cup-bout': ['chord', 0.9],
  round: ['chord', 0.6],
  clean: ['whirl', 0.6],
  spared: ['gush', 0.7],
  over: ['humFalls', 0.9],
};

const WARNS: Partial<Record<BossAct, VoiceKind>> = {
  fan: 'warnFan',
  motes: 'warnMotes',
  comet: 'warnComet',
  blast: 'warnBlast',
};

/** What a charm sounds like when it does its thing: borrowed from what it is most like. */
const CHARMS: Record<string, VoiceKind> = {
  drum: 'cupLand',
  domino: 'block',
  hourglass: 'lock',
  ladle: 'catch',
  yoyo: 'catch',
  cherries: 'ricochet',
  pebbles: 'ricochet',
  needle: 'whiff',
  ribbon: 'whiff',
  house: 'ding',
};

/** These sound one way or another, or not at all, depending on what exactly happened. */
const DEPENDS: Partial<Record<EventType, (event: GameEvent) => Cue | undefined>> = {
  // The heart answers a ram as loudly as you struck it.
  ram: ({ n = 12 }) => ({ voice: 'ram', level: 0.95 * (0.55 + 0.45 * Math.min(1, n / 12)) }),
  // A brave late catch is the louder one.
  catch: ({ size = 0 }) => ({ voice: 'catch', level: size >= 0.95 ? 0.54 : 0.44 }),
  // Only after a flight.
  wall: ({ size }) => (size === 1 ? { voice: 'cupLand', level: PLAIN } : undefined),
  bloom: ({ size = 0 }) => (size >= 300 ? { voice: 'ding', level: PLAIN } : undefined),
  'boss-warn': ({ act }) => ({ voice: (act && WARNS[act]) ?? 'warnShot', level: PLAIN }),
  toss: ({ size = 0 }) => ({ voice: 'toss', level: size < 0.6 ? 0.4 : 0.66 }),
  'thread-hum': ({ size = 0.5 }) => ({ voice: 'silk', level: 0.62 * size }),
  seventh: ({ n }) => ({ voice: n ? 'charged' : 'block', level: PLAIN }),
  'charm-act': ({ charm = '' }) => {
    const voice = CHARMS[charm];
    return voice && { voice, level: 0.24 };
  },
};

export function cueFor(event: GameEvent): Cue | undefined {
  const { type } = event;
  const depends = DEPENDS[type];
  if (depends) return depends(event);
  const cue = CUES[type];
  if (!cue) return undefined;
  return typeof cue === 'string' ? { voice: cue, level: PLAIN } : { voice: cue[0], level: cue[1] };
}

/** These count by themselves; everything else climbs with your run of hits. */
const COUNTS: readonly EventType[] = [
  'thread-hum',
  'thread-snap',
  'catch',
  'drop',
  'chime',
  'hum-turns',
  'coin',
];

/** Which step of the ladder it is on, from 1. */
export function stepFor({ type, n = 1, ring = 0 }: GameEvent, chain: number): number {
  if (type === 'arc-shed') return 3 - ring;
  // Up and up, until the last stitch is off.
  if (type === 'unravel') return 13 - n;
  return COUNTS.includes(type) ? n : chain;
}
