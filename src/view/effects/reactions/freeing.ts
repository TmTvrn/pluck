// A Hold lets go. A held breath, then everything it ever caught is thrown out ring after ring, a great wave wakes the land, and motes go up.
// The Still does it slowly and gently; the others burst.
import type { Vec } from '../../../math/index.ts';
import { TAU, angleOf, pointAt } from '../../../math/index.ts';
import type { Cell, Hold, Power } from '../../../model/index.ts';
import { POWERS } from '../../../model/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { LAND_LOOK, POWER_COLOR, ROLE_COLOR } from '../../../theme/index.ts';
import { FREED, freedWaveRadius, startRipple } from '../../ground/index.ts';
import type { Frame } from '../../stage/index.ts';
import type { DebrisPool } from '../pieces/index.ts';
import { between, chance, pick } from '../pieces/index.ts';
import type { Freeing, ReactionContext } from './context.ts';

const { ivory: IVORY } = ROLE_COLOR;
const RINGS = 5;
/** At most about this many lumps come off the walls. */
const MOST_WALL_LUMPS = 46;
/** Seconds the air keeps moving after the wave has left. */
const GALE_LINGERS = 1.2;
/** Seconds after the wave until the first mote, and between motes. */
const MOTES_START = 0.8;
const MOTE_INTERVAL = 0.16;

/** All times are in seconds after the Hold was freed. */
interface Timing {
  burstsAt: number;
  ringInterval: number;
  waveLeavesAt: number;
  waveTravels: number;
  endsAt: number;
}
const BURST: Timing = {
  burstsAt: 0.55,
  ringInterval: 0.085,
  waveLeavesAt: FREED.wave,
  waveTravels: FREED.travel,
  endsAt: 5.4,
};
const GENTLE: Timing = {
  burstsAt: 0.9,
  ringInterval: 0.42,
  waveLeavesAt: FREED.stillWave,
  waveTravels: FREED.travel * 1.6,
  endsAt: 9,
};

const isGentle = (hold: Hold): boolean => hold.kind === 'still';

/** The held breath: the last blow, and then everything leans inward and waits. */
export function startFreeing(hold: Hold, context: ReactionContext): void {
  const { lamps, feel } = context;
  context.freeing = { hold, ringsThrown: 0, hasSentWave: false, untilNextMote: 0 };
  lamps.clear();
  if (isGentle(hold)) {
    feel.tremorLimit = 4;
    feel.slowDown(3.2, 0.5);
    startRipple(hold.x, hold.y, 900, 60, 160, -16, 1.7, 0, 1.2);
    return;
  }
  feel.tremorLimit = 17;
  feel.freeze(0.15);
  feel.slowDown(1.5, 0.36);
  feel.tremble(6, 0.3);
  feel.punchZoom(0.05);
  startRipple(hold.x, hold.y, 620, 40, 110, -24, 0.62, 0, 1.4);
}

export function updateFreeing(frame: Frame, dt: number, context: ReactionContext): void {
  const { freeing } = context;
  if (!freeing) return;
  const { hold } = freeing;
  const timing = isGentle(hold) ? GENTLE : BURST;
  const { time } = frame.world;
  const since = time - (hold.freedAt ?? time);
  blowDust(hold, since, timing, context);
  while (freeing.ringsThrown < RINGS && since >= timing.burstsAt + freeing.ringsThrown * timing.ringInterval)
    throwRing(hold, freeing.ringsThrown++, context);
  if (since >= timing.waveLeavesAt && !freeing.hasSentWave) {
    freeing.hasSentWave = true;
    sendWave(hold, timing, context);
  }
  if (freeing.hasSentWave && context.feel.rate > 0) kickUpDust(hold, since, frame, context);
  if (since > timing.waveLeavesAt + MOTES_START) releaseMotes(freeing, frame, dt, context);
  if (since > timing.endsAt) {
    context.freeing = undefined;
    context.dustStream.gale = undefined;
    context.feel.restoreTremorLimit();
  }
}

/** All the dust streams in while it holds its breath, and out again when it bursts. */
function blowDust(hold: Hold, since: number, timing: Timing, { dustStream }: ReactionContext): void {
  const { x, y } = hold;
  const stopsAt = timing.waveLeavesAt + GALE_LINGERS;
  const gentle = isGentle(hold);
  if (since < timing.burstsAt) dustStream.gale = { x, y, force: gentle ? 260 : 1100 };
  else if (since < stopsAt) {
    const fading = 1 - (since - timing.burstsAt) / (stopsAt - timing.burstsAt);
    dustStream.gale = { x, y, force: gentle ? -160 : -900 * fading };
  } else dustStream.gale = undefined;
}

/** Everything it ever caught: ring after ring, a colour each. */
function throwRing(hold: Hold, ring: number, context: ReactionContext): void {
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

/** The great wave, and a second one close behind it. */
function sendWave(hold: Hold, { waveTravels }: Timing, { feel }: ReactionContext): void {
  const { x, y } = hold;
  const gentle = isGentle(hold);
  startRipple(x, y, 0, FREED.reach, gentle ? 170 : 120, gentle ? 26 : 38, waveTravels, 0, 1.6);
  startRipple(x, y, 0, FREED.reach * 0.86, gentle ? 120 : 70, gentle ? 12 : 16, waveTravels, 0.28, 1.6);
  if (!gentle) feel.tremble(8, 1);
}

/** The wave throws up what lies in its way. */
function kickUpDust(hold: Hold, since: number, { visible }: Frame, { debris }: ReactionContext): void {
  const radius = freedWaveRadius(since, isGentle(hold));
  if (radius <= 60 || radius >= FREED.reach * 0.97) return;
  const holdLand = LAND_LOOK[hold.land];
  const tries = debris.isCalm ? 2 : 4;
  for (let i = 0; i < tries; i++) {
    const angle = chance() * TAU;
    const { x, y } = pointAt(hold, angle, radius + 20);
    if (Math.hypot(x - visible.x, y - visible.y) > visible.r) continue;
    const outX = Math.sin(angle);
    const outY = -Math.cos(angle);
    const size = between(3, 6.5);
    debris.tufts.add(
      x,
      8,
      y,
      outX * 170,
      between(50, 130),
      outY * 170,
      size,
      size,
      size,
      between(0.8, 1.6),
      pick([holdLand.glow, holdLand.ridge, holdLand.holdGlow]),
    );
    if (chance() >= 0.35) continue;
    const glintSize = between(2, 5);
    debris.glints.add(
      x,
      8,
      y,
      outX * 120,
      between(180, 330),
      outY * 120,
      glintSize,
      glintSize,
      glintSize,
      between(0.9, 1.7),
      pick([holdLand.accent, IVORY]),
    );
  }
}

/** Then only motes, going up all over the picture. */
function releaseMotes(freeing: Freeing, { visible }: Frame, dt: number, { debris }: ReactionContext): void {
  freeing.untilNextMote -= dt;
  if (freeing.untilNextMote > 0) return;
  freeing.untilNextMote = MOTE_INTERVAL;
  const holdLand = LAND_LOOK[freeing.hold.land];
  const { x, y } = pointAt(visible, chance() * TAU, Math.sqrt(chance()) * visible.r * 0.7);
  debris.glints.add(
    x,
    4,
    y,
    between(-14, 14),
    20,
    between(-14, 14),
    3,
    3,
    3,
    between(2.2, 3.6),
    pick([holdLand.accent, holdLand.glow, IVORY]),
    'rise',
    0,
    2,
  );
}
