// The whole of it. Everything it ever took hold of you with, and then less and less.
import { TAU, approach, mod, pointAt } from '../../../math/index.ts';
import type { Hold, World } from '../../model/index.ts';
import type { HoldBehaviour, Stage } from './grammar/index.ts';
import {
  advance,
  advanceAim,
  advanceSwelling,
  bearing,
  faceTop,
  finish,
  freeHold,
  isAiming,
  isShed,
  keepFed,
  lob,
  memoryOf,
  nearTop,
  range,
  recallShots,
  say,
  sayAct,
  shedCell,
} from './grammar/index.ts';
import { handOf, mouthDraught, tugTowardEar } from './habits/index.ts';
import type { StillMemory } from './still-body.ts';
import { LET_GO, buildStill, dropKnucklesBeyond, earOf, knuckleBefore, poseStill } from './still-body.ts';
import { beginNextMove, breatheAndBeat, lookAndListen, reachAndHold } from './still-moves.ts';

/** Its phases by number. The last is not a fight. */
const BREATHING = 1;
const REACHING = 2;
const LAST_BREATH = 3;
/** Speed of its crystals in each phase before that. */
const SHOT_SPEED = [215, 215, 210];
/** Radians a second at which its lids, its shell, and its fingers and chambers go round. */
const LID_TURN = 0.2;
const SHELL_TURN = -0.09;
const LIMB_TURN = 0.06;

/** Seconds into its last breath before a touch frees it, before it first holds something out, and before it gives up. */
const TOUCHABLE_AFTER = 1.2;
const OFFER_AFTER = 2.5;
const HOLDING_OUT = 40;
const OFFER_EVERY = 5;
const OFFER_SPEED = 95;

const PHASES: readonly ((world: World, hold: Hold, dt: number, stage: Stage) => void)[] = [
  lookAndListen,
  breatheAndBeat,
  reachAndHold,
];

export const still: HoldBehaviour = {
  hp: 22,
  organ: 84,
  reach: 900,
  phases: [16, 7, 1],
  mend: [12, 10, 0, 0],
  words: {
    wake: 'stay',
    phases: ['keep', 'mine', 'please'],
    free: 'go',
    idle: ['stay', 'keep', 'closer', 'hush', 'no'],
  },

  build: buildStill,
  pose: poseStill,
  tug: tugTowardEar,
  needs: knuckleBefore,

  grip: (hold, point, distance) =>
    hold.organ.beat > 0 && hold.organ.act === 'inhale' ? mouthDraught(hold, point, distance, 0.8, 0.5) : 1,

  drift(_world, hold, dt) {
    const memory = memoryOf<StillMemory>(hold);
    const { organ } = hold;
    const isStunned = organ.stunLeft > 0;
    const isIdle = !hold.awake || isStunned;
    const pace = paceOf(hold);
    memory.lens = mod(memory.lens + LID_TURN * pace * dt, TAU);
    memory.shell = mod(memory.shell + SHELL_TURN * pace * dt, TAU);
    if (!organ.act || organ.phase !== REACHING) memory.turn = mod(memory.turn + LIMB_TURN * pace * dt, TAU);
    if (isIdle) {
      memory.tug = 0;
      organ.beat = approach(organ.beat, 0, 4, dt);
      memory.gape = approach(memory.gape, isStunned ? 0.9 : 0.2, 3, dt);
    }
    if (isIdle || organ.phase < REACHING) handOf(hold).relax(memory.lens * 5);
  },

  think(world, hold, dt) {
    if (hold.organ.phase >= LAST_BREATH) holdOut(world, hold, dt);
    else fight(world, hold, dt);
  },

  /** Given back its own green crystal, it lets go. */
  soothed: (hold) => hold.organ.phase === LAST_BREATH,

  broke(world, hold, index) {
    if (dropKnucklesBeyond(hold, index, world.time) && memoryOf(hold).grip) finish(hold, 0.6);
  },

  /** Each phase it lets go of something, for good. */
  phase(world, hold, phase) {
    for (let past = 1; past <= phase; past++)
      for (const [from, to] of LET_GO[past]!)
        for (let i = from; i < to; i++) if (!isShed(hold.cells[i]!)) shedCell(world, hold, i);
    if (phase !== LAST_BREATH) return;
    const memory = memoryOf<StillMemory>(hold);
    memory.last = 0;
    memory.offer = 0;
    hold.organ.stunLeft = 0;
    recallShots(world, hold);
  },

  cancel(_world, hold) {
    const memory = memoryOf<StillMemory>(hold);
    memory.tug = 0;
    memory.sure = 0;
  },
};

function paceOf({ awake, organ }: Hold): number {
  if (!awake) return 0.2;
  if (organ.stunLeft > 0) return 0.1;
  return organ.phase === LAST_BREATH ? 0.15 : 1;
}

function fight(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf<StillMemory>(hold);
  const { organ } = hold;
  const shotSpeed = SHOT_SPEED[organ.phase]!;
  advanceSwelling(world, hold, dt, shotSpeed);
  keepFed(world, hold, dt, 5, shotSpeed, nearTop(world, hold, 1.1));
  if (advanceAim(world, hold, dt, 1.5)) {
    memory.rest = 1.1;
    memory.quiet = 0.8;
  }
  if (isAiming(hold)) {
    memory.want = 1;
    return;
  }
  const isListening = organ.act === 'prick' || organ.act === 'yank';
  const stage = advance(world, hold, dt, isListening ? earOf(hold) : hold);
  PHASES[organ.phase]!(world, hold, dt, stage);
  if (hold.freedAt !== undefined) return;
  if (memory.quiet > 0) memory.want = Math.max(memory.want, 0.7);
  if (organ.act) return;
  faceTop(world, hold, (organ.phase === BREATHING ? 0.7 : 1.1) * dt);
  memory.rest -= dt;
  if (memory.rest <= 0) beginNextMove(world, hold);
}

/** The last breath. It has nothing left to hold you with, so it holds out what it has.
 * Give it back, touch it, strike it, or only wait: all of them end it. */
function holdOut(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf<StillMemory>(hold);
  const { organ } = hold;
  const { top } = world;
  memory.last += dt;
  memory.want = 1;
  memory.gape = approach(memory.gape, 1, 1, dt);
  hold.pull = approach(hold.pull, 55, 1, dt);
  organ.beat = Math.sin(memory.last * 1.6) * 0.4 * Math.max(0.2, 1 - memory.last / HOLDING_OUT);
  faceTop(world, hold, 0.8 * dt);
  handOf(hold).relax(world.time);
  if (memory.last > OFFER_AFTER) offerInTurn(world, hold, dt);
  const isTouched = memory.last > TOUCHABLE_AFTER && top.mode !== 'down' && range(world, hold) < organ.r + 34;
  if (isTouched || memory.last > HOLDING_OUT) freeHold(world, hold);
}

function offerInTurn(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf<StillMemory>(hold);
  memory.offer -= dt;
  if (memory.offer > 0) return;
  memory.offer = OFFER_EVERY;
  sayAct(world, hold, 'offer', hold);
  const hand = pointAt(hold, bearing(world, hold), hold.organ.r + 16);
  lob(world, hold, hand, 'mend', world.top, OFFER_SPEED);
  say(world, hold, memory.last > 14 ? 'please' : memory.last > 8 ? 'stay' : 'no');
}
