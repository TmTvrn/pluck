// What a hand can do to you: tap, sweep, fence you in and pinch, reach and throw, or make a fist.
import type { Vec } from '../../../../math/index.ts';
import { TAU, clamp, mod, pointAt, shortestTurn } from '../../../../math/index.ts';
import type { Hold, World } from '../../../model/index.ts';
import { grabTimeLeft, strikeTop } from '../../top/index.ts';
import type { Gap, HoldMemory, Stage } from '../grammar/index.ts';
import {
  DAMAGE,
  angleFrom,
  bearing,
  begin,
  carry,
  finish,
  fling,
  memoryOf,
  predictTop,
  range,
  say,
  sayAct,
  seize,
  sendRing,
  swell,
} from '../grammar/index.ts';
import type { Hand } from './hand.ts';
import { handOf } from './hand.ts';
import { towardSpringy } from './springy.ts';

/** A pinch only ever follows a fence. */
export type OpeningMove = 'tap' | 'sweep' | 'fence' | 'reach' | 'fist';
type HandMove = OpeningMove | 'pinch';

/** Seconds each wind-up lasts, and which moves have a second half. */
export interface HandTempo {
  tap: number;
  sweep: number;
  fence: number;
  reach: number;
  fist: number;
  /** A second tap follows the first. */
  tapsTwice: boolean;
  /** The fence closes. */
  pinches: boolean;
}

export interface HandMemory extends HoldMemory {
  /** The finger in use, and the other one if the move takes two. */
  finger: number;
  otherFinger: number;
  /** The angle a sweep or fence is laid round, and which way a sweep goes. */
  aimAngle: number;
  dir: number;
  /** Where a tap or a reach comes down. */
  targetX: number;
  targetY: number;
  /** 1 once the first of two taps is done. */
  did: number;
}

export const newHandMemory = (hold: Hold): Omit<HandMemory, keyof HoldMemory> => ({
  finger: 0,
  otherFinger: -1,
  aimAngle: 0,
  dir: 1,
  targetX: hold.x,
  targetY: hold.y,
  did: 0,
});

/** Sweeps and fences follow the top out to here. */
const FURTHEST = 372;
const TAP_SHOVE = 260;
const SWEEP_SHOVE = 340;
/** Seconds a sweep takes to cross, and to be over. */
const SWEEP_TIME = 1.5;
const SWEEP_END = 1.6;
const FENCE_TIME = 1.7;
const PINCH_WINDUP = 0.6;
const GRAB_TIME = 1.25;
const THROW_SPEED = 920;

/** Begins a move if there are fingers for it. */
export function beginHandMove(world: World, hold: Hold, move: OpeningMove, tempo: HandTempo): boolean {
  if (move === 'fist') {
    begin(world, hold, 'fist', tempo.fist);
    return true;
  }
  const memory = memoryOf<HandMemory>(hold);
  const usable = handOf(hold).usable(world.top);
  if (!usable.length) return false;
  memory.finger = usable[0]!;
  memory.otherFinger = -1;
  memory.did = 0;
  if (move === 'fence' && !chooseFence(world, hold, usable)) return false;
  if (move === 'sweep') memory.dir = Math.sign(world.top.orbit) || (hold.random() < 0.5 ? 1 : -1);
  begin(world, hold, move, tempo[move]);
  return true;
}

/** The nearest finger on either side of the top. */
function chooseFence(world: World, hold: Hold, usable: readonly number[]): boolean {
  const memory = memoryOf<HandMemory>(hold);
  const hand = handOf(hold);
  const toTop = bearing(world, hold);
  const isLeft = (finger: number): boolean => shortestTurn(toTop, angleFrom(hold, hand.socket(finger))) < 0;
  const left = usable.find(isLeft);
  const right = usable.find((finger) => !isLeft(finger));
  if (left === undefined || right === undefined) return false;
  memory.finger = left;
  memory.otherFinger = right;
  memory.aimAngle = toTop;
  return true;
}

/** One tick of a hand in the middle of a move. */
interface Turn {
  world: World;
  hold: Hold;
  hand: Hand;
  memory: HandMemory;
  tempo: HandTempo;
  stage: Stage;
  isWinding: boolean;
}

/** Each gives true on the tick it is over. */
const MOVES: Record<HandMove, (turn: Turn) => boolean> = { tap, sweep, fence, pinch, reach, fist };

