// The heart. Everything it does, it does on the beat, and you can see the beat coming down the tubes.
import { TAU, approach, clamp, mod } from '../../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import type { Gap, HoldBehaviour, HoldMemory, Stage } from './grammar/index.ts';
import {
  advance,
  advanceSwelling,
  begin,
  dropCell,
  faceTop,
  finish,
  keepFed,
  makeArcCell,
  makeGemCell,
  makeJoint,
  memoryOf,
  nearTop,
  placeAt,
  poseRing,
  remember,
  say,
  sendRing,
  swell,
} from './grammar/index.ts';

/** Chambers orbit it, each a big gem with a lobe on either side. */
const CHAMBERS = 5;
const ORBIT = 206;
const GEMS = 3;
const LOBE_ANGLES = [0, -0.27, 0.27];
/** Lobes sit this much nearer in, and a tube grows this much as it swells. */
const LOBE_INSET = 6;
const TUBE_SWELL = 8;
const CHAMBER_POWERS: readonly Power[] = ['push', 'burst', 'split', 'bore', 'push'];
/** Close about the organ stand its valves, with gaps between. */
const VALVES = 8;
const FIRST_VALVE = CHAMBERS * GEMS;

/** `beat` seconds a beat, `ringSpeed` how fast its rings run, `skip` how long the missed beat stays open. */
interface Mood {
  beat: number;
  ringSpeed: number;
  skip: number;
  shotSpeed: number;
  /** Radians a second its chambers go round. */
  turnRate: number;
}
const MOODS: readonly Mood[] = [
  { beat: 1.6, ringSpeed: 200, skip: 2.3, shotSpeed: 205, turnRate: 0.13 },
  { beat: 1.32, ringSpeed: 240, skip: 2.1, shotSpeed: 215, turnRate: -0.17 },
  { beat: 1.15, ringSpeed: 262, skip: 1.9, shotSpeed: 225, turnRate: 0.22 },
];
/** Shares of a beat spent winding up, and in the stroke. */
const WINDUP = 0.58;
const STROKE = 0.42;

interface ThrobMemory extends HoldMemory {
  /** Angle of the first chamber, and of the first valve. */
  turn: number;
  valve: number;
  /** Beats since the last one it missed. */
  beats: number;
  /** 1 when a popped chamber will make it miss the next. */
  missed: number;
  dozing: number;
}

const moodOf = (hold: Hold): Mood => MOODS[hold.organ.phase]!;

const chamberAngle = (hold: Hold, chamber: number): number =>
  mod(memoryOf<ThrobMemory>(hold).turn + (chamber * TAU) / CHAMBERS, TAU);

const isWhole = (hold: Hold, chamber: number): boolean => hold.cells[chamber * GEMS]!.hp > 0;

function countWhole(hold: Hold): number {
  let count = 0;
  for (let i = 0; i < CHAMBERS; i++) if (isWhole(hold, i)) count++;
  return count;
}

export const throb: HoldBehaviour = {
  hp: 8,
  organ: 58,
  reach: 700,
  phases: [5, 2],
  mend: [16, 13, 11],
  words: { wake: 'keep', phases: ['stay', 'no'], free: 'rest', idle: ['keep', 'keep'] },

  build(hold) {
    remember<ThrobMemory>(hold, { turn: 0.3, valve: 0, beats: 0, missed: 0, dozing: 0 });
    for (let group = 0; group < CHAMBERS; group++) {
      const isOdd = group % 2 === 1;
      hold.cells.push(
        makeGemCell(hold, { group, index: 0, r: 36, hp: 2, power: CHAMBER_POWERS[group] }),
        makeGemCell(hold, { group, index: 1, r: 21, hp: 2, power: isOdd ? 'mend' : undefined }),
        makeGemCell(hold, { group, index: 2, r: 21, hp: 2, power: isOdd ? undefined : 'push' }),
      );
      hold.joints.push(makeJoint(hold, ORBIT));
    }
    const valve = { group: CHAMBERS, r: 104, thickness: 24, halfAngle: (Math.PI / VALVES) * 0.5, hp: 2 };
    for (let index = 0; index < VALVES; index++) {
      const power = index % 4 === 0 ? 'mend' : undefined;
      hold.cells.push(makeArcCell(hold, { ...valve, index, power }));
    }
  },

  pose(hold) {
    for (let i = 0; i < CHAMBERS; i++) poseChamber(hold, i);
    poseRing(hold, FIRST_VALVE, VALVES, memoryOf<ThrobMemory>(hold).valve);
  },

  drift(_world, hold, dt) {
    const memory = memoryOf<ThrobMemory>(hold);
    const { organ } = hold;
    const { turnRate } = moodOf(hold);
    const pace = !hold.awake ? 0.25 : organ.stunLeft > 0 ? 0.1 : 1;
    memory.turn = mod(memory.turn + turnRate * pace * dt, TAU);
    memory.valve = mod(memory.valve - turnRate * 2.2 * pace * dt, TAU);
    swellTubes(hold, dt);
    if (!hold.awake) {
      memory.dozing += dt * 1.2;
      organ.beat = approach(organ.beat, Math.sin(memory.dozing) * 0.15, 4, dt);
    } else if (organ.stunLeft > 0) organ.beat = approach(organ.beat, 0, 4, dt);
  },

  think(world, hold, dt) {
    const memory = memoryOf<ThrobMemory>(hold);
    const { organ } = hold;
    const { shotSpeed } = moodOf(hold);
    const stage = advance(world, hold, dt);
    advanceSwelling(world, hold, dt, shotSpeed);
    faceTop(world, hold, dt);
    keepFed(world, hold, dt, 5, shotSpeed, nearTop(world, hold, 1.2));
    memory.want = 0.1;
    const { beat, pull } = organ.act ? ACTS[organ.act]!(world, hold, stage) : waitForBeat(world, hold, dt);
    organ.beat = approach(organ.beat, beat, 13, dt);
    hold.pull = approach(hold.pull, pull, 12, dt);
  },

  /** Lobes hang from their chamber. */
  needs: (cell) => (cell < FIRST_VALVE && cell % GEMS ? cell - (cell % GEMS) : undefined),

  /** Pop a chamber and its lobes go too, and it misses its next beat. */
  broke(world, hold, index) {
    if (index >= FIRST_VALVE || index % GEMS) return;
    dropCell(world, hold, index + 1);
    dropCell(world, hold, index + 2);
    memoryOf<ThrobMemory>(hold).missed = 1;
  },

  phase(_world, hold) {
    memoryOf<ThrobMemory>(hold).beats = 0;
  },
};

