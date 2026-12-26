// Aimed black glass: a line that follows you, freezes, and is fired along. It is on `hold.aim` for everyone to see.
import { angleOf, turnToward } from '../../../../math/index.ts';
import type { Aim, Hold, World } from '../../../model/index.ts';
import { sayAct, windUpShare } from './acts.ts';
import { placeAt } from './body.ts';
import { memoryOf } from './memory.ts';
import { LEAD, range } from './senses.ts';
import { GLASS_SHOT, shootGlass } from './shots.ts';

/** It allows for no more of the shot's flight than this. */
const LONGEST_LEAD = 0.85;

/** Takes `seconds` in all, the last `frozenFor` of them with the line fixed. */
export function takeAim(
  world: World,
  hold: Hold,
  pattern: Aim['pattern'],
  seconds: number,
  frozenFor: number,
): void {
  hold.aim = {
    angle: hold.organ.facing,
    elapsed: 0,
    lock: seconds - frozenFor,
    total: seconds,
    pattern,
    from: { x: hold.x, y: hold.y },
  };
  hold.organ.act = 'aim';
  hold.organ.windUp = 0.001;
  memoryOf(hold).windFor = seconds;
  world.events.push({ type: 'aim', holdId: hold.id });
  sayAct(world, hold, 'aim', hold);
}

/** True on the tick it is over, the second of a burst included. */
export function advanceAim(world: World, hold: Hold, dt: number, turnRate: number): boolean {
  const { aim, organ } = hold;
  if (!aim) return continueBurst(world, hold, dt);
  const isFrozen = aim.elapsed >= aim.lock;
  aim.elapsed += dt;
  organ.windUp = windUpShare(aim.elapsed, aim.total);
  if (!isFrozen) {
    organ.facing = turnToward(organ.facing, leadingAngle(world, hold), turnRate * dt);
    aim.angle = organ.facing;
    if (aim.elapsed >= aim.lock) world.events.push({ type: 'lock', holdId: hold.id });
  }
  placeAt(aim.from, hold, aim.angle, organ.r);
  if (aim.elapsed < aim.total) return false;
  letFly(world, hold, aim);
  return aim.pattern !== 'burst';
}

/** Ahead of the top by most of the time the shot will take. */
function leadingAngle(world: World, hold: Hold): number {
  const { top } = world;
  const flight = Math.min(LONGEST_LEAD, Math.max(0, range(world, hold) - hold.organ.r) / GLASS_SHOT.speed);
  return angleOf(top.x + top.vx * flight * LEAD - hold.x, top.y + top.vy * flight * LEAD - hold.y);
}

function letFly(world: World, hold: Hold, aim: Aim): void {
  hold.aim = undefined;
  hold.organ.act = undefined;
  hold.organ.windUp = 0;
  shootGlass(world, hold, aim.angle);
  sayAct(world, hold, 'aim!', aim.from);
  if (aim.pattern === 'spread') {
    shootGlass(world, hold, aim.angle - GLASS_SHOT.spread);
    shootGlass(world, hold, aim.angle + GLASS_SHOT.spread);
  } else if (aim.pattern === 'burst') {
    const memory = memoryOf(hold);
    memory.burst = 1;
    memory.burstIn = GLASS_SHOT.gap;
    memory.burstAt = aim.angle;
  }
}

function continueBurst(world: World, hold: Hold, dt: number): boolean {
  const memory = memoryOf(hold);
  if (memory.burst <= 0) return false;
  memory.burstIn -= dt;
  if (memory.burstIn > 0) return false;
  memory.burst--;
  memory.burstIn = GLASS_SHOT.gap;
  shootGlass(world, hold, memory.burstAt);
  return memory.burst === 0;
}

export const isAiming = (hold: Hold): boolean => hold.aim !== undefined || memoryOf(hold).burst > 0;
