// The eye. The gentle first lesson: it looks, what it looks at fires, you throw it back.
import { TAU, mod } from '../../../math/index.ts';
import type { Aim, Hold, Power, World } from '../../model/index.ts';
import type { HoldBehaviour, HoldMemory } from './grammar/index.ts';
import {
  advanceAim,
  advanceSwelling,
  faceTop,
  isAiming,
  keepFed,
  makeArcCell,
  memoryOf,
  near,
  poseRing,
  powerFrom,
  remember,
  sayAct,
  swell,
  takeAim,
} from './grammar/index.ts';

/** Two rings of slabs, the inner turning one way and the outer the other, in radians a second. */
const THICKNESS = 34;
const RINGS: readonly { r: number; count: number; speed: number; powers: readonly (Power | undefined)[] }[] =
  [
    { r: 118, count: 10, speed: 0.2, powers: ['push', undefined, 'mend', undefined, 'bore'] },
    {
      r: 168,
      count: 14,
      speed: -0.14,
      powers: ['push', undefined, 'split', undefined, 'push', undefined, 'burst'],
    },
  ];

interface Mood {
  /** What it does, one mark a beat. A digit is that many cells at once, a letter is aimed glass (GLASS below), a dot is a rest. */
  phrase: string;
  /** Seconds. */
  beat: number;
  shotSpeed: number;
  /** Radians a second it can turn its gaze. */
  gaze: number;
  aimTime: number;
  /** How open the lid is at rest. */
  lid: number;
  /** It never blinks, for its lid is as good as shut. */
  hides: boolean;
  /** Seconds between the rings turning about. 0: never. */
  turnAbout: number;
}
const MOODS: readonly Mood[] = [
  {
    phrase: '1112',
    beat: 1.3,
    shotSpeed: 200,
    gaze: 1.1,
    aimTime: 1.2,
    lid: 0.85,
    hides: false,
    turnAbout: 0,
  },
  {
    phrase: '1o2.12',
    beat: 1.2,
    shotSpeed: 210,
    gaze: 1.3,
    aimTime: 1.15,
    lid: 0.8,
    hides: false,
    turnAbout: 8,
  },
  {
    phrase: 'b1.w2.',
    beat: 1.1,
    shotSpeed: 215,
    gaze: 1.5,
    aimTime: 1.2,
    lid: 0.12,
    hides: true,
    turnAbout: 6,
  },
];
const GLASS: Record<string, Aim['pattern']> = { o: 'single', b: 'burst', w: 'spread' };
/** Seconds the line stays frozen before the shot. */
const FROZEN = 0.36;
const BLINK = 0.13;

interface LookerMemory extends HoldMemory {
  innerAngle: number;
  outerAngle: number;
  /** Which way the rings turn, 1 or -1, and how far they have come round to it. */
  way: number;
  turning: number;
  turnAboutIn: number;
  /** Seconds to the end of the next blink. */
  blink: number;
  /** Where it is in looking idly from side to side. */
  idling: number;
}

const moodOf = (hold: Hold): Mood => MOODS[hold.organ.phase]!;

