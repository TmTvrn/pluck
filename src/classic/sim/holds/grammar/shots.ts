// What a Hold sends out: crystals, black glass, and rings along the ground.
import type { Vec } from '../../../../math/index.ts';
import { TAU, angleOf, clamp, mod, pointAt, shortestTurn } from '../../../../math/index.ts';
import type { Hold, Power, Shot, World } from '../../../model/index.ts';
import { angleFrom } from './body.ts';

/** `gap` is the seconds between the two of a burst, `spread` the angle between the three of a fan. */
export const GLASS_SHOT = { speed: 430, r: 9, spread: (13 * Math.PI) / 180, gap: 0.17 } as const;
const CRYSTAL_RADIUS = 13;
/** Units a shot flies before it is spent. */
const SHOT_RANGE = 900;
/** With this many shots in the air no Hold adds another. */
const MOST_IN_THE_AIR = 44;
/** A lobbed crystal never leaves more than 55 degrees off straight out, so never back across the Hold. */
const WIDEST_LOB = 0.96;
/** A shot from the organ starts this far off its skin. */
const MUZZLE_GAP = 10;

type NewShot = Pick<Shot, 'x' | 'y' | 'vx' | 'vy' | 'r' | 'life' | 'power' | 'ring'>;

function addShot(world: World, hold: Hold, shot: NewShot): void {
  world.shots.push({
    id: world.nextId++,
    x: shot.x,
    y: shot.y,
    vx: shot.vx,
    vy: shot.vy,
    r: shot.r,
    power: shot.power,
    fromPlayer: false,
    hot: false,
    strength: 1,
    age: 0,
    life: shot.life,
    firedBy: hold.id,
    ring: shot.ring,
  });
}

function countInTheAir(world: World): number {
  let count = 0;
  for (const shot of world.shots) if (!shot.fromPlayer) count++;
  return count;
}

/** One shot, glass if it carries no power. */
export function shoot(
  world: World,
  hold: Hold,
  from: Vec,
  angle: number,
  speed: number,
  power?: Power,
): void {
  if (countInTheAir(world) < MOST_IN_THE_AIR)
    addShot(world, hold, {
      x: from.x,
      y: from.y,
      vx: Math.sin(angle) * speed,
      vy: -Math.cos(angle) * speed,
      r: power ? CRYSTAL_RADIUS : GLASS_SHOT.r,
      life: SHOT_RANGE / speed,
      power,
    });
  world.events.push({ type: 'fire', holdId: hold.id, power, x: from.x, y: from.y, angle });
}

/** Sends a crystal toward `target`, as near as it may. */
export function lob(world: World, hold: Hold, from: Vec, power: Power, target: Vec, speed: number): void {
  const outward = angleFrom(hold, from);
  const toTarget = angleOf(target.x - from.x, target.y - from.y);
  const angle = mod(outward + clamp(shortestTurn(outward, toTarget), -WIDEST_LOB, WIDEST_LOB), TAU);
  shoot(world, hold, from, angle, speed, power);
}

/** Black glass, straight out of the organ. */
export function shootGlass(world: World, hold: Hold, angle: number, speed: number = GLASS_SHOT.speed): void {
  shoot(world, hold, pointAt(hold, angle, hold.organ.r + MUZZLE_GAP), angle, speed);
}

export type Gap = NonNullable<Shot['ring']>['gaps'][number];

/** A ring that widens along the ground from `from` to `max`. */
export function sendRing(
  world: World,
  hold: Hold,
  centre: Vec,
  speed: number,
  max: number,
  gaps: Gap[],
  from = 40,
): void {
  addShot(world, hold, {
    x: centre.x,
    y: centre.y,
    vx: 0,
    vy: 0,
    r: from,
    life: (max - from) / speed + 0.1,
    ring: { speed, max, gaps },
  });
}

/** Spends every shot of this Hold's. They are swept away at the end of the tick, never mid-loop. */
export function recallShots(world: World, hold: Hold): void {
  for (const shot of world.shots) if (!shot.fromPlayer && shot.firedBy === hold.id) shot.life = 0;
}
