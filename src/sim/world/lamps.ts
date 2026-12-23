// The lamps in the ground. Roads run toward the next Hold, the ring round a Hold says how ready it is,
// shots light up when a flipper is in reach, and sets fill as you clear them.
import { TAU, clamp } from '../../math/index.ts';
import type { Hold, Lamp, Land, Part, World } from '../../model/index.ts';
import { holdById } from '../holds/index.ts';
import { LAMP_JOBS } from '../layout/index.ts';
import { flipperInReach } from '../table/index.ts';
import { isFree, landById } from './lookup.ts';
import { nextHold, routeTo } from './routes.ts';

/** The way ahead is worked out again after this many ticks, or when something changes it. */
const REPLAN_TICKS = 30;
/** Share of the way a lamp goes each tick to the brightness wanted of it. */
const LAMP_FOLLOW = 0.22;

interface RoadLamps {
  /** Index into ROADS. */
  road: number;
  lamps: { lamp: Lamp; land: Land; along: number }[];
}
interface RingLamps {
  hold: Hold;
  land: Land;
  lamps: { lamp: Lamp; turn: number }[];
}
interface ShotLamps {
  flipper: Part;
  land: Land;
  lamps: { lamp: Lamp; step: number }[];
}
interface SetLamps {
  members: Part[];
  lamps: { lamp: Lamp; index: number }[];
}

/** Every lamp, gathered under the thing that lights it. */
interface LampBoard {
  roads: Map<number, RoadLamps>;
  rings: Map<string, RingLamps>;
  shots: Map<string, ShotLamps>;
  sets: Map<string, SetLamps>;
  /** The next two roads to take, as routeTo gives them. */
  roadsAhead: readonly number[];
  replanIn: number;
}

const boards = new WeakMap<World, LampBoard>();

function boardOf(world: World): LampBoard {
  let board = boards.get(world);
  if (!board) boards.set(world, (board = makeBoard(world)));
  return board;
}

function makeBoard(world: World): LampBoard {
  const board: LampBoard = {
    roads: new Map(),
    rings: new Map(),
    shots: new Map(),
    sets: new Map(),
    roadsAhead: [],
    replanIn: 0,
  };
  world.lamps.forEach((lamp, i) => {
    const job = LAMP_JOBS[i]!;
    const land = landById(world, lamp.land);
    if ('road' in job) {
      gather(board.roads, job.road, { road: job.road }, { lamp, land, along: job.along });
    } else if ('ring' in job) {
      const hold = holdById(world, job.ring)!;
      gather(board.rings, job.ring, { hold, land }, { lamp, turn: job.turn });
    } else if ('shot' in job) {
      const flipper = world.parts.find((part) => part.id === job.shot)!;
      gather(board.shots, job.shot, { flipper, land }, { lamp, step: job.step });
    } else {
      const members = bankMembers(world, job.set);
      gather(board.sets, job.set, { members }, { lamp, index: job.index });
    }
  });
  return board;
}

/** Adds a lamp to the group under `key`, which its first lamp begins. */
function gather<K, G extends object, L>(groups: Map<K, G & { lamps: L[] }>, key: K, group: G, lamp: L): void {
  const known = groups.get(key);
  if (known) known.lamps.push(lamp);
  else groups.set(key, { ...group, lamps: [lamp] });
}

const bankMembers = (world: World, bank: string): Part[] =>
  world.parts.filter((part) => part.bank === bank && (part.kind === 'drop' || part.kind === 'lane'));

/** Works the way ahead out again on the next tick. */
export function replanRoute(world: World): void {
  boardOf(world).replanIn = 0;
}

export function updateLamps(world: World): void {
  const board = boardOf(world);
  if (--board.replanIn <= 0) {
    board.replanIn = REPLAN_TICKS;
    board.roadsAhead = findRoadsAhead(world);
  }
  for (const road of board.roads.values()) lightRoad(road, board.roadsAhead, world.time);
  for (const ring of board.rings.values()) lightRing(ring, world.time);
  const ready = flipperInReach(world);
  for (const shot of board.shots.values()) lightShot(shot, shot.flipper === ready, world.time);
  for (const set of board.sets.values()) lightSet(set, world.time);
}

function findRoadsAhead(world: World): number[] {
  const goal = nextHold(world);
  if (!goal || goal.awake || world.phase !== 'play') return [];
  return routeTo(world, world.currentLand, goal.land).slice(0, 2);
}

function glow(lamp: Lamp, brightness: number): void {
  lamp.on += (clamp(brightness, 0, 1) - lamp.on) * LAMP_FOLLOW;
}

/** A flash once a turn, quick to come and slow to go. */
function flash(turns: number): number {
  const share = turns - Math.floor(turns);
  return share < 0.12 ? share / 0.12 : Math.max(0, 1 - (share - 0.12) / 0.5);
}

/** Flashes run along the road the way you should go, more faintly on the second. */
function lightRoad({ road, lamps }: RoadLamps, ahead: readonly number[], time: number): void {
  const place = ahead.findIndex((step) => step === road || ~step === road);
  if (place >= 0) {
    const way = ahead[place]! < 0 ? -1 : 1;
    const strength = place ? 0.45 : 1;
    for (const { lamp, along } of lamps)
      glow(lamp, 0.12 + 0.88 * flash(time * 1.15 - (way * along) / 470) * strength);
  } else
    for (const { lamp, land, along } of lamps)
      glow(lamp, land.done ? 0.2 + 0.16 * Math.sin(time * 1.3 - along / 160) : 0.04);
}

function lightRing({ hold, land, lamps }: RingLamps, time: number): void {
  const { organ } = hold;
  if (isFree(hold))
    for (const { lamp, turn } of lamps) glow(lamp, 0.3 + 0.25 * Math.sin(time * 1.1 + turn * TAU * 3));
  else if (land.open < 1) for (const { lamp } of lamps) glow(lamp, 0);
  else if (!hold.awake)
    for (const { lamp, turn } of lamps) glow(lamp, 0.1 + 0.6 * flash(time * 0.45 - turn * 2));
  else if (organ.open > 0.35) for (const { lamp } of lamps) glow(lamp, 1);
  else
    for (const { lamp, turn } of lamps) {
      // A wind-up spreads round the ring from the side it faces.
      const fromFacing = Math.abs(((turn - organ.facing / TAU + 1.5) % 1) - 0.5);
      glow(lamp, organ.windUp > 0 && fromFacing < organ.windUp / 2 ? 0.75 : 0.08);
    }
}

function lightShot({ flipper, land, lamps }: ShotLamps, isReady: boolean, time: number): void {
  if (isReady) {
    for (const { lamp, step } of lamps) glow(lamp, 0.35 + 0.65 * flash(time * 3.2 - step * 0.28));
    return;
  }
  const resting = land.done ? 0.16 : 0.07;
  const brightness = flipper.lit > 0.05 ? flipper.lit : resting;
  for (const { lamp } of lamps) glow(lamp, brightness);
}

function lightSet({ members, lamps }: SetLamps, time: number): void {
  let cleared = 0;
  for (const part of members) if (part.state >= 1) cleared++;
  const isFull = cleared === members.length;
  for (const { lamp, index } of lamps)
    glow(lamp, isFull ? flash(time * 4 + index * 0.2) : index < cleared ? 1 : 0.08);
}
