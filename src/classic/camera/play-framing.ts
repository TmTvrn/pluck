// Framing the game itself: out in the open it looks where you are going, and near a Hold it keeps both of you in sight.
import { clamp, smoothstep } from '../../math/index.ts';
import type { Hold, World } from '../model/index.ts';
import { riddenRail } from '../sim/top/index.ts';
import { outerRailOf } from '../sim/world/index.ts';
import type { Framing, Viewer } from './framing.ts';
import { isUpright, mix } from './framing.ts';
import type { Pose, Subject } from './lens.ts';
import { LENS_TANGENT, distanceToSee } from './lens.ts';

/** A Hold begins to draw the frame this far outside its outer rail, and has it wholly after DRAW_WITHIN more. */
const DRAW_FROM = { awake: 760, asleep: 470 } as const;
const DRAW_WITHIN = 380;
/** A freed Hold draws only this much of it. */
const FREED_DRAW = 0.55;
const FIGHT_MOVE_RATE = 3.6;

/** Seconds of the relish after a flipper launch over which it fades. */
const RELISH_FADE = 0.7;

/** `relishLeft` is the seconds left of enjoying a flipper launch. */
export function framePlay(world: World, relishLeft: number, viewer: Viewer): Framing {
  const framing = frameTravel(world, relishLeft, viewer);
  const drawn = strongestDraw(world);
  if (!drawn) return framing;
  const { hold, share } = drawn;
  const fight = frameFight(world, hold, viewer);
  for (const key of ['x', 'y', 'distance', 'tilt', 'turn'] as const)
    framing[key] = mix(framing[key], fight[key], share);
  framing.moveRate = mix(framing.moveRate, FIGHT_MOVE_RATE, share);
  return framing;
}

/** Looks where you are going, sits back as you quicken, and leans down when all is quiet. */
function frameTravel(world: World, relishLeft: number, viewer: Viewer): Framing {
  const { top } = world;
  const { aspect, isCalm } = viewer;
  const isTall = isUpright(viewer);
  const speed = Math.hypot(top.vx, top.vy);
  const room = isTall ? mix(1.45, 1, clamp((aspect - 0.45) / 0.35, 0, 1)) : 1;
  const haste = smoothstep((speed - 180) / 620);
  const relish = isCalm ? 0 : smoothstep(relishLeft / RELISH_FADE);
  const lead = (isCalm ? 0.22 : 0.36 + relish * 0.16) * Math.min(1, 620 / (speed || 1));
  // Up the table there is more to see, so the lens tips toward it.
  const upward = clamp(-top.vy / 700, -1, 1);
  const framing: Framing = {
    x: top.x + top.vx * lead,
    y: top.y + top.vy * lead - 40,
    distance: (1080 + (isCalm ? 160 : 430) * haste + 260 * relish) * room,
    tilt: (isTall ? 0.62 : 0.86) + (isCalm ? 0 : upward * 0.1 * haste + relish * 0.05) - 0.06 * haste,
    turn: isCalm ? 0 : clamp(top.vx / 700, -1, 1) * -0.05,
    moveRate: 4.6,
    turnRate: 2.2,
  };
  const rail = riddenRail(world);
  if (rail && !rail.holdId) {
    framing.x += (rail.x - top.x) * 0.5;
    framing.y += (rail.y - top.y) * 0.5;
  }
  return framing;
}

/** A Hold draws the frame to itself as you come near, whether or not it is awake. The one that draws hardest has it. */
function strongestDraw(world: World): { hold: Hold; share: number } | undefined {
  const { top } = world;
  let strongest: Hold | undefined;
  let most = 0;
  for (const hold of world.holds) {
    const reach = outerRailOf(hold) + (hold.awake ? DRAW_FROM.awake : DRAW_FROM.asleep);
    const share =
      smoothstep((reach - Math.hypot(hold.x - top.x, hold.y - top.y)) / DRAW_WITHIN) *
      (hold.freedAt === undefined ? 1 : FREED_DRAW);
    if (share > most) {
      most = share;
      strongest = hold;
    }
  }
  return strongest && { hold: strongest, share: most };
}

/** The Hold and the top together, as near as they allow. */
function frameFight({ top }: World, hold: Hold, viewer: Viewer): Pose {
  const { aspect, isCalm } = viewer;
  const isTall = isUpright(viewer);
  const outerRail = outerRailOf(hold);
  const dx = top.x - hold.x;
  const dy = top.y - hold.y;
  const lead = isCalm ? 0 : 0.08;
  const pose: Pose = {
    x: hold.x + dx * (isTall ? 0.42 : 0.3) + top.vx * lead,
    y: hold.y + dy * (isTall ? 0.42 : 0.3) + top.vy * lead,
    distance: 0,
    tilt: isTall ? 0.5 : hold.awake ? 0.72 : 0.86,
    turn: isCalm ? 0 : clamp(dx / outerRail, -1, 1) * 0.09,
  };
  const subjects: Subject[] = [
    { x: hold.x, y: hold.y, r: isTall ? 175 : outerRail * 0.94 },
    { x: top.x, y: top.y, r: isTall ? 120 : 105 },
  ];
  const [nearest, furthest] = isTall ? [1500, 3400] : [1180, 2300];
  pose.distance = clamp(distanceToSee(subjects, pose, aspect, 0.9, 0.8), nearest!, furthest!);
  // What you hold and how you spin is read along one edge, so the table sits a little toward the other.
  pose.y += pose.distance * LENS_TANGENT * (isTall ? -0.16 : 0.13);
  return pose;
}
