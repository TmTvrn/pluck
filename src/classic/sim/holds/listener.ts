// The ear. It cannot see you. It can hear everything you do.
import type { Vec } from '../../../math/index.ts';
import { TAU, approach, mod, pointAt, shortestTurn } from '../../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import { HOLD_SPECS } from '../layout/index.ts';
import type { HoldBehaviour, Stage } from './grammar/index.ts';
import {
  advance,
  advanceSwelling,
  angleFrom,
  bearing,
  begin,
  faceAngle,
  finish,
  keepFed,
  makeArcCell,
  makeJoint,
  memoryOf,
  near,
  nearTop,
  powerFrom,
  range,
  remember,
  say,
  sendRing,
  shootGlass,
  swell,
} from './grammar/index.ts';
import type { EarMemory } from './habits/index.ts';
import { YANK_TIME, attendTo, newEar, poseEar, tugTowardEar, yankStrength } from './habits/index.ts';

/** The rail that winds in, as the layout has it: it starts at the bottom and ends beside the drum. */
const SPIRAL = HOLD_SPECS.find((spec) => spec.kind === 'listener')!.spiral!;
/** The wall winds with it, always half way between one pass of the rail and the next. */
const WALL = { cells: 20, turns: 1.12, thickness: 26 };
const PITCH = (SPIRAL.r - SPIRAL.inner) / SPIRAL.turns;
const POWERS: readonly (Power | undefined)[] = [
  'push',
  undefined,
  'split',
  'mend',
  undefined,
  'burst',
  undefined,
  'push',
  'bore',
  undefined,
];

/** `prick` and `yank` are wind-ups, `cells` how many answer a sound, `glass` the angles of what flies with them. */
interface Mood {
  turnRate: number;
  shotSpeed: number;
  prick: number;
  cells: number;
  glass: readonly number[];
  yank: number;
  pull: number;
  rest: number;
}
const MOODS: readonly Mood[] = [
  { turnRate: 5, shotSpeed: 215, prick: 0.55, cells: 2, glass: [], yank: 0.75, pull: 1300, rest: 2.6 },
  {
    turnRate: 6,
    shotSpeed: 225,
    prick: 0.45,
    cells: 2,
    glass: [-0.13, 0.13],
    yank: 0.7,
    pull: 1500,
    rest: 2.1,
  },
  {
    turnRate: 7,
    shotSpeed: 235,
    prick: 0.4,
    cells: 3,
    glass: [-0.24, 0, 0.24],
    yank: 0.6,
    pull: 1650,
    rest: 1.6,
  },
];
const ANSWER_WINDUP = 0.6;
const SHRIEK_WINDUP = 1.1;
/** In its last mood every third act is a shriek. */
const SHRIEK_EVERY = 3;
/** It hears anything louder than this, within this far. */
const FAINTEST = 0.12;
const EARSHOT = 900;
/** Nearer than this you are within its walls. */
const WITHIN_WALLS = 235;

interface ListenerMemory extends EarMemory {
  /** When it last pricked up at a sound. */
  heard: number;
  /** Seconds since you last made one. */
  hush: number;
}

const moodOf = (hold: Hold): Mood => MOODS[hold.organ.phase]!;

/** `turns` along the rail from its mouth. */
const wallRadius = (turns: number): number => SPIRAL.r - PITCH * (turns + 0.5);

export const listener: HoldBehaviour = {
  hp: 8,
  organ: 54,
  reach: 760,
  phases: [5, 2],
  mend: [12, 9, 7],
  words: { wake: 'hush', phases: ['who', 'closer'], free: 'listen', idle: ['hush', 'hush', 'stay'] },

  build(hold) {
    remember<ListenerMemory>(hold, {
      ...newEar({ x: hold.x, y: hold.y + 330 }),
      heard: -9,
      hush: 0,
    });
    const halfAngle = (Math.PI * WALL.turns) / WALL.cells - 0.035;
    for (let index = 0; index < WALL.cells; index++) {
      const turns = ((index + 0.5) / WALL.cells) * WALL.turns;
      const cell = makeArcCell(hold, {
        group: 0,
        index,
        r: wallRadius(turns),
        thickness: WALL.thickness,
        halfAngle,
        hp: 2,
        power: powerFrom(POWERS, index),
      });
      cell.angle = mod(SPIRAL.from + turns * TAU, TAU);
      hold.cells.push(cell);
    }
    hold.joints.push(makeJoint(hold, 90));
  },

  /** A shell does not move. What moves is what it is listening to. */
  pose(hold) {
    const ear = hold.joints[0]!;
    poseEar(hold, ear);
    ear.angle = hold.organ.facing;
  },

  drift(_world, hold, dt) {
    if (hold.awake && hold.organ.stunLeft <= 0) return;
    const memory = memoryOf<ListenerMemory>(hold);
    memory.sure = approach(memory.sure, 0, 2, dt);
    memory.tug = 0;
  },

  tug: tugTowardEar,

  cancel(_world, hold) {
    const memory = memoryOf<ListenerMemory>(hold);
    memory.tug = 0;
    memory.sure = 0;
  },

  think(world, hold, dt) {
    const memory = memoryOf<ListenerMemory>(hold);
    const mood = moodOf(hold);
    const ear = hold.joints[0]!;
    hold.pull = approach(hold.pull, 40, 3, dt);
    advanceSwelling(world, hold, dt, mood.shotSpeed);
    memory.hush = world.time - world.noise.at < 1.2 ? 0 : memory.hush + dt;
    const toEar = angleToEar(hold);
    faceAngle(hold, toEar, mood.turnRate * dt);
    memory.want = lidOpening(world, hold, toEar);
    keepFed(world, hold, dt, 3.2, mood.shotSpeed, nearTop(world, hold, 1.1));
    const stage = advance(world, hold, dt, ear);
    listen(world, hold, stage);
    const { act } = hold.organ;
    if (act) ACTS[act]!(world, hold, stage, toEar, dt);
    else idle(world, hold, dt);
  },

  shut(_world, hold) {
    const memory = memoryOf(hold);
    memory.rest = Math.min(memory.rest, 0.6);
  },
};

