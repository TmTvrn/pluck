// Everything a Hold ever caught, thrown out when it lets go: ring after ring, a colour each, and its walls with the first of them.
import type { Vec } from '../../../../math/index.ts';
import { TAU, angleOf, pointAt } from '../../../../math/index.ts';
import type { Cell, Hold, Power } from '../../../model/index.ts';
import { POWERS } from '../../../model/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { LAND_LOOK, POWER_COLOR, ROLE_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import type { DebrisPool } from '../pieces/index.ts';
import { between } from '../pieces/index.ts';
import type { ReactionContext } from './context.ts';

const { ivory: IVORY } = ROLE_COLOR;
export const RINGS = 5;
/** At most about this many lumps come off the walls. */
const MOST_WALL_LUMPS = 46;

/** The Still lets go slowly and gently; the others burst. */
export const isGentle = (hold: Hold): boolean => hold.kind === 'still';

export function throwRing(hold: Hold, ring: number, context: ReactionContext): void {
  const power = POWERS[ring % POWERS.length]!;
  const count = Math.round((9 + ring * 2) * (context.debris.isCalm ? 0.5 : 1));
  const turn = ring * 0.55;
  if (isGentle(hold)) floatRing(hold, ring, power, count, turn, context);
  else burstRing(hold, ring, power, count, turn, context);
}

/** The gems of the Still rise in a slow spiral. */
function floatRing(
  hold: Hold,
  ring: number,
  power: Power,
  count: number,
  turn: number,
  { debris, lamps }: ReactionContext,
): void {
  const radius = 96 + ring * 54;
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * TAU;
    const start = pointAt(hold, angle, radius);
    const size = between(16, 20);
    debris.gems[power].add(
      start.x,
      6,
      start.y,
      Math.cos(angle) * 40 + Math.sin(angle) * 26,
      20,
      Math.sin(angle) * 40 - Math.cos(angle) * 26,
      size,
      size,
      size,
      between(4.6, 6.2),
      POWER_COLOR[power],
      'rise',
      (i / count) * 0.25,
      2.2,
    );
  }
  lamps.runRings(hold.x, hold.y, {
    radius: radius + 60,
    rings: 2,
    color: POWER_COLOR[power],
    gap: 38,
    spacing: 46,
    life: 1.2,
    size: 7,
  });
  startRipple(hold.x, hold.y, 60, 700, 90, 7, 2.2, 0, 1.5);
}

/** The gems of the others are thrown up, and hop away for good. */
function burstRing(
  hold: Hold,
  ring: number,
  power: Power,
  count: number,
  turn: number,
  context: ReactionContext,
): void {
  const { debris, lamps, feel } = context;
  const holdLand = LAND_LOOK[hold.land];
  const radius = hold.organ.r * 0.5 + ring * 14;
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * TAU;
    const start = pointAt(hold, angle, radius);
    const size = between(16, 20);
    const speed = 430 - ring * 66 + between(-10, 10);
    debris.gems[power].add(
      start.x,
      34,
      start.y,
      Math.sin(angle) * speed,
      400 + ring * 34 + between(-14, 14),
      -Math.cos(angle) * speed,
      size,
      size,
      size,
      between(3.4, 4.8),
      POWER_COLOR[power],
      'away',
      0,
      7,
    );
  }
  lamps.runRings(hold.x, hold.y, {
    radius: radius + 60,
    rings: 1,
    color: holdLand.holdGlow,
    gap: 38,
    spacing: 46,
    life: 0.7,
    size: 7,
  });
  if (ring === 0) {
    throwOffWalls(hold, holdLand, context);
    feel.tremble(15, 1.1);
    feel.punchZoom(-0.055);
    return;
  }
  const direction = turn * 4.4;
  const { x, y } = pointAt(hold, direction, 90 + ring * 26);
  debris.shatter(power, x, y, {
    count: 5,
    speed: [90, 420],
    lift: [200, 520],
    size: [3, 6],
    life: [1.1, 2.2],
    height: 30,
  });
  startRipple(x, y, 10, 300, 44, 11, 0.8);
  feel.tremble(5, 0.3, direction);
}

/** Its walls come off as whole lumps, wherever they still stood. */
function throwOffWalls(hold: Hold, holdLand: LandLook, { debris }: ReactionContext): void {
  const { cells, organ } = hold;
  const step = Math.max(1, Math.ceil(cells.length / MOST_WALL_LUMPS));
  for (let i = 0; i < cells.length; i += step) {
    const cell = cells[i]!;
    const centre = cell.kind === 'arc' ? pointAt(cell, cell.angle, cell.r) : cell;
    const outward = angleOf(centre.x - hold.x, centre.y - hold.y);
    throwLump(debris.lumps, cell, centre, outward, holdLand.hold);
    if (cell.power && i % 2 === 0)
      debris.shatter(cell.power, centre.x, centre.y, {
        count: 2,
        direction: outward,
        fan: 0.6,
        speed: [150, 480],
        lift: [200, 480],
        size: [3, 6],
        life: [1.2, 2.3],
        height: 30,
      });
  }
  debris.spray(debris.crumbs, hold.x, hold.y, {
    count: 40,
    speed: [120, 620],
    lift: [160, 560],
    size: [3, 8],
    life: [1.2, 2.6],
    colors: [holdLand.hold, holdLand.holdGlow, holdLand.ridge],
    startRadius: organ.r * 0.8,
    height: 26,
  });
  debris.puff(hold.x, hold.y, holdLand, { count: 60, speed: 700, startRadius: organ.r });
  debris.spray(debris.glints, hold.x, hold.y, {
    count: 16,
    speed: [140, 620],
    lift: [260, 620],
    size: [3, 7],
    life: [1.2, 2.2],
    colors: [holdLand.accent, IVORY, holdLand.holdGlow],
    startRadius: organ.r * 0.6,
    height: 40,
  });
}

function throwLump(lumps: DebrisPool, cell: Cell, from: Vec, outward: number, color: string): void {
  const speed = between(170, 460);
  const size = cell.kind === 'arc' ? Math.min(46, cell.r * cell.halfAngle * 1.3) : cell.r * 1.2;
  lumps.add(
    from.x,
    20,
    from.y,
    Math.sin(outward) * speed,
    between(200, 460),
    -Math.cos(outward) * speed,
    size,
    22,
    size * 0.7,
    between(1.7, 2.8),
    color,
    'tumble',
    0,
    8,
  );
}
