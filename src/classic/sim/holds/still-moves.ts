// What the Still does, all of it learnt from the others: it looks and listens, it breathes and beats, it reaches.
import type { Vec } from '../../../math/index.ts';
import { TAU, approach, mod, pointAt } from '../../../math/index.ts';
import type { Hold, World } from '../../model/index.ts';
import type { Stage } from './grammar/index.ts';
import {
  angleFrom,
  bearing,
  begin,
  faceAngle,
  faceTop,
  finish,
  memoryOf,
  near,
  nearTop,
  range,
  seize,
  sendRing,
  swell,
  takeAim,
} from './grammar/index.ts';
import type { HandTempo, OpeningMove } from './habits/index.ts';
import {
  INHALE_RISE,
  YANK_TIME,
  attendTo,
  beginGale,
  beginHandMove,
  blowGale,
  chew as chewTop,
  continueHandMove,
  handOf,
  swallow,
  yankStrength,
} from './habits/index.ts';
import type { StillMemory } from './still-body.ts';
import { earOf, swellTubes } from './still-body.ts';

/** Seconds. */
const YANK_WINDUP = 0.95;
const STROKE = 0.7;
const SKIP = 1.9;
const BREATH = 2.8;
const CHEW_TIME = 0.9;
const BLOW = 2;
const BETWEEN_WAVES = 0.55;
/** A pull toward what it heard, the waves of a blow, and the speed it spits you out at. */
const YANK_PULL = 1500;
const WAVES = 3;
const SPIT_SPEED = 720;
/** It has you once you are this near its lips. */
const LIPS = 34;
const TEMPO: HandTempo = {
  tap: 0.9,
  sweep: 0.9,
  fence: 0.9,
  reach: 0.95,
  fist: 1.5,
  tapsTwice: false,
  pinches: false,
};

type Move =
  'aim' | 'spread' | 'cells' | 'prick' | 'draw' | 'pulse' | 'inhale' | 'skip' | 'reach' | 'sweep' | 'fist';

/** What it goes through in each phase. Never more than two of its habits at once, and always one it taught you before. */
const MOVES: readonly (readonly Move[])[] = [
  ['aim', 'cells', 'prick', 'cells', 'spread', 'prick'],
  ['draw', 'pulse', 'inhale', 'draw', 'pulse', 'skip'],
  ['reach', 'aim', 'fist', 'sweep', 'cells', 'fist'],
];

/** How each begins. */
const BEGIN: Record<Move, (world: World, hold: Hold) => void> = {
  aim: (world, hold) => takeAim(world, hold, hold.organ.phase ? 'burst' : 'single', 1.15, 0.36),
  spread: (world, hold) => takeAim(world, hold, 'spread', 1.25, 0.38),
  cells: swellThree,
  prick: prickUp,
  draw: (world, hold) => begin(world, hold, 'draw', 0.85),
  pulse: (world, hold) => begin(world, hold, 'pulse', 0.85),
  inhale: (world, hold) => begin(world, hold, 'inhale', 1),
  skip: (world, hold) => begin(world, hold, 'skip', 0.7),
  reach: (world, hold) => reachOut(world, hold, 'reach'),
  sweep: (world, hold) => reachOut(world, hold, 'sweep'),
  fist: (world, hold) => reachOut(world, hold, 'fist'),
};

export function beginNextMove(world: World, hold: Hold): void {
  const moves = MOVES[hold.organ.phase]!;
  BEGIN[moves[memoryOf(hold).step++ % moves.length]!](world, hold);
}

function swellThree(world: World, hold: Hold): void {
  const memory = memoryOf(hold);
  swell(world, hold, 3, nearTop(world, hold, 1.1));
  memory.rest = 1.4;
  memory.quiet = 1.5;
}

/** Toward the last sound it heard, or if all is quiet toward some place to one side of you. */
function prickUp(world: World, hold: Hold): void {
  const { noise } = world;
  const hasHeard = world.time - noise.at < 3 && Math.hypot(noise.x - hold.x, noise.y - hold.y) < 900;
  const place: Vec = hasHeard
    ? noise
    : pointAt(hold, bearing(world, hold) + (hold.random() < 0.5 ? -0.8 : 0.8), 420);
  attendTo(hold, place);
  begin(world, hold, 'prick', 0.6, place);
}

/** Without fingers enough for anything else it makes a fist. */
function reachOut(world: World, hold: Hold, move: OpeningMove): void {
  if (!beginHandMove(world, hold, move, TEMPO)) beginHandMove(world, hold, 'fist', TEMPO);
}

/** The first phase. */
export function lookAndListen(world: World, hold: Hold, dt: number, stage: Stage): void {
  const memory = memoryOf<StillMemory>(hold);
  memory.gape = approach(memory.gape, 1, 2, dt);
  hold.pull = approach(hold.pull, 80, 3, dt);
  memory.want = 0.22;
  const { act } = hold.organ;
  const toEar = angleFrom(hold, { x: memory.earX, y: memory.earY });
  if (act === 'prick') {
    memory.sure = approach(memory.sure, 1, 6, dt);
    faceAngle(hold, toEar, 4 * dt);
    if (stage !== 'go') return;
    begin(world, hold, 'yank', YANK_WINDUP, earOf(hold));
    swell(world, hold, 2, near(hold, toEar, 0.9));
  } else if (act === 'yank') {
    faceAngle(hold, toEar, 4 * dt);
    memory.want = 1;
    if (stage === 'going') yank(hold);
  } else memory.sure = approach(memory.sure, 0, 1.5, dt);
}

