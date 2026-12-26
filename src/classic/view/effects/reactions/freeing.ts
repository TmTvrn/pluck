// A Hold lets go. A held breath, then everything it ever caught is thrown out ring after ring, a great wave wakes the land, and motes go up.
// The Still does it slowly and gently; the others burst.
import { TAU, pointAt } from '../../../../math/index.ts';
import type { Hold } from '../../../model/index.ts';
import { LAND_LOOK, ROLE_COLOR } from '../../../theme/index.ts';
import { FREED, freedWaveRadius, startRipple } from '../../ground/index.ts';
import type { Frame } from '../../stage/index.ts';
import { between, chance, pick } from '../pieces/index.ts';
import type { Freeing, ReactionContext } from './context.ts';
import { RINGS, isGentle, throwRing } from './freed-rings.ts';

const { ivory: IVORY } = ROLE_COLOR;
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
