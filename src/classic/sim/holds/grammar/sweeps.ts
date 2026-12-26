// Exact geometry. A circle swept along a line against a slab of a circle is a point swept against
// that slab grown by the radius: two arcs, two offset end faces and four round corners. No iteration anywhere.
import { clamp } from '../../../../math/index.ts';
import type { Cell } from '../../../model/index.ts';

/** Circle swept along a line against a still circle: 0..1, or undefined. */
export function sweepCircle(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  r: number,
): number | undefined {
  const x = x0 - cx;
  const y = y0 - cy;
  const outside = x * x + y * y - r * r;
  if (outside <= 0) return 0;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lengthSquared = dx * dx + dy * dy;
  const outward = x * dx + y * dy;
  const discriminant = outward * outward - lengthSquared * outside;
  if (outward >= 0 || discriminant < 0) return undefined;
  const t = (-outward - Math.sqrt(discriminant)) / lengthSquared;
  return t <= 1 ? t : undefined;
}

/** The first thing met so far on one move: when, the surface normal there, and what the caller calls it. */
export const contact = { t: Infinity, nx: 0, ny: 0, target: 0 };

function meet(t: number, nx: number, ny: number): void {
  if (t >= contact.t) return;
  contact.t = t;
  contact.nx = nx;
  contact.ny = ny;
  contact.target = sweep.target;
}

/** The move being tested, seen from the centre of whatever it is tested against. Rewritten, never made anew. */
const sweep = {
  x: 0,
  y: 0,
  dx: 0,
  dy: 0,
  radius: 0,
  /** Distance of the start from that centre. */
  distance: 0,
  lengthSquared: 0,
  /** Movement along the line from the centre, times both lengths: negative while closing in. */
  outward: 0,
  target: 0,
};

export function beginSweep(dx: number, dy: number, radius: number): void {
  contact.t = Infinity;
  sweep.dx = dx;
  sweep.dy = dy;
  sweep.radius = radius;
  sweep.lengthSquared = dx * dx + dy * dy;
}

function startAt(x: number, y: number, target: number): void {
  sweep.x = x;
  sweep.y = y;
  sweep.distance = Math.hypot(x, y);
  sweep.outward = x * sweep.dx + y * sweep.dy;
  sweep.target = target;
}

/** Against a round thing of radius r, with the start at x, y from its centre. Leaving is not a hit; being buried is. */
export function sweepBall(x: number, y: number, r: number, target: number): void {
  startAt(x, y, target);
  const { dx, dy, distance, outward, lengthSquared } = sweep;
  const grown = r + sweep.radius;
  if (distance <= grown) {
    if (distance < r || outward < 0)
      meet(0, distance > 0 ? x / distance : 0, distance > 0 ? y / distance : -1);
    return;
  }
  const discriminant = outward * outward - lengthSquared * (distance * distance - grown * grown);
  if (outward >= 0 || discriminant < 0) return;
  const t = (-outward - Math.sqrt(discriminant)) / lengthSquared;
  if (t <= 1) meet(t, (x + dx * t) / grown, (y + dy * t) / grown);
}

/** The slab being tested. */
const slab = { inner: 0, outer: 0, middleX: 0, middleY: 0, cosHalfAngle: 0 };
/** Its two ends: the way out along each from the centre, and the way each faces. */
const slabStart = { alongX: 0, alongY: 0, facingX: 0, facingY: 0 };
const slabEnd = { alongX: 0, alongY: 0, facingX: 0, facingY: 0 };
const slabEnds = [slabStart, slabEnd];

function setEnd(end: typeof slabStart, angle: number, side: 1 | -1): void {
  end.alongX = Math.sin(angle);
  end.alongY = -Math.cos(angle);
  end.facingX = -end.alongY * side;
  end.facingY = end.alongX * side;
}

const isWithinSlabAngle = (x: number, y: number): boolean =>
  x * slab.middleX + y * slab.middleY >= Math.hypot(x, y) * slab.cosHalfAngle - 1e-9;

/** Against an arc cell, with the start at x, y from the centre of the slab's circle. */
export function sweepArc(x: number, y: number, cell: Cell, target: number): void {
  slab.inner = cell.r - cell.thickness / 2;
  slab.outer = cell.r + cell.thickness / 2;
  slab.middleX = Math.sin(cell.angle);
  slab.middleY = -Math.cos(cell.angle);
  slab.cosHalfAngle = Math.cos(cell.halfAngle);
  if (passesFarFrom(x, y, cell)) return;
  startAt(x, y, target);
  setEnd(slabStart, cell.angle - cell.halfAngle, -1);
  setEnd(slabEnd, cell.angle + cell.halfAngle, 1);
  if (touchesAtStart() || sweep.lengthSquared === 0) return;
  crossOuterArc();
  crossInnerArc();
  for (const end of slabEnds) {
    crossEndFace(end);
    crossCorner(end, slab.inner);
    crossCorner(end, slab.outer);
  }
}

