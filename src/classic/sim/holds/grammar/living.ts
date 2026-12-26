// A Hold's life: how it is made, and one tick of it.
import type { Vec } from '../../../../math/index.ts';
import { approach, seededRandom } from '../../../../math/index.ts';
import type { Hold, HoldKind, LandId, Organ, World } from '../../../model/index.ts';
import { cancel } from './acts.ts';
import type { HoldBehaviour } from './behaviour.ts';
import { behaviourOf, setBehaviour } from './behaviour.ts';
import { extentOf } from './body.ts';
import { advanceReloads, mendCells } from './cells.ts';
import { memoryOf, newMemory } from './memory.ts';
import { range } from './senses.ts';
import { say } from './speech.ts';
import { noticeTop } from './waking.ts';

/** Asleep and further off than this it is out of sight, and holds still. */
const OUT_OF_SIGHT = 2200;
/** Seconds after play begins before it does anything. */
const GRACE = 1.2;
/** How open the organ hangs while stunned, and awake with nothing on its mind. */
const STUNNED_OPEN = 0.8;
const IDLE_OPEN = 0.1;
/** With this share of its hp left it is afraid. */
const AFRAID = 0.25;

type HoldPlace = Vec & { id: string; kind: HoldKind; land: LandId };

export function makeHold({ id, kind, land, x, y }: HoldPlace, behaviour: HoldBehaviour, seed: number): Hold {
  const hold: Hold = {
    id,
    kind,
    land,
    x,
    y,
    organ: makeOrgan(behaviour),
    cells: [],
    joints: [],
    pull: 0,
    reach: behaviour.reach,
    aim: undefined,
    awake: false,
    freedAt: undefined,
    random: seededRandom(seed),
    memory: { ...newMemory() },
  };
  setBehaviour(hold, behaviour);
  behaviour.build(hold);
  behaviour.pose(hold, 0);
  memoryOf(hold).extent = extentOf(hold);
  return hold;
}

const makeOrgan = ({ organ: r, hp }: HoldBehaviour): Organ => ({
  r,
  hp,
  maxHp: hp,
  phase: 0,
  facing: Math.PI,
  open: 0,
  stunLeft: 0,
  hurt: 0,
  mood: 'still',
  windUp: 0,
  act: undefined,
  beat: 0,
});

export const holdById = (world: World, id: string): Hold | undefined =>
  world.holds.find((hold) => hold.id === id);

export function updateHold(world: World, hold: Hold, dt: number): void {
  const { organ } = hold;
  const memory = memoryOf(hold);
  const behaviour = behaviourOf(hold);
  organ.hurt = Math.max(0, organ.hurt - dt * 2.5);
  if (hold.freedAt !== undefined) {
    lieOpen(hold, dt);
    return;
  }
  const distance = range(world, hold);
  if (!hold.awake && distance > OUT_OF_SIGHT) return;
  if (world.phase === 'play') noticeTop(world, hold, distance, dt);
  else if (hold.awake && world.phase !== 'freeing') cancel(world, hold);
  organ.stunLeft = Math.max(0, organ.stunLeft - dt);
  memory.quiet = Math.max(0, memory.quiet - dt);
  advanceReloads(world, hold, dt);
  if (hold.awake) mendCells(world, hold, dt);
  act(world, hold, dt);
  // It may have let go of its own accord.
  if (hold.freedAt !== undefined) return;
  behaviour.drift?.(world, hold, dt);
  behaviour.pose(hold, dt);
  memory.extent = extentOf(hold);
  organ.open = approach(organ.open, memory.want, organ.stunLeft > 0 ? 14 : 9, dt);
  organ.mood = moodOf(hold);
  if (hold.awake) mutter(world, hold, dt);
}

/** Freed: everything about it eases to rest. */
function lieOpen(hold: Hold, dt: number): void {
  const { organ } = hold;
  hold.awake = false;
  organ.hp = 0;
  organ.mood = 'free';
  organ.windUp = 0;
  hold.pull = approach(hold.pull, 0, 3, dt);
  organ.open = approach(organ.open, 1, 2, dt);
  organ.beat = approach(organ.beat, 0, 2, dt);
}

function act(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf(hold);
  const isStunned = hold.organ.stunLeft > 0;
  const isPlaying = world.phase === 'play' || world.phase === 'title';
  if (!hold.awake) {
    memory.want = 0;
    hold.pull = approach(hold.pull, 0, 2, dt);
  } else memory.want = isStunned ? STUNNED_OPEN : IDLE_OPEN;
  if (isStunned) hold.pull = approach(hold.pull, 0, 5, dt);
  else if (hold.awake && isPlaying && world.phaseTime > GRACE) behaviourOf(hold).think(world, hold, dt);
}

function moodOf({ awake, organ }: Hold): Organ['mood'] {
  if (!awake) return 'still';
  if (organ.windUp > 0) return 'winding';
  if (organ.hp <= organ.maxHp * AFRAID) return 'afraid';
  return organ.phase > 0 ? 'angry' : 'aware';
}

function mutter(world: World, hold: Hold, dt: number): void {
  const memory = memoryOf(hold);
  memory.idle -= dt;
  if (memory.idle > 0) return;
  memory.idle = 11 + hold.random() * 8;
  const words = behaviourOf(hold).words.idle;
  say(world, hold, words[Math.floor(hold.random() * words.length)]!);
}