const angleToEar = (hold: Hold): number => {
  const { earX, earY } = memoryOf<ListenerMemory>(hold);
  return angleFrom(hold, { x: earX, y: earY });
};

/** Shut while it hears you. Open while it listens somewhere else, and while you are close and it has no idea. */
function lidOpening(world: World, hold: Hold, toEar: number): number {
  const { sure, hush } = memoryOf<ListenerMemory>(hold);
  if (hold.organ.act === 'yank') return 1;
  const isElsewhere = Math.abs(shortestTurn(toEar, bearing(world, hold))) > 0.75;
  if (sure > 0.3 && isElsewhere) return 0.9;
  if (range(world, hold) < WITHIN_WALLS && hush > 1.1) return 0.85;
  return sure < 0.2 ? 0.5 : 0.18;
}

/** A new sound takes its attention, unless it is already busy with the last. */
function listen(world: World, hold: Hold, stage: Stage): void {
  const memory = memoryOf<ListenerMemory>(hold);
  const { noise } = world;
  if (noise.at <= memory.heard || noise.loud <= FAINTEST) return;
  if (Math.hypot(noise.x - hold.x, noise.y - hold.y) >= EARSHOT) return;
  if (stage !== 'idle' && hold.organ.act !== 'prick') return;
  memory.heard = world.time;
  if (stage === 'idle') prickUp(world, hold, noise);
  else attendTo(hold, noise);
  if (hold.random() < 0.3) say(world, hold, 'hush');
}

function prickUp(world: World, hold: Hold, place: Vec): void {
  attendTo(hold, place);
  begin(world, hold, 'prick', moodOf(hold).prick, place);
}

/** `toEar` is the way to the place it was listening to as the tick began. */
const ACTS: Record<string, (world: World, hold: Hold, stage: Stage, toEar: number, dt: number) => void> = {
  prick,
  answer,
  yank,
  shriek,
};

/** Its attention swings to a place, and cells on that side swell. */
function prick(world: World, hold: Hold, stage: Stage, toEar: number, dt: number): void {
  const memory = memoryOf<ListenerMemory>(hold);
  memory.sure = approach(memory.sure, 1, 7, dt);
  if (stage !== 'go') return;
  begin(world, hold, 'answer', ANSWER_WINDUP);
  swell(world, hold, moodOf(hold).cells, near(hold, toEar, 0.9));
}

/** Glass flies at the place. */
function answer(world: World, hold: Hold, stage: Stage, toEar: number): void {
  if (stage !== 'go') return;
  const mood = moodOf(hold);
  for (const off of mood.glass) shootGlass(world, hold, toEar + off, 330);
  begin(world, hold, 'yank', mood.yank, hold.joints[0]);
}

/** A hard pull toward the place. */
function yank(world: World, hold: Hold, stage: Stage): void {
  if (stage !== 'going') return;
  const memory = memoryOf<ListenerMemory>(hold);
  const mood = moodOf(hold);
  memory.tug = yankStrength(mood.pull, memory.actTime);
  if (memory.actTime <= YANK_TIME) return;
  memory.tug = 0;
  memory.heard = world.noise.at;
  finish(hold, mood.rest);
}

/** Wide open, it lets out a ring with four gaps, none of them where you stand. */
function shriek(world: World, hold: Hold, stage: Stage): void {
  const memory = memoryOf(hold);
  if (stage === 'winding') memory.want = 1;
  if (stage === 'go') {
    const first = bearing(world, hold) + 0.5;
    const gaps = [0, 1, 2, 3].map((i) => ({ angle: first + (i * TAU) / 4, halfAngle: 0.3 }));
    sendRing(world, hold, hold, 215, 440, gaps, 80);
  }
  if (stage === 'going' && memory.actTime > 0.5) finish(hold, 2);
}

/** Left in peace it imagines things: it strains after some place near you, never quite at you. */
function idle(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf<ListenerMemory>(hold);
  memory.sure = approach(memory.sure, 0, 0.7, dt);
  memory.rest -= dt;
  if (memory.rest > 0) return;
  memory.step++;
  if (hold.organ.phase > 1 && memory.step % SHRIEK_EVERY === 0) {
    begin(world, hold, 'shriek', SHRIEK_WINDUP);
    return;
  }
  const side = hold.random() < 0.5 ? -1 : 1;
  prickUp(world, hold, pointAt(hold, bearing(world, hold) + side * (0.7 + hold.random() * 0.7), 340));
}
