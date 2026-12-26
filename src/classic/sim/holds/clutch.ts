// The hand. Five fingers, no front, no back. It only wants to hold you.
import { TAU, approach, mod, stepToward } from '../../../math/index.ts';
import type { Hold, Power, World } from '../../model/index.ts';
import { addSpin } from '../top/index.ts';
import type { HoldBehaviour } from './grammar/index.ts';
import {
  advance,
  advanceSwelling,
  drop,
  dropCell,
  faceTop,
  finish,
  keepFed,
  makeGemCell,
  makeJoint,
  memoryOf,
  nearTop,
  remember,
  swell,
} from './grammar/index.ts';
import type { HandMemory, HandShape, HandTempo, OpeningMove } from './habits/index.ts';
import { beginHandMove, continueHandMove, giveHand, handOf, newHandMemory } from './habits/index.ts';

/** Four knuckles to a finger, from the palm out. */
const KNUCKLES: readonly { r: number; hp: number }[] = [
  { r: 31, hp: 3 },
  { r: 28, hp: 2 },
  { r: 25, hp: 2 },
  { r: 22, hp: 2 },
];
const POWERS: readonly (readonly (Power | undefined)[])[] = [
  ['bore', undefined, 'push', 'split'],
  ['mend', undefined, 'push', 'burst'],
  ['bore', undefined, 'split', 'push'],
  ['mend', undefined, 'push', 'split'],
  ['burst', undefined, 'push', 'push'],
];
const HAND: HandShape = {
  fingers: POWERS.length,
  knuckles: KNUCKLES.length,
  firstCell: 0,
  firstJoint: 0,
  bones: [46, 58, 56, 52],
  socketDistance: 80,
  socketAngle: (hold, finger) => mod(memoryOf<ClutchMemory>(hold).turn + (finger * TAU) / POWERS.length, TAU),
  atRest: { lean: 0, curl: 0.5, stretch: 0.8 },
};

interface Mood extends HandTempo {
  moves: readonly OpeningMove[];
  rest: number;
  shotSpeed: number;
  /** Radians a second the whole hand goes round between moves. */
  turnRate: number;
}
const MOODS: readonly Mood[] = [
  {
    moves: ['tap', 'fist', 'reach', 'sweep', 'fist'],
    tap: 0.95,
    sweep: 0.95,
    fence: 0.9,
    reach: 1,
    fist: 1.7,
    tapsTwice: false,
    pinches: false,
    rest: 1.6,
    shotSpeed: 205,
    turnRate: 0.1,
  },
  {
    moves: ['fence', 'tap', 'fist', 'reach', 'sweep', 'fist'],
    tap: 0.85,
    sweep: 0.85,
    fence: 0.85,
    reach: 0.9,
    fist: 1.45,
    tapsTwice: false,
    pinches: true,
    rest: 1.1,
    shotSpeed: 215,
    turnRate: -0.14,
  },
  {
    moves: ['reach', 'tap', 'fist', 'fence', 'sweep', 'fist'],
    tap: 0.8,
    sweep: 0.8,
    fence: 0.75,
    reach: 0.85,
    fist: 1.35,
    tapsTwice: true,
    pinches: true,
    rest: 0.85,
    shotSpeed: 225,
    turnRate: 0.18,
  },
];
/** Seconds the palm hangs open after it has grabbed at nothing, and the spin you win if you were riding. */
const WINCE = 1.3;
const DODGE_SPIN = 0.035;

interface ClutchMemory extends HandMemory {
  /** Angle of the first finger. */
  turn: number;
  /** Seconds of wincing left. */
  wince: number;
}

const moodOf = (hold: Hold): Mood => MOODS[hold.organ.phase]!;

