// The mouth. Breathing in, it takes everything. So give it something.
import { TAU, approach, mod, shortestTurn } from '../../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import type { Gap, HoldBehaviour, Stage } from './grammar/index.ts';
import {
  advance,
  advanceSwelling,
  bearing,
  begin,
  faceTop,
  finish,
  keepFed,
  makeGemCell,
  makeJoint,
  memoryOf,
  nearTop,
  placeAt,
  pluck,
  powerFrom,
  range,
  remember,
  say,
  seize,
  sendRing,
  swell,
} from './grammar/index.ts';
import type { MouthMemory } from './habits/index.ts';
import {
  INHALE_RISE,
  beginGale,
  blowGale,
  chew as chewTop,
  jawAngle,
  jawOpening,
  mouthDraught,
  newMouth,
  swallow,
  towardSpringy,
} from './habits/index.ts';

/** Each jaw has a row of fangs, and molars behind them. */
const FANGS = 7;
const FANG_CIRCLE = 162;
const MOLARS = 3;
const MOLAR_CIRCLE = 112;
const TEETH = FANGS + MOLARS;
const FANG_POWERS: readonly (Power | undefined)[] = [
  'burst',
  undefined,
  'push',
  undefined,
  'bore',
  'mend',
  undefined,
];

/** `inhale` how hard, `breath` how long it lasts, `waves` of the blow and how fast it `sways` meanwhile. */
interface Mood {
  inhale: number;
  breath: number;
  waves: number;
  shotSpeed: number;
  rest: number;
  turnRate: number;
  sway: number;
}
const MOODS: readonly Mood[] = [
  { inhale: 520, breath: 3.1, waves: 3, shotSpeed: 205, rest: 2.2, turnRate: 0.7, sway: 0 },
  { inhale: 610, breath: 3, waves: 4, shotSpeed: 215, rest: 1.8, turnRate: 0.9, sway: 0.5 },
  { inhale: 700, breath: 2.7, waves: 4, shotSpeed: 225, rest: 1.5, turnRate: 1.1, sway: 0.7 },
];
const BETWEEN_WAVES = 0.5;
/** On a rail right in front of it, this near and for this long, you are dragged off. */
const DRAG_REACH = 300;
const DRAG_WIDTH = 0.42;
const DRAG_TIME = 0.85;
const CHEW_TIME = 1.1;
const SPIT_SPEED = 780;

interface GulperMemory extends MouthMemory {
  /** Seconds you have been losing your hold on the rail. */
  slipping: number;
  /** Seconds before it lets another crystal go while it chews on nothing. */
  nibble: number;
  /** 1 once it has breathed in twice running. */
  gasped: number;
  snoring: number;
}

const moodOf = (hold: Hold): Mood => MOODS[hold.organ.phase]!;

export const gulper: HoldBehaviour = {
  hp: 12,
  organ: 66,
  reach: 760,
  phases: [8, 4],
  mend: [11, 8, 6.5],
  words: { wake: 'mine', phases: ['more', 'more'], free: 'full', idle: ['more', 'mine'] },

  build(hold) {
    remember<GulperMemory>(hold, { ...newMouth(), slipping: 0, nibble: 1, gasped: 0, snoring: 0 });
    for (let group = 0; group < 2; group++) {
      for (let index = 0; index < FANGS; index++) {
        const power = powerFrom(FANG_POWERS, index + group * 2);
        hold.cells.push(makeGemCell(hold, { group, index, r: index === 0 ? 30 : 27, hp: 2, power }));
      }
      for (let i = 0; i < MOLARS; i++) {
        const power = i === 1 ? 'push' : undefined;
        hold.cells.push(makeGemCell(hold, { group, index: FANGS + i, r: 21, hp: 2, power }));
      }
    }
    hold.joints.push(makeJoint(hold, FANG_CIRCLE), makeJoint(hold, FANG_CIRCLE), makeJoint(hold, 40));
  },

  pose(hold) {
    poseJaw(hold, 0, -1);
    poseJaw(hold, 1, 1);
    const gullet = hold.joints[2]!;
    placeAt(gullet, hold, hold.organ.facing, 20);
    gullet.angle = hold.organ.facing;
    gullet.value = memoryOf<GulperMemory>(hold).full;
  },

  grip: (hold, point, distance) =>
    hold.organ.beat > 0 ? mouthDraught(hold, point, distance, 0.75, 0.45) : 1,

  drift(_world, hold, dt) {
    const memory = memoryOf<GulperMemory>(hold);
    const { organ } = hold;
    if (organ.stunLeft > 0) memory.gape = approach(memory.gape, 1, 9, dt);
    else if (!hold.awake) {
      memory.snoring += dt * 0.8;
      memory.gape = approach(memory.gape, 0.12 + 0.05 * Math.sin(memory.snoring), 2, dt);
    }
    if (!hold.awake || organ.stunLeft > 0) organ.beat = approach(organ.beat, 0, 4, dt);
    if (organ.beat <= 0) memory.full = Math.max(0, memory.full - dt * 0.4);
  },

  think(world, hold, dt) {
    const memory = memoryOf<GulperMemory>(hold);
    const { organ } = hold;
    const { shotSpeed } = moodOf(hold);
    const stage = advance(world, hold, dt, hold.joints[2]);
    advanceSwelling(world, hold, dt, shotSpeed);
    const breath = ACTS[organ.act ?? 'nibble']!(world, hold, stage, dt);
    if (!breath) return;
    keepFed(world, hold, dt, 5.5, shotSpeed, nearTop(world, hold, 1));
    memory.gape = approach(memory.gape, breath.gape, 8, dt);
    hold.pull = approach(hold.pull, breath.pull, 9, dt);
    organ.beat = approach(organ.beat, breath.beat, 10, dt);
  },

  cancel(_world, hold) {
    const memory = memoryOf<GulperMemory>(hold);
    memory.gasped = 0;
    memory.slipping = 0;
  },
};

