// What a moving circle meets on the table, and getting it out of what has moved into it.
import type { Vec } from '../../../math/index.ts';
import type { Part, PartKind, World } from '../../model/index.ts';
import { TOP_RADIUS } from '../top/index.ts';
import { flipperTip, isDoneWithTop } from './flippers.ts';
import type { Contact } from './part-behaviour.ts';
import { PART_BEHAVIOURS } from './part-behaviours.ts';
import { NEARBY, partsNear } from './part-index.ts';
import { halfThickness, isSegment } from './shapes.ts';
import type { FirstMeeting } from './sweeps.ts';
import { shareAlong, sweepCapsule, sweepCircle } from './sweeps.ts';

/** One touch between a moving circle and a part. `t` is 0..1 along the move, x,y the point where they touch. */
export interface Touch extends Contact, FirstMeeting {
  part: Part;
}

const found: { part: Part | undefined } & Contact & FirstMeeting = {
  part: undefined,
  t: 0,
  nx: 0,
  ny: 0,
  x: 0,
  y: 0,
};
/** Later than anything on the move. */
const NEVER = 2;

/** The first solid part a moving circle meets. The answer is reused: read it before asking again. */
export function traceParts(
  world: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  only?: PartKind,
): Readonly<Touch> | undefined {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const left = Math.min(x0, x1) - radius;
  const right = Math.max(x0, x1) + radius;
  const top = Math.min(y0, y1) - radius;
  const bottom = Math.max(y0, y1) + radius;
  const isShort = Math.max(Math.abs(dx), Math.abs(dy)) + radius <= NEARBY;
  // A flipper that has thrown the top lets it by, on a rail or off. Only small shots still meet it.
  const isLarge = radius >= TOP_RADIUS / 2;
  found.part = undefined;
  found.t = NEVER;
  for (const part of isShort ? partsNear(world, x0, y0) : world.parts) {
    if (only && part.kind !== only) continue;
    const { x, y } = part;
    const isLong = isSegment(part);
    const thickness = isLong ? halfThickness(part) : part.r;
    let farX = x;
    let farY = y;
    if (isLong) {
      const isSwung = part.kind === 'flipper' && part.state !== 0;
      if (isSwung && isLarge && isDoneWithTop(part)) continue;
      const tip = isSwung ? flipperTip(part) : undefined;
      farX = tip ? tip.x : part.x2;
      farY = tip ? tip.y : part.y2;
    }
    if (
      Math.max(x, farX) + thickness < left ||
      Math.min(x, farX) - thickness > right ||
      Math.max(y, farY) + thickness < top ||
      Math.min(y, farY) - thickness > bottom ||
      !PART_BEHAVIOURS[part.kind].isSolid?.(part, dx, dy)
    )
      continue;
    const before = found.t;
    if (isLong) sweepCapsule(found, x, y, farX, farY, x0, y0, dx, dy, radius + thickness);
    else sweepCircle(found, x0 - x, y0 - y, dx, dy, radius + thickness);
    if (found.t < before) found.part = part;
  }
  if (found.t > 1) return undefined;
  found.x = x0 + dx * found.t - found.nx * radius;
  found.y = y0 + dy * found.t - found.ny * radius;
  return found as Touch;
}

/** Moves a circle out of any part that has come to overlap it (a flipper swung, a target stood up). True if it moved. */
export function pushOutOfParts(
  world: World,
  circle: Vec,
  radius: number,
  onPush: (part: Part, contact: Contact) => void,
  only?: PartKind,
): boolean {
  let hasMoved = false;
  for (const part of partsNear(world, circle.x, circle.y)) {
    if (only && part.kind !== only) continue;
    // Nothing is crossing a one-way gate, so there is no way it would stand in.
    if (part.kind === 'gate' && !part.bank) continue;
    if (!PART_BEHAVIOURS[part.kind].isSolid?.(part, 0, 0)) continue;
    const contact = pushOut(part, circle, radius);
    if (!contact) continue;
    hasMoved = true;
    onPush(part, contact);
  }
  return hasMoved;
}

/** Moves a circle that overlaps a part to just touching it. */
function pushOut(part: Part, circle: Vec, radius: number): Contact | undefined {
  const isLong = isSegment(part);
  const reach = radius + (isLong ? halfThickness(part) : part.r);
  let nearestX = part.x;
  let nearestY = part.y;
  if (isLong) {
    const tip = part.kind === 'flipper' ? flipperTip(part) : undefined;
    const lengthX = (tip ? tip.x : part.x2) - part.x;
    const lengthY = (tip ? tip.y : part.y2) - part.y;
    const share = shareAlong(circle.x - part.x, circle.y - part.y, lengthX, lengthY);
    nearestX += lengthX * share;
    nearestY += lengthY * share;
  }
  const dx = circle.x - nearestX;
  const dy = circle.y - nearestY;
  const distance = Math.hypot(dx, dy);
  if (distance >= reach - 1e-3) return undefined;
  const nx = distance > 1e-6 ? dx / distance : 0;
  const ny = distance > 1e-6 ? dy / distance : -1;
  circle.x = nearestX + nx * (reach + 0.01);
  circle.y = nearestY + ny * (reach + 0.01);
  return { x: circle.x - nx * radius, y: circle.y - ny * radius, nx, ny };
}
