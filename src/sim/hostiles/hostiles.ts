// Everything in the air and on the ground that is not yours, one tick at a time.
import type { Minion, MinionKind, World } from '../../model/index.ts';
import { DAMAGE } from '../holds/index.ts';
import { addSpin, isPiercing, makeNoise, strikeTop } from '../top/index.ts';
import { moveBurr, sendBurrs } from './burrs.ts';
import { moveRing } from './ground-rings.ts';
import { moveLump, sendLumps } from './lumps.ts';
import { MINION_RADIUS, crumple, damageMinion } from './minions.ts';
import { moveMote, sendMotes } from './motes.ts';
import { moveShot } from './shots.ts';
import { TOP_HIT_RADIUS } from './touching-top.ts';

/** A top thrown faster than this breaks what it meets, a little before it would be hurt itself. */
const RAMMING_SPEED = 640;
const RAMMING_MARGIN = 4;
const RAMMING_SPIN = 0.04;
/** Speed a minion adds to the top it strikes. */
const MINION_SHOVE = 180;

const MOVES: Record<MinionKind, (world: World, minion: Minion, dt: number) => void> = {
  mote: moveMote,
  burr: moveBurr,
  lump: moveLump,
};

export function updateHostiles(world: World, dt: number): void {
  for (const shot of world.shots) {
    if (shot.fromPlayer) continue;
    if (shot.ring) moveRing(world, shot, shot.ring, dt);
    else moveShot(world, shot, dt);
  }
  if (world.phase === 'play') {
    sendMotes(world, dt);
    sendBurrs(world, dt);
  }
  sendLumps(world, dt);
  for (const minion of world.minions) if (minion.hp > 0) moveMinion(world, minion, dt);
  sweepAway(world);
}

/** Replaces a list only when something in it is over. */
function sweepAway(world: World): void {
  if (world.shots.some((shot) => shot.age >= shot.life))
    world.shots = world.shots.filter((shot) => shot.age < shot.life);
  if (world.minions.some((minion) => minion.hp <= 0))
    world.minions = world.minions.filter((minion) => minion.hp > 0);
}

function moveMinion(world: World, minion: Minion, dt: number): void {
  minion.age += dt;
  minion.flash = Math.max(0, minion.flash - dt * 5);
  MOVES[minion.kind](world, minion, dt);
  if (minion.hp > 0 && minion.mode !== 'docked' && world.phase === 'play') meetTop(world, minion);
}

function meetTop(world: World, minion: Minion): void {
  const { top } = world;
  if (top.mode === 'held' || top.mode === 'down') return;
  const dx = top.x - minion.x;
  const dy = top.y - minion.y;
  const distance = Math.hypot(dx, dy) || 1;
  const touching = MINION_RADIUS[minion.kind] + TOP_HIT_RADIUS;
  if (distance >= touching + RAMMING_MARGIN) return;
  // Hit one hard enough and it is only another thing to bounce off.
  const isRamming =
    top.surgeLeft > 0 ||
    isPiercing(top) ||
    (top.mode === 'free' && Math.hypot(top.vx, top.vy) > RAMMING_SPEED);
  if (isRamming) {
    damageMinion(world, minion, 3, -dx, -dy);
    addSpin(world, RAMMING_SPIN);
    makeNoise(world, minion.x, minion.y, 0.4);
  } else if (distance < touching && top.safeFor <= 0) {
    strikeTop(
      world,
      DAMAGE.crystal,
      minion.kind,
      (dx / distance) * MINION_SHOVE,
      (dy / distance) * MINION_SHOVE,
    );
    crumple(world, minion);
  }
}