function poseJaw(hold: Hold, jaw: number, side: 1 | -1): void {
  const { gape } = memoryOf<GulperMemory>(hold);
  for (let i = 0; i < TEETH; i++) {
    const isFang = i < FANGS;
    const share = isFang ? (i + 0.5) / FANGS : (i - FANGS + 0.5) / MOLARS;
    const cell = hold.cells[jaw * TEETH + i]!;
    const angle = jawAngle(hold, side, share);
    placeAt(cell, hold, angle, isFang ? FANG_CIRCLE + 10 * gape * (1 - share) : MOLAR_CIRCLE);
    cell.angle = mod(angle, TAU);
  }
  const hinge = hold.joints[jaw]!;
  placeAt(hinge, hold, hold.organ.facing + Math.PI, FANG_CIRCLE);
  hinge.angle = mod(hold.organ.facing + side * jawOpening(hold), TAU);
  hinge.value = gape;
}

/** How wide it wants its jaws, how hard it pulls, and whether it is breathing in (1) or out (-1). */
interface Breath {
  gape: number;
  pull: number;
  beat: number;
}
const QUIET_PULL = 40;

/** None at all once it has been stopped short, or has you between its teeth. */
const ACTS: Record<string, (world: World, hold: Hold, stage: Stage, dt: number) => Breath | undefined> = {
  nibble,
  inhale,
  chew,
  spit,
  blow,
};

/** Jaws shut, chewing on nothing, and a little careless with its crystals. */
function nibble(world: World, hold: Hold, _stage: Stage, dt: number): Breath {
  const memory = memoryOf<GulperMemory>(hold);
  faceTop(world, hold, moodOf(hold).turnRate * dt);
  memory.want = 0.1;
  memory.nibble -= dt;
  if (memory.nibble <= 0) {
    memory.nibble = 1.4;
    swell(world, hold, hold.organ.phase > 0 ? 2 : 1, nearTop(world, hold, 0.8));
  }
  memory.rest -= dt;
  if (memory.rest <= 0) begin(world, hold, 'inhale', 0.9);
  return { gape: 0.05, pull: QUIET_PULL, beat: 0 };
}

function inhale(world: World, hold: Hold, stage: Stage, dt: number): Breath | undefined {
  const memory = memoryOf<GulperMemory>(hold);
  const { organ } = hold;
  const mood = moodOf(hold);
  if (stage === 'winding') {
    memory.want = 0.6;
    faceTop(world, hold, 1.6 * dt);
    return { gape: 0.35 + 0.65 * organ.windUp, pull: QUIET_PULL, beat: 0 };
  }
  memory.want = 1;
  faceTop(world, hold, mood.turnRate * dt);
  const strength = Math.min(1, memory.actTime / INHALE_RISE);
  swallow(world, hold);
  if (hold.freedAt !== undefined || !organ.act) return undefined;
  dragOffRail(world, hold, strength, dt);
  if (hasCaught(world, hold)) {
    finish(hold, 0);
    begin(world, hold, 'chew', 0.02);
    say(world, hold, 'mine');
    return undefined;
  }
  if (memory.actTime > mood.breath) endInhale(world, hold);
  return { gape: 1, pull: mood.inhale * strength, beat: strength };
}

