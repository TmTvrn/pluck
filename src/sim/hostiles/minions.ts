// What all minions have in common: being made, being met and being hurt.
import type { Minion, MinionKind, World } from '../../model/index.ts';
import { sweepCircle } from '../holds/index.ts';

/** How big each minion is to touch. */
export const MINION_RADIUS = { mote: 15, burr: 22, lump: 24 } as const;
const MINION_HP = { mote: 1, burr: 1, lump: 2 } as const;
/** What a blow adds to the speed of one that survives it, and to its age: it tires sooner. */
const BLOW_SPEED = 260;
const BLOW_AGE = 0.9;

export function addMinion(
  world: World,
  kind: MinionKind,
  start: Pick<Minion, 'x' | 'y' | 'facing' | 'mode' | 'homeId'>,
): Minion {
  const minion: Minion = {
    id: world.nextId++,
    kind,
    x: start.x,
    y: start.y,
    vx: 0,
    vy: 0,
    facing: start.facing,
    hp: MINION_HP[kind],
    age: 0,
    homeId: start.homeId,
    mode: start.mode,
    flash: 0,
  };
  world.minions.push(minion);
  return minion;
}

export const announce = (world: World, minion: Minion): void => {
  world.events.push({ type: 'minion-out', kind: minion.kind, x: minion.x, y: minion.y });
};

/** First minion a thrown shot meets. */
export function traceMinions(
  world: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): { minion: Minion; t: number; x: number; y: number } | undefined {
  let first: Minion | undefined;
  let least = Infinity;
  for (const minion of world.minions) {
    if (minion.hp <= 0) continue;
    const t = sweepCircle(x0, y0, x1, y1, minion.x, minion.y, radius + MINION_RADIUS[minion.kind]);
    if (t !== undefined && t < least) {
      least = t;
      first = minion;
    }
  }
  return first && { minion: first, t: least, x: x0 + (x1 - x0) * least, y: y0 + (y1 - y0) * least };
}

/** (directionX, directionY) is the way the blow travels; it shoves whatever survives it. */
export function damageMinion(
  world: World,
  minion: Minion,
  amount: number,
  directionX = 0,
  directionY = 0,
): void {
  if (minion.hp <= 0) return;
  const length = Math.hypot(directionX, directionY) || 1;
  minion.vx += (directionX / length) * BLOW_SPEED;
  minion.vy += (directionY / length) * BLOW_SPEED;
  minion.flash = 1;
  if (minion.hp <= amount) {
    crumple(world, minion);
    return;
  }
  minion.hp -= amount;
  minion.age += BLOW_AGE;
  world.events.push({ type: 'minion-hit', kind: minion.kind, x: minion.x, y: minion.y });
}

export function crumple(world: World, minion: Minion): void {
  minion.hp = 0;
  world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
}