/** Moves the hand on through whatever it is doing. True on the tick a move is over. */
export function continueHandMove(world: World, hold: Hold, stage: Stage, tempo: HandTempo): boolean {
  return MOVES[hold.organ.act as HandMove]({
    world,
    hold,
    hand: handOf(hold),
    memory: memoryOf<HandMemory>(hold),
    tempo,
    stage,
    isWinding: stage === 'winding',
  });
}

function end({ hold }: Turn): true {
  finish(hold, 0);
  return true;
}

/** Follows the top with the place the finger will come down on, until it is too late to change its mind. */
function trackTop({ world, hold, memory }: Turn, until: number, seconds: number): void {
  if (hold.organ.windUp >= until) return;
  const { x, y } = predictTop(world, seconds);
  memory.targetX = x;
  memory.targetY = y;
}

const target = ({ memory }: Turn): Vec => ({ x: memory.targetX, y: memory.targetY });

/** Hurts the top if the finger is on it. */
function strike({ world, hold, hand }: Turn, finger: number, shoveX = 0, shoveY = 0): void {
  if (!hand.isTouching(finger, world.top) || world.top.surgeLeft > 0) return;
  strikeTop(world, DAMAGE.blow, hold.kind, shoveX, shoveY);
}

/** It rears back, curled, over where you are going to be, and comes down. */
function tap(turn: Turn): boolean {
  const { world, hold, hand, memory, tempo } = turn;
  const finger = memory.finger;
  hand.relax(world.time, finger);
  if (!hand.canUse(finger) && !memory.grip) return end(turn);
  if (turn.isWinding) {
    trackTop(turn, 0.62, 0.45);
    hand.layOn(finger, target(turn), 7, 0.55, 0.62);
    return false;
  }
  hand.layOn(finger, target(turn), 24, 0, 1.02);
  if (memory.actTime < 0.34) {
    const outward = angleFrom(hold, target(turn));
    strike(turn, finger, Math.sin(outward) * TAP_SHOVE, -Math.cos(outward) * TAP_SHOVE);
  }
  if (memory.actTime < 0.62) return false;
  end(turn);
  const next = tempo.tapsTwice && !memory.did ? hand.usable(world.top).find((f) => f !== finger) : undefined;
  if (next === undefined) {
    memory.did = 0;
    return true;
  }
  memory.finger = next;
  memory.did = 1;
  begin(world, hold, 'tap', tempo.tap * 0.7);
  return false;
}

/** One finger laid out straight, and drawn across in front of you. */
function sweep(turn: Turn): boolean {
  const { world, hold, hand, memory, isWinding } = turn;
  const finger = memory.finger;
  hand.relax(world.time, finger);
  if (!hand.canUse(finger) && !memory.grip) return end(turn);
  if (isWinding && hold.organ.windUp < 0.6) memory.aimAngle = angleFrom(hold, predictTop(world, 0.5));
  const t = isWinding ? 0 : clamp(memory.actTime / SWEEP_TIME, 0, 1);
  const angle = memory.aimAngle + memory.dir * (-0.8 + 1.6 * t * t * (3 - 2 * t));
  const place = pointAt(hold, angle, Math.min(range(world, hold), FURTHEST));
  hand.layOn(finger, place, isWinding ? 6 : 16, 0.12 * memory.dir, isWinding ? 0.85 : 1);
  if (isWinding) return false;
  const along = bearing(world, hold) + memory.dir * 0.9;
  strike(turn, finger, Math.sin(along) * SWEEP_SHOVE, -Math.cos(along) * SWEEP_SHOVE);
  return memory.actTime >= SWEEP_END && end(turn);
}

/** Lays the two fingers either side of you, `apart` from the middle. */
function layFence({ world, hold, hand, memory }: Turn, apart: number, rate: number): void {
  const distance = Math.min(range(world, hold), FURTHEST);
  hand.layOn(memory.finger, pointAt(hold, memory.aimAngle - apart, distance), rate, -0.12);
  hand.layOn(memory.otherFinger, pointAt(hold, memory.aimAngle + apart, distance), rate, 0.12);
}

const hasLostFence = ({ hand, memory }: Turn): boolean =>
  !hand.canUse(memory.finger) || !hand.canUse(memory.otherFinger);

