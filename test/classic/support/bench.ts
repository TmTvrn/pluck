// A quiet table for tests: Holds that stand still, only the rails and parts a test asks for.
import assert from 'node:assert/strict';
import { TAU, seededRandom } from '../../../src/math/index.ts';
import type {
  GameEvent,
  Rail,
  Intent,
  Part,
  PartKind,
  Power,
  Shot,
  World,
} from '../../../src/classic/model/index.ts';
import { makeHolds } from '../../../src/classic/sim/holds/index.ts';
import { updatePowers, updateThrown } from '../../../src/classic/sim/powers/index.ts';
import { updateParts } from '../../../src/classic/sim/table/index.ts';
import { updateTop } from '../../../src/classic/sim/movement/index.ts';
import { makeTop } from '../../../src/classic/sim/top/index.ts';
export const DT = 1 / 120;

/** Which way the keys push: up, down, left and right, and between. */
export const K = Math.SQRT1_2;
export const U = { x: 0, y: -1 };
export const D = { x: 0, y: 1 };
export const L = { x: -1, y: 0 };
export const R = { x: 1, y: 0 };
export const NONE = { x: 0, y: 0 };
export const UR = { x: K, y: -K };
export const DR = { x: K, y: K };
export const DL = { x: -K, y: K };
export const UL = { x: -K, y: -K };

export const idle: Intent = { x: 0, y: 0, field: false, surge: false, wear: false };

const circle = (id: string, x: number, y: number, r: number, lane: number, holdId?: string): Rail => ({
  id,
  x,
  y,
  r,
  lane,
  land: 'suede',
  ...(holdId ? { holdId } : {}),
});

/** looker: two rails. still: three. left and right: two that touch. coil: a spiral with a ring outside it. arc: an open rail. */
export const RAILS: Rail[] = [
  circle('looker:0', 0, 0, 250, 0, 'looker'),
  circle('looker:1', 0, 0, 322, 1, 'looker'),
  circle('still:0', 0, -2750, 360, 0, 'still'),
  circle('still:1', 0, -2750, 440, 1, 'still'),
  circle('still:2', 0, -2750, 520, 2, 'still'),
  circle('left:0', 5000, 5000, 230, 0, 'left'),
  circle('left:1', 5000, 5000, 300, 1, 'left'),
  circle('right:0', 5600, 5000, 230, 0, 'right'),
  circle('right:1', 5600, 5000, 300, 1, 'right'),
  { ...circle('coil:0', 9000, 0, 330, 0, 'coil'), spiral: { inner: 118, turns: 1.5, from: Math.PI } },
  circle('coil:1', 9000, 0, 400, 1, 'coil'),
  { ...circle('arc', 9000, 3000, 400, 0), spiral: { inner: 400, turns: 0.25, from: -TAU / 8 } },
];

/** A world with the top on one of those rails, and nothing else going on. */
export function bench(railId = 'looker:1', degrees = 0): World {
  const rails = RAILS.map((rail) => ({ ...rail }));
  const start = rails.find(({ id }) => id === railId);
  assert.ok(start, railId);
  const holds = makeHolds();
  for (const hold of holds) hold.pull = 0;
  return {
    phase: 'play',
    time: 1,
    phaseTime: 1,
    top: makeTop(start, (degrees * TAU) / 360),
    holds,
    rails,
    shots: [],
    minions: [],
    parts: [],
    lamps: [],
    lands: [],
    currentLand: 'suede',
    checkpoint: railId,
    score: 0,
    combo: 0,
    noise: { x: 0, y: 0, loud: 0, at: -9 },
    events: [],
    nextId: 1,
    random: seededRandom(7),
  };
}

/** Plays on for some seconds. What is pressed stays down, but a surge or a wear is only for the first tick. */
export function run(
  world: World,
  seconds: number,
  pressed: Partial<Intent> = {},
  eachTick?: () => void,
): GameEvent[] {
  const from = world.events.length;
  let intent = { ...idle, ...pressed };
  for (let n = Math.round(seconds / DT); n > 0; n--) {
    world.time += DT;
    updateParts(world, DT);
    updateTop(world, DT, intent);
    updatePowers(world, DT, intent);
    updateThrown(world, DT);
    intent = { ...intent, surge: false, wear: false };
    eachTick?.();
  }
  return world.events.slice(from);
}

export const has = (events: GameEvent[], type: GameEvent['type']): boolean =>
  events.some((event) => event.type === type);

/** Puts the top in the open, at a place and speed. */
export function open(world: World, x: number, y: number, vx: number, vy: number): World {
  world.top = makeTop({ id: 'x', x, y: y + 1, r: 1, lane: 0, land: 'suede' }, 0);
  Object.assign(world.top, { mode: 'free', railId: undefined, x, y, vx, vy });
  return world;
}

let partsMade = 0;
export function part(kind: PartKind, x: number, y: number, r: number, more: Partial<Part> = {}): Part {
  return {
    id: `${kind}${partsMade++}`,
    kind,
    land: 'suede',
    x,
    y,
    r,
    x2: x,
    y2: y,
    angle: 0,
    lit: 0,
    hitAt: -9,
    state: 0,
    ...more,
  };
}

export function shot(world: World, x: number, y: number, vx: number, vy: number, power?: Power): Shot {
  const added: Shot = {
    id: world.nextId++,
    x,
    y,
    vx,
    vy,
    r: 9,
    ...(power ? { power } : {}),
    fromPlayer: false,
    hot: false,
    strength: 1,
    age: 0,
    life: 9,
  };
  world.shots.push(added);
  return added;
}
