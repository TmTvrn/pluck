// OWNER: Anatomist. Exact geometry. A circle swept along a line against a slab of a circle is a point swept against
// that slab grown by the radius: two arcs, two offset end faces and four round corners. No iteration anywhere.
import type { Cell, Hold, HoldImpact, World } from '../../types.ts';

let bestT = 0;
let bestNx = 0;
let bestNy = 0;
let bestCell = -1;
const offer = (t: number, nx: number, ny: number, cell: number): void => {
  if (t < bestT) {
    bestT = t;
    bestNx = nx;
    bestNy = ny;
    bestCell = cell;
  }
};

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
  const px = x0 - cx;
  const py = y0 - cy;
  const c = px * px + py * py - r * r;
  if (c <= 0) return 0;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const a = dx * dx + dy * dy;
  const b = px * dx + py * dy;
  const h = b * b - a * c;
  if (b >= 0 || h < 0) return undefined;
  const t = (-b - Math.sqrt(h)) / a;
  return t <= 1 ? t : undefined;
}
/** p is relative to the ball's centre; d is the whole move. Leaving is not a hit; being buried is. */
function sweepBall(px: number, py: number, dx: number, dy: number, rad: number, r: number, ci: number): void {
  const grown = r + rad;
  const r0 = Math.hypot(px, py);
  if (r0 <= grown) {
    if (r0 < r || px * dx + py * dy < 0) offer(0, r0 > 0 ? px / r0 : 0, r0 > 0 ? py / r0 : -1, ci);
    return;
  }
  const dd = dx * dx + dy * dy;
  const pd = px * dx + py * dy;
  const h = pd * pd - dd * (r0 * r0 - grown * grown);
  if (pd < 0 && h >= 0) {
    const t = (-pd - Math.sqrt(h)) / dd;
    if (t <= 1) offer(t, (px + dx * t) / grown, (py + dy * t) / grown, ci);
  }
}
/** p is relative to the centre of the slab's circle. */
function sweepArc(px: number, py: number, dx: number, dy: number, rad: number, cell: Cell, ci: number): void {
  const mid = cell.angle;
  const inner = cell.r - cell.thickness / 2;
  const outer = cell.r + cell.thickness / 2;
  const mx = Math.sin(mid);
  const my = -Math.cos(mid);
  const ch = Math.cos(cell.halfAngle);
  const reach =
    Math.hypot(
      cell.thickness / 2 + cell.r * (1 - ch),
      outer * Math.sin(Math.min(cell.halfAngle, Math.PI / 2)),
    ) +
    rad +
    1;
  // Cheap reject: distance from the slab's middle to the path.
  const cx = mx * cell.r;
  const cy = my * cell.r;
  const dd = dx * dx + dy * dy;
  const k = dd > 0 ? Math.min(1, Math.max(0, ((cx - px) * dx + (cy - py) * dy) / dd)) : 0;
  const qx = px + dx * k - cx;
  const qy = py + dy * k - cy;
  if (qx * qx + qy * qy > reach * reach) return;
  const within = (x: number, y: number): boolean => x * mx + y * my >= Math.hypot(x, y) * ch - 1e-9;
  const r0 = Math.hypot(px, py);
  // Already touching at the start: a cell moved on to it, or it was made here.
  {
    let sep = Infinity;
    let nx = 0;
    let ny = 0;
    const inside = within(px, py);
    if (inside && r0 > 0) {
      const o = r0 - outer;
      const i = inner - r0;
      if (o >= i) {
        sep = o;
        nx = px / r0;
        ny = py / r0;
      } else {
        sep = i;
        nx = -px / r0;
        ny = -py / r0;
      }
    }
    const deep = inside && sep < 0;
    for (let e = 0; e < 2; e++) {
      const q = mid + (e ? cell.halfAngle : -cell.halfAngle);
      const ux = Math.sin(q);
      const uy = -Math.cos(q);
      const s = e ? 1 : -1;
      const tx = -uy * s;
      const ty = ux * s; // outward tangent
      const along = px * ux + py * uy;
      if (deep) {
        const side = px * tx + py * ty;
        if (side > sep) {
          sep = side;
          nx = tx;
          ny = ty;
        }
      } else {
        const a = Math.min(outer, Math.max(inner, along));
        const ex = px - ux * a;
        const ey = py - uy * a;
        const d = Math.hypot(ex, ey);
        if (d < sep) {
          sep = d;
          nx = d > 1e-9 ? ex / d : tx;
          ny = d > 1e-9 ? ey / d : ty;
        }
      }
    }
    if (deep) {
      offer(0, nx, ny, ci);
      return;
    }
    if (sep < rad - 1e-7) {
      if (dx * nx + dy * ny < 0) offer(0, nx, ny, ci);
      return;
    } // leaving after a bounce is not a hit
  }
  if (dd === 0) return;
  const pd = px * dx + py * dy;
  const pp = r0 * r0;
  const outerGrown = outer + rad;
  let disc = pd * pd - dd * (pp - outerGrown * outerGrown);
  if (disc >= 0 && r0 >= outerGrown - 1e-6) {
    const t = Math.max(0, (-pd - Math.sqrt(disc)) / dd);
    if (pd < 0 && t <= 1) {
      const x = px + dx * t;
      const y = py + dy * t;
      if (within(x, y)) offer(t, x / outerGrown, y / outerGrown, ci);
    }
  }
  const innerGrown = inner - rad;
  if (innerGrown > 0) {
    disc = pd * pd - dd * (pp - innerGrown * innerGrown);
    if (disc >= 0) {
      const t = (-pd + Math.sqrt(disc)) / dd;
      if (t >= -1e-9 && t <= 1) {
        const x = px + dx * t;
        const y = py + dy * t;
        if (within(x, y)) offer(Math.max(0, t), -x / innerGrown, -y / innerGrown, ci);
      }
    }
  }
  for (let e = 0; e < 2; e++) {
    const q = mid + (e ? cell.halfAngle : -cell.halfAngle);
    const ux = Math.sin(q);
    const uy = -Math.cos(q);
    const s = e ? 1 : -1;
    const tx = -uy * s;
    const ty = ux * s;
    const speed = dx * tx + dy * ty;
    const from = px * tx + py * ty;
    if (speed < 0 && from >= rad - 1e-7) {
      const t = Math.max(0, (rad - from) / speed);
      if (t <= 1) {
        const a = (px + dx * t) * ux + (py + dy * t) * uy;
        if (a >= inner && a <= outer) offer(t, tx, ty, ci);
      }
    }
    for (let o = 0; o < 2; o++) {
      const a = o ? outer : inner;
      const ox = px - ux * a;
      const oy = py - uy * a;
      const od = ox * dx + oy * dy;
      if (od >= 0) continue;
      const h = od * od - dd * (ox * ox + oy * oy - rad * rad);
      if (h < 0 || rad <= 0) continue;
      const t = (-od - Math.sqrt(h)) / dd;
      if (t >= 0 && t <= 1) offer(t, (ox + dx * t) / rad, (oy + dy * t) / rad, ci);
    }
  }
}
/** First cell or organ of one Hold on the way. `skipCells` leaves only the organ. */
export function traceHold(
  hold: Hold,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
  skipCells = false,
): HoldImpact | undefined {
  if (hold.freedAt !== undefined) return undefined; // it lies open, and nothing about it is hard any more
  const dx = x1 - x0;
  const dy = y1 - y0;
  bestT = Infinity;
  bestCell = -1;
  if (!skipCells)
    for (let i = 0; i < hold.cells.length; i++) {
      const cell = hold.cells[i]!;
      if (cell.hp <= 0) continue;
      if (cell.kind === 'gem') sweepBall(x0 - cell.x, y0 - cell.y, dx, dy, radius, cell.r, i);
      else sweepArc(x0 - cell.x, y0 - cell.y, dx, dy, radius, cell, i);
    }
  sweepBall(x0 - hold.x, y0 - hold.y, dx, dy, radius, hold.organ.r, -1);
  if (bestT > 1) return undefined;
  // x, y is where the surfaces meet, not the centre of the circle.
  const x = x0 + dx * bestT - bestNx * radius;
  const y = y0 + dy * bestT - bestNy * radius;
  return bestCell < 0
    ? { kind: 'organ', hold: hold, x, y, nx: bestNx, ny: bestNy, t: bestT }
    : { kind: 'cell', hold: hold, cell: bestCell, x, y, nx: bestNx, ny: bestNy, t: bestT };
}
/** How far from its centre a Hold's solid parts reach in their present pose. */
export function extent(hold: Hold): number {
  let far = hold.organ.r;
  for (const cell of hold.cells)
    if (cell.hp > 0) {
      const d =
        Math.hypot(cell.x - hold.x, cell.y - hold.y) +
        cell.r +
        (cell.kind === 'arc' ? cell.thickness / 2 : 0);
      if (d > far) far = d;
    }
  return far;
}
/** First cell or organ a moving circle meets; t is 0..1 along the move. x,y is the touch point, n the surface normal. */
export function traceHolds(
  world: World,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): HoldImpact | undefined {
  let first: HoldImpact | undefined;
  const len = Math.hypot(x1 - x0, y1 - y0);
  for (const hold of world.holds) {
    if (hold.freedAt !== undefined) continue;
    const dx = x0 - hold.x;
    const dy = y0 - hold.y;
    const reach = (hold.memory.extent ?? 500) + radius + len + 8;
    if (dx * dx + dy * dy > reach * reach) continue;
    const hit = traceHold(hold, x0, y0, x1, y1, radius);
    if (hit && (!first || hit.t < first.t)) first = hit;
  }
  return first;
}
/** First cell or organ on the way that belongs to nobody in particular: does this line reach the organ? */
export const clearTo = (hold: Hold, x: number, y: number, radius = 9): boolean =>
  traceHold(hold, x, y, hold.x, hold.y, radius)?.kind === 'organ';