const angleOffFront = (world: World, hold: Hold): number =>
  Math.abs(shortestTurn(hold.organ.facing, bearing(world, hold)));

/** You have most of a second to be somewhere else. */
function dragOffRail(world: World, hold: Hold, strength: number, dt: number): void {
  const memory = memoryOf<GulperMemory>(hold);
  const isDragged =
    world.top.mode === 'rail' &&
    angleOffFront(world, hold) < DRAG_WIDTH &&
    range(world, hold) < DRAG_REACH &&
    strength >= 1 &&
    world.top.surgeLeft <= 0;
  if (!isDragged) {
    memory.slipping = Math.max(0, memory.slipping - dt * 2);
    return;
  }
  memory.slipping += dt;
  if (memory.slipping <= DRAG_TIME) return;
  memory.slipping = 0;
  pluck(world, hold, 170);
}

const hasCaught = (world: World, hold: Hold): boolean =>
  world.top.mode !== 'held' &&
  range(world, hold) < hold.organ.r + 34 &&
  angleOffFront(world, hold) < 1.3 &&
  seize(world, hold, CHEW_TIME);

/** In its last mood it gasps, and breathes in again before it blows. */
function endInhale(world: World, hold: Hold): void {
  const memory = memoryOf<GulperMemory>(hold);
  const breathesAgain = hold.organ.phase > 1 && !memory.gasped;
  memory.gasped = breathesAgain ? 1 : 0;
  memory.slipping = 0;
  finish(hold, 0);
  if (breathesAgain) begin(world, hold, 'inhale', 0.55);
  else begin(world, hold, 'blow', 0.75);
}

/** It has you. It chews, and spits you toward something springy if there is anything in front of it. */
function chew(world: World, hold: Hold): Breath {
  const memory = memoryOf<GulperMemory>(hold);
  const gape = 0.1 + 0.2 * Math.abs(Math.sin(memory.actTime * 13));
  memory.want = 0.1;
  const spitAngle = (): number => towardSpringy(world, hold, hold.organ.facing, ['bumper'], 900, 1.1);
  if (chewTop(world, hold, hold.organ.r - 6, spitAngle, SPIT_SPEED)) {
    finish(hold, 0);
    begin(world, hold, 'spit', 0.02);
  }
  return { gape, pull: QUIET_PULL, beat: 0 };
}

function spit(_world: World, hold: Hold): Breath {
  const memory = memoryOf<GulperMemory>(hold);
  memory.want = 0.6;
  if (memory.actTime > 0.5) finish(hold, moodOf(hold).rest);
  return { gape: 0.9, pull: QUIET_PULL, beat: 0 };
}

/** Out it all comes, wave after wave. */
function blow(world: World, hold: Hold, stage: Stage, dt: number): Breath {
  const memory = memoryOf<GulperMemory>(hold);
  const { organ } = hold;
  const mood = moodOf(hold);
  if (stage === 'winding') {
    memory.want = 0.7;
    return { gape: 1 - 0.75 * organ.windUp, pull: 0, beat: 0 };
  }
  if (stage === 'go') {
    beginGale(hold);
    if (organ.phase > 1) sendRing(world, hold, hold, 210, 460, blowGaps(hold), 90);
  }
  const breath = { gape: 0.8, pull: -260, beat: -Math.min(1, memory.actTime * 4) };
  memory.want = 0.25;
  blowGale(world, hold, mood.waves, BETWEEN_WAVES);
  organ.facing = mod(organ.facing + mood.sway * memory.walk * dt, TAU);
  if (memory.actTime > mood.waves * BETWEEN_WAVES + 0.35) {
    memory.step++;
    memory.fed = 0;
    finish(hold, mood.rest);
  }
  return breath;
}

/** Five gaps round the ring that goes with a blow, none of them straight in front. */
const blowGaps = (hold: Hold): Gap[] =>
  [0, 1, 2, 3, 4].map((i) => ({
    angle: mod(hold.organ.facing + 0.63 + (i * TAU) / 5, TAU),
    halfAngle: 0.27,
  }));