export const looker: HoldBehaviour = {
  hp: 5,
  organ: 62,
  reach: 640,
  phases: [3, 1],
  mend: [0, 18, 14],
  words: { wake: 'look', phases: ['closer', 'stay'], free: 'oh', idle: ['look', 'stay'] },

  build(hold) {
    remember<LookerMemory>(hold, {
      innerAngle: 0,
      outerAngle: 0,
      way: 1,
      turning: 1,
      turnAboutIn: 8,
      blink: 3,
      idling: 0,
    });
    RINGS.forEach(({ r, count, powers }, group) => {
      const shape = { group, r, thickness: THICKNESS, halfAngle: Math.PI / count - 0.03, hp: 2 };
      for (let index = 0; index < count; index++)
        hold.cells.push(makeArcCell(hold, { ...shape, index, power: powerFrom(powers, index) }));
    });
  },

  pose(hold) {
    const { innerAngle, outerAngle } = memoryOf<LookerMemory>(hold);
    const [inner, outer] = RINGS;
    poseRing(hold, 0, inner!.count, innerAngle);
    poseRing(hold, inner!.count, outer!.count, outerAngle);
  },

  drift(_world, hold, dt) {
    const memory = memoryOf<LookerMemory>(hold);
    const { organ } = hold;
    const [inner, outer] = RINGS;
    const pace = (hold.awake ? 1 + organ.phase * 0.18 : 0.35) * (organ.stunLeft > 0 ? 0.1 : 1);
    memory.turning += (memory.way - memory.turning) * Math.min(1, dt * 3);
    memory.innerAngle = mod(memory.innerAngle + inner!.speed * memory.turning * pace * dt, TAU);
    memory.outerAngle = mod(memory.outerAngle + outer!.speed * memory.turning * pace * dt, TAU);
    if (hold.awake) return;
    memory.idling += 0.004;
    organ.facing = mod(organ.facing + Math.sin(memory.idling) * 0.2 * dt, TAU);
  },

  think(world, hold, dt) {
    const memory = memoryOf<LookerMemory>(hold);
    const mood = moodOf(hold);
    hold.pull = 70;
    advanceSwelling(world, hold, dt, mood.shotSpeed);
    if (!isAiming(hold)) faceTop(world, hold, mood.gaze * dt);
    moveLid(hold, mood, dt);
    keepFed(world, hold, dt, 5, mood.shotSpeed, near(hold, hold.organ.facing, 1));
    if (advanceAim(world, hold, dt, mood.gaze * 1.35)) {
      memory.quiet = 0.9;
      memory.rest = mood.beat;
    }
    if (isAiming(hold)) return;
    turnRingsAbout(hold, mood, dt);
    memory.rest -= dt;
    if (memory.rest <= 0) playNextMark(world, hold, mood);
  },

  /** Knock, and it looks sooner: straight on to the next glass in its phrase. */
  shut(_world, hold) {
    if (hold.aim) return;
    const memory = memoryOf(hold);
    const { phrase } = moodOf(hold);
    memory.rest = Math.min(memory.rest, 0.35);
    for (let ahead = 0; ahead < phrase.length; ahead++) {
      if (!GLASS[phrase[(memory.step + ahead) % phrase.length]!]) continue;
      memory.step += ahead;
      return;
    }
  },
};

/** Wide while it does something, a blink now and then, and in its last mood shut unless it means it. */
function moveLid(hold: Hold, mood: Mood, dt: number): void {
  const memory = memoryOf<LookerMemory>(hold);
  memory.blink -= dt;
  if (memory.blink < 0) memory.blink = 2.5 + hold.random() * 3;
  const isBusy = hold.organ.windUp > 0 || memory.burst > 0 || memory.quiet > 0;
  const isBlinking = memory.blink < BLINK && !mood.hides;
  memory.want = isBusy ? 1 : mood.lid * (isBlinking ? 0 : 1);
}

function turnRingsAbout(hold: Hold, mood: Mood, dt: number): void {
  if (!mood.turnAbout) return;
  const memory = memoryOf<LookerMemory>(hold);
  memory.turnAboutIn -= dt;
  if (memory.turnAboutIn > 0) return;
  memory.turnAboutIn = mood.turnAbout;
  memory.way = -memory.way;
}

function playNextMark(world: World, hold: Hold, mood: Mood): void {
  const memory = memoryOf(hold);
  const mark = mood.phrase[memory.step % mood.phrase.length]!;
  memory.step++;
  memory.rest = mood.beat;
  const pattern = GLASS[mark];
  if (pattern) takeAim(world, hold, pattern, mood.aimTime, FROZEN);
  else if (mark !== '.') swellTogether(world, hold, Number(mark));
}

/** More than one at once is a glare: it opens wide for it. With no cells to swell it tries again in a moment. */
function swellTogether(world: World, hold: Hold, count: number): void {
  const memory = memoryOf(hold);
  if (count > 1) {
    sayAct(world, hold, 'glare', hold);
    memory.quiet = 1.2;
  }
  if (swell(world, hold, count, near(hold, hold.organ.facing, 0.55 + count * 0.15))) return;
  memory.rest = 0.08;
  memory.step--;
}
