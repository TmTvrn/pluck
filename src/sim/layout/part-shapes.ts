// What a table part is before play begins, and the shape of the ones that need explaining.
//
// CONVENTIONS (read these if you move, draw or test parts)
// - Segments (sling, wall, gate, flipper): x,y to x2,y2, r = half thickness, angle = angleOf(x2-x, y2-y). Chained walls share endpoints.
// - flipper: x,y is the pivot, x2,y2 the tip at rest. side 1 swings clockwise (angle grows), -1 counter-clockwise, by FLIPPER_SHAPE.swing. `flipperAim(part)` is the way a good hit is meant to go.
// - saucer: it fires toward `angle`, to about x2,y2. The line is kept clear of solid things.
// - well: r is how far it reaches; the dish you see is WELL_DISH of that; state 1 is full pull.
// - spinner, lane: angle = the way through, r = half width of the opening; not solid.
// - drop: angle = the way it faces, r = half width; state 1 is down.
// - crystal: rolled over and taken, state 1. One behind a bank carries the bank's set and comes back with it.
// - gate: a soft membrane, solid while state < 1. Set `land:<id>` closes a land.
import type { Vec } from '../../math/index.ts';
import { TAU, clamp, mod } from '../../math/index.ts';
import type { Part, PartKind } from '../../model/index.ts';

/** A part as it is laid out, before play gives it a state. */
export type PartSpec = Omit<Part, 'lit' | 'hitAt' | 'state'>;

/** Radians of a flipper's stroke, and its length unless a table says otherwise. */
export const FLIPPER_SHAPE = { swing: 1, length: 150 } as const;

/** The sunk dish of a well, as a share of its reach. */
export const WELL_DISH = 0.34;

/** Things a body cannot pass through, as capsules, for anything that needs clear ground. */
export const SOLID_KINDS: ReadonlySet<PartKind> = new Set<PartKind>([
  'bumper',
  'sling',
  'flipper',
  'drop',
  'post',
  'wall',
  'gate',
]);

/** From the way a flipper lies at rest to the way it sends you when it is hit well: a right angle past mid-stroke. */
export const FLIPPER_REST_TO_AIM = Math.PI / 2 + FLIPPER_SHAPE.swing / 2;

export const flipperAim = (flipper: Pick<Part, 'angle' | 'side'>): number =>
  mod(flipper.angle + (flipper.side ?? 1) * FLIPPER_REST_TO_AIM, TAU);

/** Distance from a point to the segment a-b. */
export function distanceToSegment(point: Vec, a: Vec, b: Vec): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = clamp(((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(point.x - a.x - dx * t, point.y - a.y - dy * t);
}

type Capsule = Pick<Part, 'x' | 'y' | 'x2' | 'y2' | 'r'>;

/** Which side of the line a-b the point lies on, by sign. */
const sideOf = (a: Vec, b: Vec, point: Vec): number =>
  (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);

/** Gap between two parts' edges; negative when they overlap. */
export function gapBetweenParts(a: Capsule, b: Capsule): number {
  const aEnd = { x: a.x2, y: a.y2 };
  const bEnd = { x: b.x2, y: b.y2 };
  const crossing =
    sideOf(a, aEnd, b) * sideOf(a, aEnd, bEnd) < 0 && sideOf(b, bEnd, a) * sideOf(b, bEnd, aEnd) < 0;
  if (crossing) return -a.r - b.r;
  const between = Math.min(
    distanceToSegment(a, b, bEnd),
    distanceToSegment(aEnd, b, bEnd),
    distanceToSegment(b, a, aEnd),
    distanceToSegment(bEnd, a, aEnd),
  );
  return between - a.r - b.r;
}
