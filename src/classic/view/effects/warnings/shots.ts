// What is about to fly at you: crystals ripening in their cells, black glass being aimed, minions about to rush.
import type { Vec } from '../../../../math/index.ts';
import { TAU, angleOf, clamp, pointAt, shortestTurn } from '../../../../math/index.ts';
import type { Aim, Hold, Minion, MinionKind } from '../../../model/index.ts';
import { GLASS_SHOT, predictTop } from '../../../sim/holds/index.ts';
import type { WarningPen } from './pen.ts';
import { ARROW_SPACING, DARK, HEAT, WARN, clamp01, easeOut } from './pen.ts';

/** A lamp that has not come on yet, in a groove of black glass. */
const PIT = '#30101c';
/** Length of one piece of a groove, in units. */
const GROOVE_PIECE = 46;
const DIAL_TEETH = 6;

/** Lamps come on outward from the cell; it fires as the last one lights. Soft and small: this is something you may want. */
export function warnOfCrystal(pen: WarningPen, hold: Hold, cell: Vec, charge: number): void {
  const { world } = pen.frame;
  const { enlarge } = pen;
  const target = predictTop(world, 0.7);
  const outward = angleOf(cell.x - hold.x, cell.y - hold.y);
  const towardTop = angleOf(target.x - cell.x, target.y - cell.y);
  const direction = outward + clamp(shortestTurn(outward, towardTop), -0.96, 0.96);
  const length = clamp(Math.hypot(world.top.x - cell.x, world.top.y - cell.y) - 40, 70, 330);
  const count = Math.floor((length - 24) / ARROW_SPACING / enlarge);
  const lit = charge * (count + 0.4);
  const risen = easeOut(charge * 5);
  for (let i = 0; i < count; i++) {
    const place = pointAt(cell, direction, 40 + i * ARROW_SPACING * enlarge);
    if (!pen.isClearOfTop(place, 40)) continue;
    const isLit = i < lit;
    pen.arrows.put(
      place.x,
      pen.groundAt(place) - 2 + 2 * risen,
      place.y,
      direction,
      0.85 * enlarge,
      1.1 * risen + 0.05,
      0.85 * enlarge,
      isLit ? WARN : DARK,
      isLit ? 0.95 - 0.35 * clamp01((lit - i) / 6) : 0,
    );
  }
}

const RUSH_ARROWS: Record<MinionKind, { count: number; size: number }> = {
  mote: { count: 5, size: 0.9 },
  burr: { count: 5, size: 0.9 },
  lump: { count: 6, size: 1.35 },
};

export function warnOfRush(pen: WarningPen, minion: Minion, progress: number): void {
  const { count, size } = RUSH_ARROWS[minion.kind];
  for (let i = 0; i < count; i++) {
    const shrunk = size * (1 - i * 0.07);
    pen.arrow(pointAt(minion, minion.facing, 40 + i * ARROW_SPACING * 0.95), minion.facing, {
      width: shrunk,
      length: shrunk,
      isLit: i < progress * count,
      glow: 0.95,
      clearance: 36,
    });
  }
}

/** One shot being aimed, as far as it has got. */
interface Groove {
  from: Vec;
  /** Where it starts, in units from the middle of the Hold. */
  start: number;
  halfWidth: number;
  isLocked: boolean;
  /** 0..1 while it hunts for you. */
  closed: number;
  /** 0..1 from the lock until it fires. */
  heat: number;
  /** 0..1 as it first appears. */
  born: number;
}

/** How closely a shot is lined up on the top: 0 not at all, 1 about to hit. */
export interface LineOnTop {
  tightness: number;
  isLocked: boolean;
}

/** A groove pressed into the ground. Its lips close while it hunts; once it locks they run red-hot from the organ outward, and it fires when the heat arrives. */
export function warnOfAim(pen: WarningPen, hold: Hold, aim: Aim, line: LineOnTop): void {
  const groove = describeGroove(hold, aim);
  const angles =
    aim.pattern === 'spread'
      ? [aim.angle, aim.angle - GLASS_SHOT.spread, aim.angle + GLASS_SHOT.spread]
      : [aim.angle];
  angles.forEach((angle, i) => drawGroove(pen, groove, angle, i === 0 ? 900 : 620, line));
  drawDial(pen, groove, aim);
}