function yank(hold: Hold): void {
  const memory = memoryOf<StillMemory>(hold);
  memory.tug = yankStrength(YANK_PULL, memory.actTime);
  if (memory.actTime <= YANK_TIME) return;
  memory.tug = 0;
  finish(hold, 1.3);
}

/** How wide it wants its jaws, how hard it pulls, and where its beat stands. */
interface Breath {
  gape: number;
  pull: number;
  beat: number;
}
const RESTING: Breath = { gape: 0.35, pull: 60, beat: 0 };

/** None at all once a breath in has been stopped short. */
const BREATHS: Record<string, (world: World, hold: Hold, stage: Stage, dt: number) => Breath | undefined> = {
  draw,
  pulse,
  skip,
  inhale,
  chew,
  blow,
};

/** The second phase. */
export function breatheAndBeat(world: World, hold: Hold, dt: number, stage: Stage): void {
  const memory = memoryOf<StillMemory>(hold);
  const { organ } = hold;
  memory.want = 0.12;
  const breath = organ.act ? BREATHS[organ.act]!(world, hold, stage, dt) : RESTING;
  if (!breath) return;
  memory.gape = approach(memory.gape, breath.gape, 8, dt);
  hold.pull = approach(hold.pull, breath.pull, 10, dt);
  organ.beat = approach(organ.beat, breath.beat, 12, dt);
  swellTubes(hold, dt);
}

/** A long pull, and cells swell. */
function draw(world: World, hold: Hold, stage: Stage): Breath {
  if (stage === 'winding') return { ...RESTING, beat: hold.organ.windUp * 0.5 };
  if (stage === 'go') swell(world, hold, 2, nearTop(world, hold, 1));
  if (memoryOf(hold).actTime > STROKE) finish(hold, 0.1);
  return { ...RESTING, pull: 430, beat: 1 };
}

/** A push, and a ring with a gap where each finger is. */
function pulse(world: World, hold: Hold, stage: Stage): Breath {
  if (stage === 'winding') return { ...RESTING, beat: -hold.organ.windUp * 0.5 };
  if (stage === 'go') {
    const { turn } = memoryOf<StillMemory>(hold);
    const gaps = [0, 1, 2].map((i) => ({ angle: mod(turn + ((i + 0.5) * TAU) / 3, TAU), halfAngle: 0.3 }));
    sendRing(world, hold, hold, 230, 640, gaps, 170);
  }
  if (memoryOf(hold).actTime > STROKE) finish(hold, 0.3);
  return { ...RESTING, pull: -380, beat: -1 };
}

/** The missed beat: it hangs open. */
function skip(_world: World, hold: Hold, stage: Stage): Breath {
  const memory = memoryOf(hold);
  memory.want = 1;
  if (stage === 'going' && memory.actTime > SKIP) finish(hold, 0.4);
  return { gape: 0.9, pull: 0, beat: 0 };
}

function inhale(world: World, hold: Hold, stage: Stage, dt: number): Breath | undefined {
  const memory = memoryOf(hold);
  const { organ } = hold;
  memory.want = 1;
  faceTop(world, hold, 0.8 * dt);
  if (stage === 'winding') return { ...RESTING, gape: 0.35 + 0.65 * organ.windUp };
  const strength = Math.min(1, memory.actTime / INHALE_RISE);
  swallow(world, hold);
  if (hold.freedAt !== undefined || !organ.act) return undefined;
  if (hasCaught(world, hold)) {
    finish(hold, 0);
    begin(world, hold, 'chew', 0.02);
  } else if (memory.actTime > BREATH) {
    finish(hold, 0);
    begin(world, hold, 'blow', 0.8);
  }
  return { gape: 1, pull: 560 * strength, beat: strength };
}

const hasCaught = (world: World, hold: Hold): boolean =>
  world.top.mode !== 'held' && range(world, hold) < hold.organ.r + LIPS && seize(world, hold, CHEW_TIME);

function chew(world: World, hold: Hold): Breath {
  const { organ } = hold;
  if (chewTop(world, hold, organ.r, () => organ.facing, SPIT_SPEED)) finish(hold, 0.8);
  return { ...RESTING, gape: 0.2 };
}

function blow(world: World, hold: Hold, stage: Stage): Breath {
  const memory = memoryOf(hold);
  if (stage === 'winding') {
    memory.want = 0.6;
    return { ...RESTING, gape: 1 - 0.6 * hold.organ.windUp };
  }
  if (stage === 'go') beginGale(hold);
  blowGale(world, hold, WAVES, BETWEEN_WAVES);
  if (memory.actTime > BLOW) finish(hold, 1);
  return { gape: 0.8, pull: -220, beat: -1 };
}

/** The third phase. */
export function reachAndHold(world: World, hold: Hold, dt: number, stage: Stage): void {
  const memory = memoryOf(hold);
  const { organ } = hold;
  hold.pull = approach(hold.pull, 100, 3, dt);
  organ.beat = approach(organ.beat, 0, 3, dt);
  memory.want = organ.act ? 0.2 : 0.5;
  if (!organ.act) handOf(hold).relax(world.time);
  else if (continueHandMove(world, hold, stage, TEMPO)) memory.rest = 1.2;
}
