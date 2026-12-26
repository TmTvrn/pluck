// Moves what you have thrown, and lets each power answer what it meets.
import { alongHeading, angleOf, clamp, shortestTurn } from '../../../math/index.ts';
import type { HoldImpact, Minion, Shot, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { traceHold, traceHolds } from '../holds/index.ts';
import { traceMinions } from '../hostiles/index.ts';
import type { Contact, Touch } from '../table/index.ts';
import { isSpringy, strikeByShot, traceParts } from '../table/index.ts';
import { makeNoise } from '../top/index.ts';
import { AIM } from './aiming.ts';
import type { Launch, PowerBehaviour } from './power-behaviour.ts';
import { POWER_BEHAVIOURS } from './power-behaviours.ts';
import { drawSplinterIn } from './split.ts';

/** Meetings worth following in one tick, and bounces in one flight. */
const MOST_MEETINGS = 8;
const MOST_BOUNCES = 6;
/** The first springy part strengthens a shot, and gives it time to use it. */
const SPRUNG = { speed: 1.15, extraLife: 0.9 } as const;
/** A springy part turns a shot toward an awake Hold it was within `notice` radians of, by up to `turn`. */
const BANK_SHOT = { notice: 0.85, turn: 0.6 } as const;

const flightOf = privateNotes((_: Shot) => ({ isStrengthened: false, bounces: 0 }));

export function updateThrown(world: World, dt: number): void {
  const launched: Shot[] = [];
  const launch = (shot: Shot): void => void launched.push(shot);
  let hasSpent = false;
  for (const shot of world.shots) {
    if (!shot.fromPlayer || moveShot(world, shot, dt, launch)) continue;
    shot.life = -1;
    hasSpent = true;
  }
  if (hasSpent) world.shots = world.shots.filter((shot) => !shot.fromPlayer || shot.life >= 0);
  world.shots.push(...launched);
}

/** Flies one shot through a tick. False once it is spent. */
function moveShot(world: World, shot: Shot, dt: number, launch: Launch): boolean {
  shot.age += dt;
  if (shot.age >= shot.life) return false;
  if (shot.splinter && shot.firedBy) drawSplinterIn(world, shot, dt);
  const behaviour = POWER_BEHAVIOURS[shot.power!];
  let left = 1;
  for (let i = 0; i < MOST_MEETINGS && left > 1e-6; i++) {
    const { x: x0, y: y0, r } = shot;
    const x1 = x0 + shot.vx * dt * left;
    const y1 = y0 + shot.vy * dt * left;
    const impact = behaviour.passesCells
      ? traceOrgans(world, shot, x1, y1)
      : traceHolds(world, x0, y0, x1, y1, r);
    const met = traceMinions(world, x0, y0, x1, y1, r);
    const touch = traceParts(world, x0, y0, x1, y1, r);
    const t = Math.min(impact ? impact.t : 2, met ? met.t : 2, touch ? touch.t : 2);
    if (t > 1) {
      shot.x = x1;
      shot.y = y1;
      return true;
    }
    shot.x = x0 + (x1 - x0) * t;
    shot.y = y0 + (y1 - y0) * t;
    left *= 1 - t;
    let fliesOn: boolean;
    if (touch && touch.t <= t) fliesOn = strikePart(world, shot, behaviour, touch);
    else if (met && met.t <= t)
      fliesOn = behaviour.strikeMinion(world, shot, met.minion, contactWith(shot, met.minion, met), launch);
    else {
      makeNoise(world, impact!.x, impact!.y, 0.6);
      fliesOn = behaviour.strikeHold(world, shot, impact!, launch);
    }
    if (!fliesOn) return false;
  }
  return true;
}

/** Where a shot meets a minion, facing the way the shot came. */
function contactWith(shot: Shot, minion: Minion, at: { x: number; y: number }): Contact {
  const dx = shot.x - minion.x;
  const dy = shot.y - minion.y;
  const distance = Math.hypot(dx, dy) || 1;
  return { x: at.x, y: at.y, nx: dx / distance, ny: dy / distance };
}

/** The first organ on the way of something that slips between the cells. */
function traceOrgans(world: World, shot: Shot, x1: number, y1: number): HoldImpact | undefined {
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined || Math.abs(hold.x - shot.x) > 260 || Math.abs(hold.y - shot.y) > 260)
      continue;
    const impact = traceHold(hold, shot.x, shot.y, x1, y1, shot.r, true);
    if (impact) return impact;
  }
  return undefined;
}

/** A bank shot. The first springy part strengthens it, and each turns it a little toward a Hold it was nearly aimed at. */
function strikePart(world: World, shot: Shot, behaviour: PowerBehaviour, touch: Touch): boolean {
  const { part } = touch;
  const wasSprung = isSpringy(part);
  if (!wasSprung && behaviour.strikeDullPart) return behaviour.strikeDullPart(world, shot, touch);
  const flight = flightOf(shot);
  shot.x += touch.nx * 0.05;
  shot.y += touch.ny * 0.05;
  strikeByShot(world, shot, part, touch);
  flight.bounces++;
  if (flight.bounces > MOST_BOUNCES) return false;
  if (!wasSprung || shot.splinter) return true;
  if (!flight.isStrengthened) {
    flight.isStrengthened = true;
    shot.strength++;
    shot.vx *= SPRUNG.speed;
    shot.vy *= SPRUNG.speed;
    shot.life = Math.max(shot.life, shot.age + SPRUNG.extraLife);
  }
  turnTowardHold(world, shot);
  return true;
}

function turnTowardHold(world: World, shot: Shot): void {
  const heading = angleOf(shot.vx, shot.vy);
  let turn = 0;
  let least: number = BANK_SHOT.notice;
  for (const hold of world.holds) {
    const dx = hold.x - shot.x;
    const dy = hold.y - shot.y;
    if (hold.freedAt !== undefined || !hold.awake || Math.hypot(dx, dy) > AIM.reach) continue;
    const off = shortestTurn(heading, angleOf(dx, dy));
    if (Math.abs(off) >= least) continue;
    least = Math.abs(off);
    turn = off;
  }
  const speed = Math.hypot(shot.vx, shot.vy);
  const velocity = alongHeading(heading + clamp(turn, -BANK_SHOT.turn, BANK_SHOT.turn), speed);
  shot.vx = velocity.x;
  shot.vy = velocity.y;
}