function poseChamber(hold: Hold, chamber: number): void {
  const angle = chamberAngle(hold, chamber);
  const tube = hold.joints[chamber]!;
  tube.r = ORBIT + TUBE_SWELL * tube.value;
  tube.angle = angle;
  placeAt(tube, hold, angle, tube.r);
  for (let gem = 0; gem < GEMS; gem++) {
    const cell = hold.cells[chamber * GEMS + gem]!;
    const gemAngle = angle + LOBE_ANGLES[gem]!;
    placeAt(cell, hold, gemAngle, gem ? tube.r - LOBE_INSET : tube.r);
    cell.angle = mod(gemAngle, TAU);
  }
}

/** The beat runs out along the tubes one after another, so you see it coming. */
function swellTubes(hold: Hold, dt: number): void {
  const { organ } = hold;
  const memory = memoryOf(hold);
  const isBeating = organ.act === 'draw' || organ.act === 'pulse';
  const strength = isBeating ? organ.windUp || (memory.going ? 1 - memory.actTime * 3 : 0) : 0;
  for (let i = 0; i < CHAMBERS; i++) {
    const tube = hold.joints[i]!;
    const swollen = isWhole(hold, i) ? clamp(strength * 1.8 - i * 0.2, 0, 1) : 0;
    tube.value = approach(tube.value, swollen, 14, dt);
  }
}

/** Where the beat stands, -1 to 1, and how hard it pulls. */
interface Beat {
  beat: number;
  pull: number;
}
const RESTING: Beat = { beat: 0, pull: 60 };

/** Draw and pulse, turn about. After so many, or when it has lost a chamber, it misses one. */
function waitForBeat(world: World, hold: Hold, dt: number): Beat {
  const memory = memoryOf<ThrobMemory>(hold);
  memory.rest -= dt;
  if (memory.rest > 0) return RESTING;
  memory.beats++;
  const beatsInARow = Math.max(2, countWhole(hold) - (hold.organ.phase ? 2 : 1));
  const isMissed = memory.missed > 0 || memory.beats > beatsInARow;
  memory.missed = 0;
  if (isMissed) {
    memory.beats = 0;
    begin(world, hold, 'skip', 0.6);
  } else begin(world, hold, memory.beats % 2 ? 'draw' : 'pulse', moodOf(hold).beat * WINDUP);
  return RESTING;
}

const ACTS: Record<string, (world: World, hold: Hold, stage: Stage) => Beat> = {
  draw,
  pulse: (world, hold, stage) => push(world, hold, stage, false),
  race: (world, hold, stage) => push(world, hold, stage, true),
  skip,
};

const isStrokeOver = (hold: Hold): boolean => memoryOf(hold).actTime > moodOf(hold).beat * STROKE;

/** A long pull, and cells swell. */
function draw(world: World, hold: Hold, stage: Stage): Beat {
  if (stage === 'winding') return { beat: hold.organ.windUp * 0.5, pull: RESTING.pull };
  if (stage === 'go') swell(world, hold, hold.organ.phase > 0 ? 3 : 2, nearTop(world, hold, 1));
  if (isStrokeOver(hold)) finish(hold, 0.02);
  return { beat: 1, pull: 470 };
}

/** A push, and a ring. In its last mood a second one races after the first, its gaps where the first had none. */
function push(world: World, hold: Hold, stage: Stage, isRace: boolean): Beat {
  if (stage === 'winding') return { beat: -hold.organ.windUp * 0.5, pull: RESTING.pull };
  if (stage === 'go') sendRing(world, hold, hold, moodOf(hold).ringSpeed, 520, ringGaps(hold, isRace), 130);
  if (isStrokeOver(hold)) {
    finish(hold, 0.02);
    if (hold.organ.phase > 1 && !isRace) begin(world, hold, 'race', 0.5);
  }
  return { beat: -1, pull: -420 };
}

/** A living chamber cuts the ring as it passes. A popped one never sent its share, so there the gap is wide. */
function ringGaps(hold: Hold, isRace: boolean): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 0; i < CHAMBERS; i++) {
    const angle = chamberAngle(hold, i);
    if (isRace) gaps.push({ angle: mod(angle + Math.PI / CHAMBERS, TAU), halfAngle: 0.27 });
    else if (!isWhole(hold, i)) gaps.push({ angle: mod(angle + 0, TAU), halfAngle: 0.42 });
  }
  return gaps;
}

/** The missed beat: it hangs open. */
function skip(world: World, hold: Hold, stage: Stage): Beat {
  const memory = memoryOf(hold);
  memory.want = 1;
  if (stage === 'go' && hold.random() < 0.5) say(world, hold, 'no');
  if (stage === 'going' && memory.actTime > moodOf(hold).skip) finish(hold, 0.2);
  return { beat: 0, pull: 0 };
}