/** Cheap reject: from the middle of the slab to the nearest point of the path. */
function passesFarFrom(x: number, y: number, cell: Cell): boolean {
  const { dx, dy, lengthSquared } = sweep;
  const bulge = cell.thickness / 2 + cell.r * (1 - slab.cosHalfAngle);
  const width = slab.outer * Math.sin(Math.min(cell.halfAngle, Math.PI / 2));
  const reach = Math.hypot(bulge, width) + sweep.radius + 1;
  const middleX = slab.middleX * cell.r;
  const middleY = slab.middleY * cell.r;
  const t = lengthSquared > 0 ? clamp(((middleX - x) * dx + (middleY - y) * dy) / lengthSquared, 0, 1) : 0;
  const missX = x + dx * t - middleX;
  const missY = y + dy * t - middleY;
  return missX * missX + missY * missY > reach * reach;
}

/** Already touching at the start: a cell moved on to it, or it was made here. Leaving after a bounce is not a hit, but nor is anything else then. */
function touchesAtStart(): boolean {
  const { x, y, distance, radius } = sweep;
  let separation = Infinity;
  let nx = 0;
  let ny = 0;
  const isAligned = isWithinSlabAngle(x, y);
  if (isAligned && distance > 0) {
    const beyondOuter = distance - slab.outer;
    const shortOfInner = slab.inner - distance;
    const side = beyondOuter >= shortOfInner ? 1 : -1;
    separation = Math.max(beyondOuter, shortOfInner);
    nx = (side * x) / distance;
    ny = (side * y) / distance;
  }
  const isBuried = isAligned && separation < 0;
  for (const end of slabEnds) {
    if (isBuried) {
      const beyondEnd = x * end.facingX + y * end.facingY;
      if (beyondEnd <= separation) continue;
      separation = beyondEnd;
      nx = end.facingX;
      ny = end.facingY;
      continue;
    }
    const along = clamp(x * end.alongX + y * end.alongY, slab.inner, slab.outer);
    const gapX = x - end.alongX * along;
    const gapY = y - end.alongY * along;
    const gap = Math.hypot(gapX, gapY);
    if (gap >= separation) continue;
    separation = gap;
    nx = gap > 1e-9 ? gapX / gap : end.facingX;
    ny = gap > 1e-9 ? gapY / gap : end.facingY;
  }
  if (isBuried) {
    meet(0, nx, ny);
    return true;
  }
  if (separation >= radius - 1e-7) return false;
  if (sweep.dx * nx + sweep.dy * ny < 0) meet(0, nx, ny);
  return true;
}

function crossOuterArc(): void {
  const { x, y, dx, dy, distance, outward, lengthSquared } = sweep;
  const grown = slab.outer + sweep.radius;
  const discriminant = outward * outward - lengthSquared * (distance * distance - grown * grown);
  if (discriminant < 0 || distance < grown - 1e-6) return;
  const t = Math.max(0, (-outward - Math.sqrt(discriminant)) / lengthSquared);
  if (outward >= 0 || t > 1) return;
  const hitX = x + dx * t;
  const hitY = y + dy * t;
  if (isWithinSlabAngle(hitX, hitY)) meet(t, hitX / grown, hitY / grown);
}

/** From within the circle, outward on to the hollow side. */
function crossInnerArc(): void {
  const { x, y, dx, dy, distance, outward, lengthSquared } = sweep;
  const shrunk = slab.inner - sweep.radius;
  if (shrunk <= 0) return;
  const discriminant = outward * outward - lengthSquared * (distance * distance - shrunk * shrunk);
  if (discriminant < 0) return;
  const t = (-outward + Math.sqrt(discriminant)) / lengthSquared;
  if (t < -1e-9 || t > 1) return;
  const hitX = x + dx * t;
  const hitY = y + dy * t;
  if (isWithinSlabAngle(hitX, hitY)) meet(Math.max(0, t), -hitX / shrunk, -hitY / shrunk);
}

function crossEndFace(end: typeof slabStart): void {
  const { x, y, dx, dy, radius } = sweep;
  const speed = dx * end.facingX + dy * end.facingY;
  const from = x * end.facingX + y * end.facingY;
  if (speed >= 0 || from < radius - 1e-7) return;
  const t = Math.max(0, (radius - from) / speed);
  if (t > 1) return;
  const along = (x + dx * t) * end.alongX + (y + dy * t) * end.alongY;
  if (along >= slab.inner && along <= slab.outer) meet(t, end.facingX, end.facingY);
}

/** The rounded corner of an end, at `along` from the centre. */
function crossCorner(end: typeof slabStart, along: number): void {
  const { dx, dy, radius, lengthSquared } = sweep;
  const x = sweep.x - end.alongX * along;
  const y = sweep.y - end.alongY * along;
  const outward = x * dx + y * dy;
  if (outward >= 0) return;
  const discriminant = outward * outward - lengthSquared * (x * x + y * y - radius * radius);
  if (discriminant < 0 || radius <= 0) return;
  const t = (-outward - Math.sqrt(discriminant)) / lengthSquared;
  if (t >= 0 && t <= 1) meet(t, (x + dx * t) / radius, (y + dy * t) / radius);
}
