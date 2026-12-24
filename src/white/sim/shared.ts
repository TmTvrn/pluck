// Small things every part of the simulation needs.
import type { GameEvent, Shot, World } from '../model/index.ts';
import { FIGHT } from './tuning.ts';

export function tell(
  world: World,
  type: GameEvent['type'],
  x: number,
  y: number,
  more: Partial<GameEvent> = {},
): void {
  world.events.push({ type, x, y, ...more });
}

/** 0..1, the same every time the game is played the same way. */
export function chance(world: World): number {
  world.seed = (Math.imul(world.seed, 1664525) + 1013904223) >>> 0;
  return world.seed / 2 ** 32;
}

const SIZES: Record<Shot['kind'], number> = { bolt: 9, thrown: 13, chip: 7, pellet: 13, mote: 17, comet: 44 };

export function fire(
  world: World,
  kind: Shot['kind'],
  x: number,
  y: number,
  angle: number,
  speed: number,
): Shot {
  const vx = Math.cos(angle) * speed;
  const vy = Math.sin(angle) * speed;
  const shot: Shot = { id: world.nextId++, kind, x, y, vx, vy, r: SIZES[kind], life: 1, age: 0 };
  world.shots.push(shot);
  return shot;
}

/** What hurts you, and what you can catch. */
export const isTheirs = ({ kind }: Shot): boolean => kind === 'pellet' || kind === 'mote' || kind === 'comet';

/** One more good thing in a row. */
export function addToChain(world: World): void {
  world.chain++;
  world.chainLeft = FIGHT.chainLasts;
}
