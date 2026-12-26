// Framing the parts of the journey that are only to be watched: the title, a Hold letting go, a topple and the end.
import type { Vec } from '../../math/index.ts';
import { clamp, smoothstep } from '../../math/index.ts';
import type { Hold, Land, World } from '../model/index.ts';
import { FREEING_TIME, RISE_TIME, landById, openingLands } from '../sim/world/index.ts';
import type { Framing, Viewer } from './framing.ts';
import { isUpright, mix } from './framing.ts';
import type { Subject } from './lens.ts';
import { LENS_TANGENT, distanceToSee } from './lens.ts';

/** The title shows a Hold no further from the top than this. */
const TITLE_REACH = 900;
/** Seconds before the camera rises that it already begins to, and before the end of a freeing that play has the frame again. */
const RISE_EARLY = 0.35;
const HAND_BACK = 0.7;
/** Room kept beyond the near edge of an opening land. */
const LAND_ROOM = 160;
/** Seconds the last rise takes, and where it ends. */
const ENDING_RISE = 15;
const ENDING_FROM = 2500;

/** Low and close, the Hold on one side and room for the name on the other. */
export function frameTitle(world: World, viewer: Viewer): Framing {
  const isTall = isUpright(viewer);
  const time = viewer.isCalm ? 0 : world.phaseTime;
  const { x, y } = nearestHold(world) ?? world.top;
  const framing: Framing = {
    x,
    y,
    distance: isTall ? 2350 : 1430,
    tilt: isTall ? 0.95 : 1.06,
    turn: Math.sin(time * 0.07) * 0.22 + 0.12,
    moveRate: 0.9,
    turnRate: 0.9,
  };
  if (isTall) framing.y -= 330;
  else {
    framing.x -= framing.distance * LENS_TANGENT * viewer.aspect * 0.46;
    framing.y -= 40;
  }
  return framing;
}

function nearestHold({ holds, top }: World): Hold | undefined {
  let nearest: Hold | undefined;
  let least = TITLE_REACH;
  for (const hold of holds) {
    const distance = Math.hypot(hold.x - top.x, hold.y - top.y);
    if (distance < least) {
      least = distance;
      nearest = hold;
    }
  }
  return nearest;
}

/** A Hold lets go: first simply watch it, then rise to see the lands that open, then back to the game, framed by `play`. */
export function frameFreeing(world: World, hold: Hold, viewer: Viewer, play: () => Framing): Framing {
  const time = world.phaseTime;
  const room = isUpright(viewer) ? 1.5 : 1;
  const watching: Framing = {
    x: mix(hold.x, world.top.x, 0.15),
    y: mix(hold.y, world.top.y, 0.15),
    distance: 1120 * room,
    tilt: 0.86,
    turn: 0,
    moveRate: 2.6,
    turnRate: 2,
  };
  if (viewer.isCalm) return { ...watching, distance: 1900 * room, tilt: 0.7, moveRate: 1.4, turnRate: 1.2 };
  if (time < RISE_TIME - RISE_EARLY) return watching;
  if (time > FREEING_TIME - HAND_BACK) return { ...play(), moveRate: 3, turnRate: 2.4 };
  const lands = openingLands(world);
  if (lands.length) return frameOpening(hold, lands, viewer);
  return {
    x: hold.x,
    y: hold.y - 160,
    distance: 2700 * room,
    tilt: 1.02,
    turn: 0.16,
    moveRate: 1.8,
    turnRate: 1.9,
  };
}

/** The freed Hold, and the near edge of every land that is opening. */
function frameOpening(hold: Hold, lands: readonly Land[], { aspect }: Viewer): Framing {
  const isSeveral = lands.length > 1;
  const middle = middleOf(lands);
  const towardLands = isSeveral ? 0.12 : 0.42;
  const framing: Framing = {
    x: mix(hold.x, middle.x, towardLands),
    y: mix(hold.y, middle.y, towardLands),
    distance: 0,
    tilt: isSeveral ? 0.8 : 0.98,
    turn: 0.1,
    moveRate: 2.2,
    turnRate: 2.2,
  };
  const edges = lands.map((land) => nearEdge(land, hold));
  framing.distance = clamp(distanceToSee(edges, framing, aspect, 0.92, 0.92), 3000, 5600);
  return framing;
}

function middleOf(lands: readonly Land[]): Vec {
  let x = 0;
  let y = 0;
  for (const land of lands) {
    x += land.x / lands.length;
    y += land.y / lands.length;
  }
  return { x, y };
}

function nearEdge(land: Land, from: Vec): Subject {
  const dx = from.x - land.x;
  const dy = from.y - land.y;
  const distance = Math.hypot(dx, dy);
  return { x: land.x + (dx / distance) * land.r, y: land.y + (dy / distance) * land.r, r: LAND_ROOM };
}

/** Down: in close on the top. */
export function frameTopple({ top }: World, play: Framing): Framing {
  return {
    ...play,
    x: mix(play.x, top.x, 0.75),
    y: mix(play.y, top.y, 0.75),
    distance: play.distance * 0.82,
    tilt: play.tilt + 0.08,
    moveRate: 2.4,
  };
}

/** Up and up, until all of it is in the frame and all of it is moving. */
export function frameEnding(world: World, viewer: Viewer): Framing {
  const isTall = isUpright(viewer);
  const t = smoothstep(world.phaseTime / ENDING_RISE);
  const lastLand = landById(world, 'plaster');
  return {
    x: mix(lastLand.x, 0, t),
    y: mix(lastLand.y + 60, isTall ? -500 : -780, t),
    distance: Math.exp(mix(Math.log(ENDING_FROM), Math.log(isTall ? 7600 : 5900), t)),
    tilt: mix(1.02, isTall ? 0.6 : 0.86, t),
    turn: viewer.isCalm ? 0 : Math.sin(world.phaseTime * 0.09) * 0.16 * t,
    moveRate: 1.4,
    turnRate: 1.1,
  };
}
