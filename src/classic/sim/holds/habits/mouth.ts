// A mouth between two jaws that breathes in, swallows, and blows. The Gulper's habit, and the Still's.
import type { Vec } from '../../../../math/index.ts';
import { mod, pointAt, shortestTurn } from '../../../../math/index.ts';
import type { Hold, Power, World } from '../../../model/index.ts';
import { grabTimeLeft, strikeTop } from '../../top/index.ts';
import type { HoldMemory } from '../grammar/index.ts';
import {
  DAMAGE,
  angleFrom,
  carry,
  damageOrgan,
  fling,
  memoryOf,
  shoot,
  stunOrgan,
} from '../grammar/index.ts';

export interface MouthMemory extends HoldMemory {
  /** 0 shut, 1 open wide. */
  gape: number;
  /** 0..1: how full its gullet is. */
  full: number;
  /** Waves blown so far, the lane the crystal began in, and which way it walks. */
  blown: number;
  lane: number;
  walk: number;
}

/** How far each jaw slides back from the middle, opened wide. */
export const GAPE_ANGLE = 1.05;
/** A mouth breathes in fully this long after it begins. */
export const INHALE_RISE = 0.5;

/** A blow is this many lanes across a fan this wide. */
const LANES = 6;
const FAN = 1.7;
const GLASS_SPEED = 290;
const CRYSTAL_SPEED = GLASS_SPEED * 0.85;
const BLOWN: readonly Power[] = ['push', 'burst', 'push', 'bore'];
/** Its own shots must be this old before it can swallow them. */
const OWN_SHOT_AGE = 0.7;

export const newMouth = (): Omit<MouthMemory, keyof HoldMemory> => ({
  gape: 0,
  full: 0,
  blown: 0,
  lane: 0,
  walk: 1,
});

/** How far the jaws stand from the middle now. */
export const jawOpening = (hold: Hold): number => memoryOf<MouthMemory>(hold).gape * GAPE_ANGLE;

/** Where along a jaw something sits: `share` 0 at the front edge, 1 at the hinge behind. */
export function jawAngle(hold: Hold, side: 1 | -1, share: number): number {
  const opening = jawOpening(hold);
  return hold.organ.facing + side * (opening + share * (Math.PI - opening));
}

/** Its pull is strongest straight in front. Elsewhere only this share of it is felt. */
export function mouthDraught(
  hold: Hold,
  point: Vec,
  distance: number,
  toTheSide: number,
  behind: number,
): number {
  const off = Math.abs(shortestTurn(hold.organ.facing, angleFrom(hold, point)));
  if (distance < 60) return 1;
  if (off < 0.7) return 1.15;
  return off < 1.6 ? toTheSide : behind;
}

/** Anything small that reaches the open throat goes down. What it was decides how that feels. */
export function swallow(world: World, hold: Hold): void {
  swallowShots(world, hold);
  if (hold.freedAt === undefined && hold.organ.act) swallowMinions(world, hold);
}

function fill(hold: Hold, amount: number): void {
  const memory = memoryOf<MouthMemory>(hold);
  memory.full = Math.min(1, memory.full + amount);
}

function swallowShots(world: World, hold: Hold): void {
  const { organ } = hold;
  for (const shot of world.shots) {
    if (shot.ring || shot.life <= 0 || shot.age >= shot.life) continue;
    if (!shot.fromPlayer && shot.age < OWN_SHOT_AGE) continue;
    if (Math.hypot(shot.x - hold.x, shot.y - hold.y) > organ.r + shot.r + 16) continue;
    shot.life = 0;
    fill(hold, 0.2);
    if (!shot.fromPlayer) continue;
    if (shot.power === 'mend') {
      stunOrgan(world, hold, shot.hot ? 2.8 : 2);
      return;
    }
    const isBurst = shot.power === 'burst';
    damageOrgan(world, hold, (isBurst ? 3 : 1) + (shot.hot ? 1 : 0), shot.x, shot.y);
    if (isBurst) {
      world.events.push({ type: 'blast', x: shot.x, y: shot.y, r: 90 });
      stunOrgan(world, hold, 1.4);
    }
    // Freed or stunned, it breathes in no more.
    if (hold.freedAt !== undefined || !organ.act) return;
  }
}

function swallowMinions(world: World, hold: Hold): void {
  for (const minion of world.minions) {
    if (minion.hp <= 0 || minion.mode === 'docked') continue;
    if (Math.hypot(minion.x - hold.x, minion.y - hold.y) >= hold.organ.r + 26) continue;
    minion.hp = 0;
    world.events.push({ type: 'minion-die', kind: minion.kind, x: minion.x, y: minion.y });
    fill(hold, 0.3);
    if (minion.kind === 'mote') continue;
    damageOrgan(world, hold, 1, minion.x, minion.y);
    if (hold.freedAt !== undefined) return;
  }
}

/** Holds the top `depth` from its middle until time is up, then spits it out. True once that is over. */
export function chew(
  world: World,
  hold: Hold,
  depth: number,
  spitAngle: () => number,
  speed: number,
): boolean {
  const lips = pointAt(hold, hold.organ.facing, depth);
  if (carry(world, hold, lips.x, lips.y) && grabTimeLeft(world) > 0) return false;
  if (memoryOf(hold).grip) {
    strikeTop(world, DAMAGE.swallow, hold.kind);
    fling(world, hold, spitAngle(), speed);
  }
  return true;
}

/** Draws its breath for a new blow: where the crystal's lane begins, and which way it will walk. */
export function beginGale(hold: Hold): void {
  const memory = memoryOf<MouthMemory>(hold);
  memory.blown = 0;
  memory.lane = Math.floor(hold.random() * LANES);
  memory.walk = hold.random() < 0.5 ? 1 : -1;
}

/** Sends the waves of a blow as their time comes, `apart` seconds between them. */
export function blowGale(world: World, hold: Hold, waves: number, apart: number): void {
  const memory = memoryOf<MouthMemory>(hold);
  if (memory.blown < waves && memory.actTime >= memory.blown * apart) blowWave(world, hold, memory.blown++);
}

/** One lane carries a crystal, the two beside it are empty, the rest are glass. The crystal's lane walks from wave to wave. */
function blowWave(world: World, hold: Hold, wave: number): void {
  const { lane, walk, step } = memoryOf<MouthMemory>(hold);
  const crystalLane = mod(Math.round(lane + wave * walk), LANES);
  for (let i = 0; i < LANES; i++) {
    const fromCrystal = Math.abs(i - crystalLane);
    if (fromCrystal === 1) continue;
    const angle = hold.organ.facing + ((i - (LANES - 1) / 2) * FAN) / (LANES - 1);
    const lips = pointAt(hold, angle, hold.organ.r + 14);
    if (fromCrystal) shoot(world, hold, lips, angle, GLASS_SPEED);
    else shoot(world, hold, lips, angle, CRYSTAL_SPEED, BLOWN[(step + wave) % BLOWN.length]!);
  }
}