export const clutch: HoldBehaviour = {
  hp: 10,
  organ: 64,
  reach: 700,
  phases: [7, 3],
  mend: [7, 5.5, 4.5],
  words: { wake: 'mine', phases: ['keep', 'closer'], free: 'go', idle: ['mine', 'closer'] },

  build(hold) {
    remember<ClutchMemory>(hold, { ...newHandMemory(hold), turn: 0.2, wince: 0 });
    POWERS.forEach((powers, group) => {
      hold.joints.push(makeJoint(hold, 34));
      KNUCKLES.forEach(({ r, hp }, index) => {
        hold.cells.push(makeGemCell(hold, { group, index, r, hp, power: powers[index] }));
        hold.joints.push(makeJoint(hold, r));
      });
    });
    giveHand(hold, HAND, 5);
  },

  pose: (hold, dt) => handOf(hold).pose(dt),

  drift(_world, hold, dt) {
    const memory = memoryOf<ClutchMemory>(hold);
    const isStunned = hold.organ.stunLeft > 0;
    const isIdle = !hold.awake || isStunned;
    const turnRate = isIdle ? 0.03 : hold.organ.act ? 0 : moodOf(hold).turnRate;
    memory.turn = mod(memory.turn + turnRate * dt, TAU);
    if (!isIdle) return;
    const hand = handOf(hold);
    for (let f = 0; f < hand.count; f++)
      hand.want(f, 0.3, isStunned ? -0.1 : 0.75, isStunned ? 0.9 : 0.62, 4);
  },

  think(world, hold, dt) {
    const memory = memoryOf<ClutchMemory>(hold);
    const { organ } = hold;
    const { shotSpeed } = moodOf(hold);
    faceTop(world, hold, 1.6 * dt);
    hold.pull = approach(hold.pull, 90, 3, dt);
    advanceSwelling(world, hold, dt, shotSpeed);
    keepFed(world, hold, dt, 2.7, shotSpeed, nearTop(world, hold, 0.9));
    memory.wince = Math.max(0, memory.wince - dt);
    memory.want = handOf(hold).isUseless() ? 0.9 : memory.wince > 0 ? 0.75 : 0.12;
    organ.beat = stepToward(organ.beat, organ.act === 'fist' ? 1 : 0, dt * 2);
    const stage = advance(world, hold, dt);
    const { act } = organ;
    if (!act) chooseMove(world, hold, dt);
    else if (continueHandMove(world, hold, stage, moodOf(hold))) recover(world, hold, act);
  },

  /** Each knuckle hangs from the one before it. */
  needs: (cell) => (cell % KNUCKLES.length ? cell - 1 : undefined),

  /** What hangs from a broken knuckle falls with it. The last finger to go leaves the palm bare. */
  broke(world, hold, index) {
    for (let i = index + 1; i % KNUCKLES.length; i++) dropCell(world, hold, i);
    const memory = memoryOf<ClutchMemory>(hold);
    const isHoldingFinger = Math.floor(index / KNUCKLES.length) === memory.finger;
    if (!memory.grip || !isHoldingFinger) return;
    drop(world, hold);
    finish(hold, 0.6);
  },

  cancel(_world, hold) {
    memoryOf<ClutchMemory>(hold).did = 0;
  },
};

function chooseMove(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf<ClutchMemory>(hold);
  const mood = moodOf(hold);
  const hand = handOf(hold);
  hand.relax(world.time);
  memory.rest -= dt;
  if (memory.rest > 0) return;
  const move = mood.moves[memory.step % mood.moves.length]!;
  memory.step++;
  if (move !== 'fist' && hand.isUseless()) {
    memory.rest = 0.2;
    return;
  }
  if (!beginHandMove(world, hold, move, mood)) beginHandMove(world, hold, 'tap', mood);
}

/** The move is over. If it grabbed at nothing, the palm falls open. */
function recover(world: World, hold: Hold, move: string): void {
  const memory = memoryOf<ClutchMemory>(hold);
  const { top } = world;
  memory.rest = moodOf(hold).rest * (move === 'fist' ? 1.4 : 1);
  if (top.safeFor <= 0 && move !== 'fist' && move !== 'fence') {
    memory.wince = WINCE;
    if (top.mode === 'rail') addSpin(world, DODGE_SPIN);
  }
  swell(world, hold, 2, nearTop(world, hold, 1));
}
