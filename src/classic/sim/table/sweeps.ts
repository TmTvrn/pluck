// A circle moving in a straight line against shapes that stand still, solved exactly. dx, dy is the whole move.

import { clamp } from '../../../math/index.ts';

/** The earliest meeting so far. `t` is 0..1 along the move, and n points from the shape to the circle. */
export interface FirstMeeting {
  t: number;
  nx: number;
  ny: number;
}

/** Against a circle, from px, py relative to its middle. `reach` is both radii together. */
export function sweepCircle(
  first: FirstMeeting,
  px: number,
  py: number,
  dx: number,
  dy: number,
  reach: number,
): void {
  const c = px * px + py * py - reach * reach;
  const b = px * dx + py * dy;
  if (b >= 0) return;
  if (c <= 0) {
    const distance = Math.hypot(px, py) || 1e-6;
    meetAt(first, 0, px / distance, py / distance);
    return;
  }
  const a = dx * dx + dy * dy;
  const discriminant = b * b - a * c;
  if (discriminant < 0) return;
  const t = (-b - Math.sqrt(discriminant)) / a;
  meetAt(first, t, (px + dx * t) / reach, (py + dy * t) / reach);
}

/** Against a capsule from a to b, starting at x, y. `reach` is the circle's radius and the capsule's half thickness together. */
export function sweepCapsule(
  first: FirstMeeting,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  x: number,
  y: number,
  dx: number,
  dy: number,
  reach: number,
): void {
  const length = Math.hypot(bx - ax, by - ay) || 1e-6;
  const alongX = (bx - ax) / length;
  const alongY = (by - ay) / length;
  const px = x - ax;
  const py = y - ay;
  const along = px * alongX + py * alongY;
  const across = -px * alongY + py * alongX;
  const side = across < 0 ? -1 : 1;
  const nx = -alongY * side;
  const ny = alongX * side;
  const leaving = (-dx * alongY + dy * alongX) * side;
  const gap = Math.abs(across) - reach;
  if (along >= 0 && along <= length && gap <= 0) {
    if (leaving < 0) meetAt(first, 0, nx, ny);
    return;
  }
  if (leaving < 0 && gap >= 0) {
    const t = gap / -leaving;
    const alongThen = along + (dx * alongX + dy * alongY) * t;
    if (alongThen >= 0 && alongThen <= length) {
      meetAt(first, t, nx, ny);
      return;
    }
  }
  sweepCircle(first, px, py, dx, dy, reach);
  sweepCircle(first, x - bx, y - by, dx, dy, reach);
}

/** How far along a line of dx, dy the point px, py lies closest, 0..1. */
export const shareAlong = (px: number, py: number, dx: number, dy: number): number =>
  clamp((px * dx + py * dy) / (dx * dx + dy * dy || 1), 0, 1);

function meetAt(first: FirstMeeting, t: number, nx: number, ny: number): void {
  if (t >= first.t) return;
  first.t = t;
  first.nx = nx;
  first.ny = ny;
}