/** A finger comes down on each side of you, and each swells one of its crystals. */
function fence(turn: Turn): boolean {
  const { world, hold, hand, memory, isWinding } = turn;
  hand.relax(world.time, memory.finger, memory.otherFinger);
  if (hasLostFence(turn)) return end(turn);
  if (turn.stage === 'go')
    for (const finger of [memory.finger, memory.otherFinger])
      swell(world, hold, 1, (cell) => (cell.group === hand.groupOf(finger) ? 0 : 99));
  layFence(turn, isWinding ? 0.95 - 0.3 * hold.organ.windUp : 0.5, 7);
  if (isWinding || memory.actTime < FENCE_TIME) return false;
  end(turn);
  const isInside = Math.abs(shortestTurn(memory.aimAngle, bearing(world, hold))) < 0.6;
  if (!turn.tempo.pinches || !isInside) return true;
  begin(world, hold, 'pinch', PINCH_WINDUP);
  return false;
}

/** The fence trembles, and closes. */
function pinch(turn: Turn): boolean {
  const { world, hold, hand, memory, isWinding } = turn;
  hand.relax(world.time, memory.finger, memory.otherFinger);
  if (hasLostFence(turn)) return end(turn);
  if (!isWinding && memory.actTime < 0.4) {
    strike(turn, memory.finger);
    strike(turn, memory.otherFinger);
  }
  const { windUp } = hold.organ;
  if (isWinding) layFence(turn, 0.5 + 0.12 * Math.sin(windUp * 40) * windUp, 20);
  else layFence(turn, 0.12, 13);
  return !isWinding && memory.actTime >= 0.6 && end(turn);
}

/** Comes down open, and if it finds you closes on you. */
function reach(turn: Turn): boolean {
  const { world, hold, hand, memory } = turn;
  const { top } = world;
  const finger = memory.finger;
  hand.relax(world.time, finger);
  if (!hand.canUse(finger) && !memory.grip) return end(turn);
  if (turn.isWinding) {
    trackTop(turn, 0.64, 0.5);
    hand.layOn(finger, target(turn), 6, 0.3, 0.6 + 0.1 * Math.sin(hold.organ.windUp * 30));
    return false;
  }
  if (memory.grip) return drawBackAndThrow(turn);
  hand.layOn(finger, target(turn), 17, 0.06, 1.04);
  const hasYou = memory.actTime < 0.5 && top.surgeLeft <= 0 && hand.isTouching(finger, top);
  if (hasYou && seize(world, hold, GRAB_TIME)) {
    strikeTop(world, DAMAGE.fling, hold.kind);
    memory.actTime = 0.001;
    say(world, hold, 'keep');
    sayAct(world, hold, 'fling', top);
    return false;
  }
  return memory.actTime > 0.75 && end(turn);
}

/** It has you: a slow draw back, then the throw. */
function drawBackAndThrow(turn: Turn): boolean {
  const { world, hold, hand, memory } = turn;
  const { top } = world;
  const finger = memory.finger;
  const tip = hand.tip(finger);
  const drawn = Math.min(1, memory.actTime / 0.8);
  hand.want(finger, -0.5 * drawn, 0.3 + 0.5 * drawn, 0.9 - 0.2 * drawn, 8);
  if (!carry(world, hold, tip.x, tip.y)) return end(turn);
  if (grabTimeLeft(world) > 0 && hand.canUse(finger)) return false;
  const angle = towardSpringy(world, top, bearing(world, hold), ['bumper', 'sling'], 800, 1.25);
  hand.want(finger, 0.2, 0, 1.3, 26);
  fling(world, hold, angle, THROW_SPEED);
  sayAct(world, hold, 'fling!', top);
  return end(turn);
}

/** Every finger spreads and the palm lies open; then they snap shut, and a ring runs out between them. */
function fist(turn: Turn): boolean {
  const { world, hold, hand, memory } = turn;
  const { windUp } = hold.organ;
  if (turn.isWinding) {
    const stretch = 1.02 + 0.03 * Math.sin(windUp * 50) * windUp;
    for (let f = 0; f < hand.count; f++) hand.want(f, 0, -0.12, stretch, 6);
    memory.want = 1;
    return false;
  }
  for (let f = 0; f < hand.count; f++) hand.want(f, 0.25, 1.15, 0.6, 20);
  memory.want = memory.actTime < 0.5 ? 0.6 : 0.1;
  if (turn.stage === 'go') sendRing(world, hold, hold, 225, 480, gapsBetweenFingers(hand), 150);
  return memory.actTime >= 1 && end(turn);
}

const gapsBetweenFingers = (hand: Hand): Gap[] =>
  Array.from({ length: hand.count }, (_, finger) => ({
    angle: mod(hand.angleOf(finger) + Math.PI / hand.count, TAU),
    halfAngle: 0.27,
  }));
