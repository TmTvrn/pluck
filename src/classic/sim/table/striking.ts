// Something meets a solid part: the part bounces it, and answers.
import { clamp } from '../../../math/index.ts';
import type { Part, Shot, World } from '../../model/index.ts';
import { makeNoise } from '../top/index.ts';
import { settleBank } from './banks.ts';
import type { Contact } from './part-behaviour.ts';
import { PART_BEHAVIOURS } from './part-behaviours.ts';
import { useUp } from './returning.ts';
import { HIT_WORTH, scoreHit, scoreShotHit } from './scoring.ts';

/** Seconds before a part answers the top again, unless its kind says otherwise. */
const REST = 0.09;
/** A touch softer than this is no hit. */
const SOFT = 45;
/** Seconds before a part answers another of your shots, and the speed a shot keeps in a dull bounce. */
const SHOT_REST = 0.05;
const DULL_BOUNCE = 0.92;

/** The top has met a part. Returns how hard. */
export function strikeByTop(world: World, part: Part, contact: Contact): number {
  const top = world.top;
  const behaviour = PART_BEHAVIOURS[part.kind];
  const sinceHit = world.time - part.hitAt;
  const closing = bounce(part, top, contact, true, sinceHit);
  if (behaviour.isKnockedDown) {
    useUp(world, part, 'drop');
    scoreHit(world, part, contact, closing);
    settleBank(world, part.bank);
    return closing;
  }
  const isHit = behaviour.isHitBy?.(part, closing) ?? false;
  if (sinceHit < (behaviour.rest ?? REST) || (closing < SOFT && !isHit)) {
    // Steel goes on resting for as long as you slide along it.
    if (part.kind === 'wall') part.hitAt = world.time;
  } else if (isHit) scoreHit(world, part, contact, Math.max(closing, Math.hypot(top.vx, top.vy)));
  else touchSoftly(world, part, contact, closing);
  return closing;
}

/** It glows and is heard, and that is all. */
function touchSoftly(world: World, part: Part, { x, y, nx, ny }: Contact, closing: number): void {
  part.lit = Math.max(part.lit, clamp(closing / 600, 0.2, 0.8));
  part.hitAt = world.time;
  world.events.push({ type: 'part', kind: part.kind, id: part.id, x, y, nx, ny, speed: closing });
  if (closing > 250) makeNoise(world, x, y, HIT_WORTH[part.kind].loudness);
}

/** One of your shots has met a part. It never dies of that, only of time and distance. */
export function strikeByShot(world: World, shot: Shot, part: Part, contact: Contact): void {
  const behaviour = PART_BEHAVIOURS[part.kind];
  const speedBefore = Math.hypot(shot.vx, shot.vy) || 1;
  const sinceHit = world.time - part.hitAt;
  const closing = bounce(part, shot, contact, false, sinceHit);
  if (behaviour.isKnockedDown) useUp(world, part, 'drop');
  if (sinceHit > SHOT_REST) {
    if (behaviour.countsShots) scoreShotHit(world, part, contact, closing);
    else {
      part.lit = Math.max(part.lit, 0.4);
      part.hitAt = world.time;
      world.events.push({ type: 'ricochet', x: contact.x, y: contact.y });
    }
  }
  if (behaviour.isKnockedDown) settleBank(world, part.bank);
  const speed = behaviour.isSpringy ? speedBefore : speedBefore * DULL_BOUNCE;
  const bounced = Math.hypot(shot.vx, shot.vy) || 1;
  shot.vx *= speed / bounced;
  shot.vy *= speed / bounced;
}

/** Returns how fast they were closing. */
function bounce(
  part: Part,
  body: { vx: number; vy: number },
  contact: Contact,
  isTop: boolean,
  sinceHit: number,
): number {
  const closing = -(body.vx * contact.nx + body.vy * contact.ny);
  PART_BEHAVIOURS[part.kind].bounce?.(part, { body, contact, closing, isTop, sinceHit });
  return closing;
}

/** Does it throw things on? A shot comes away from one stronger. */
export const isSpringy = (part: Part): boolean => PART_BEHAVIOURS[part.kind].isSpringy ?? false;