function describeGroove(hold: Hold, { elapsed, lock, total }: Aim): Groove {
  const isLocked = elapsed >= lock;
  const closed = isLocked ? 1 : clamp01(elapsed / lock);
  const slam = isLocked ? clamp01(1 - (elapsed - lock) / 0.1) : 0;
  return {
    from: { x: hold.x, y: hold.y },
    start: (hold.memory.extent ?? hold.organ.r) + 44,
    halfWidth: 13 + (1 - closed) ** 1.4 * 34 + slam * 6,
    isLocked,
    closed,
    heat: isLocked ? clamp01((elapsed - lock) / Math.max(0.05, total - lock)) : 0,
    born: easeOut(elapsed / 0.18),
  };
}

function drawGroove(pen: WarningPen, groove: Groove, angle: number, longest: number, line: LineOnTop): void {
  const { from, start, halfWidth, isLocked, closed, heat, born } = groove;
  const { top } = pen.frame.world;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  const dx = top.x - from.x;
  const dy = top.y - from.y;
  const topAlong = dx * sin - dy * cos;
  const topAside = dx * cos + dy * sin;
  const length = clamp(topAlong + 190, start + 200, longest) - start;
  if (topAlong > 0 && Math.abs(topAside) < halfWidth + 22) {
    line.tightness = Math.max(line.tightness, 0.001 + (isLocked ? 1 : closed * 0.6));
    line.isLocked ||= isLocked;
  }
  const hotUntil = start + length * heat;
  for (let along = start + GROOVE_PIECE / 2; along < start + length * born; along += GROOVE_PIECE) {
    const place = pointAt(from, angle, along);
    if (!pen.isInSight(place, 40)) continue;
    const isHot = along < hotUntil;
    const isUnderTop = Math.hypot(along - topAlong, topAside) < 52;
    if (isLocked && !isUnderTop) drawFloor(pen, place, angle, halfWidth, isHot);
    const nearEnd = clamp01((start + length - along) / 130);
    const width = (isLocked ? 7.5 : 6) * pen.enlarge * (0.35 + 0.65 * nearEnd);
    const glow = isLocked ? (isHot ? 1.15 : 0.45) : 0.35 + 0.5 * closed;
    for (const side of [-1, 1]) {
      const lip = { x: place.x + cos * halfWidth * side, y: place.y + sin * halfWidth * side };
      if (pen.isClearOfTop(lip, 36)) drawLip(pen, lip, angle, width, isLocked, glow);
    }
  }
}

function drawFloor(pen: WarningPen, place: Vec, angle: number, halfWidth: number, isHot: boolean): void {
  const { x, y } = place;
  const ground = pen.groundAt(place);
  const width = halfWidth * 2 - 5;
  pen.plates.put(
    x,
    ground + 0.3,
    y,
    angle,
    width,
    1.6,
    GROOVE_PIECE + 1,
    isHot ? HEAT : PIT,
    isHot ? 0.3 : 0,
  );
  pen.arrows.put(x, ground + 1.4, y, angle, 0.8, 0.7, 0.9, isHot ? WARN : PIT, isHot ? 0.8 : 0);
}

function drawLip(
  pen: WarningPen,
  lip: Vec,
  angle: number,
  width: number,
  isLocked: boolean,
  glow: number,
): void {
  pen.bars.put(
    lip.x,
    pen.groundAt(lip) + 1.5,
    lip.y,
    angle,
    width,
    isLocked ? 9 : 7,
    GROOVE_PIECE * (isLocked ? 1.04 : 0.66),
    isLocked ? HEAT : WARN,
    glow,
  );
}

/** The dial at the muzzle: six teeth, one for each sixth of the wait. */
function drawDial(pen: WarningPen, groove: Groove, { angle, elapsed, total }: Aim): void {
  const place = pointAt(groove.from, angle, groove.start - 24);
  const radius = (17 + (1 - groove.closed) * 8) * groove.born;
  const lit = clamp01(elapsed / total) * DIAL_TEETH;
  for (let i = 0; i < DIAL_TEETH; i++) {
    const share = clamp01(lit - i);
    const isLit = share > 0;
    pen.teeth.put(
      place.x,
      pen.groundAt(place) + 1,
      place.y,
      angle + ((i + 0.5) * TAU) / DIAL_TEETH,
      radius,
      26,
      radius,
      isLit ? (groove.isLocked ? HEAT : WARN) : PIT,
      isLit ? 0.35 + 0.75 * share : 0,
    );
  }
}
