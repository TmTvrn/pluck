// What a wind-up was for: a Hold's acts, at the moment they let rip.
import { TAU, clamp, pointAt } from '../../../../math/index.ts';
import type { Hold } from '../../../model/index.ts';
import type { LandLook } from '../../../theme/index.ts';
import { LAND_LOOK, POWER_COLOR } from '../../../theme/index.ts';
import { startRipple } from '../../ground/index.ts';
import { between, chance } from '../pieces/index.ts';
import type { ReactionContext, Reactions } from './context.ts';
import { shedCrumbs } from './hold-walls.ts';

export const HOLD_ACT_REACTIONS: Reactions = {
  act(event, context) {
    const hold = context.findHold(event.holdId);
    const reaction = ACT_REACTIONS[event.act];
    if (!hold || !reaction) return;
    const { top } = context.world;
    const nearness = clamp(1.3 - Math.hypot(event.x - top.x, event.y - top.y) / 900, 0.3, 1);
    reaction({ hold, x: event.x, y: event.y, nearness, holdLand: LAND_LOOK[hold.land] }, context);
  },
};

interface Act {
  hold: Hold;
  /** Where it strikes. */
  x: number;
  y: number;
  /** 1 close to the top, 0.3 far away. */
  nearness: number;
  holdLand: LandLook;
}

type ActReaction = (act: Act, context: ReactionContext) => void;

/** The ground leans in. */
const inhale: ActReaction = ({ hold }) =>
  startRipple(hold.x, hold.y, hold.reach * 0.85, hold.organ.r, 90, -14, 1.1, 0, 1.4);
const draw: ActReaction = ({ hold }) =>
  startRipple(hold.x, hold.y, hold.reach * 0.85, hold.organ.r, 90, -9, 0.5, 0, 1.4);

const blow: ActReaction = ({ hold, nearness, holdLand }, { debris, feel }) => {
  const { x, y, organ, reach } = hold;
  debris.puff(x, y, holdLand, {
    count: 34,
    speed: 620,
    startRadius: organ.r + 30,
    direction: organ.facing,
  });
  startRipple(x, y, organ.r, reach * 0.9, 80, 16, 1);
  feel.tremble(2.6 * nearness, 0.5, organ.facing);
  feel.shove(organ.facing, 2.4 * nearness);
};

const pulse: ActReaction = ({ hold, nearness }, context) => {
  startRipple(hold.x, hold.y, hold.organ.r, hold.reach, 64, 15, 1);
  shedCrumbs(hold, 10, context);
  context.feel.tremble(2.2 * nearness, 0.22);
  context.feel.punchZoom(0.006 * nearness);
};

const shockwave: ActReaction = ({ hold, nearness, holdLand }, context) => {
  const { x, y, organ, reach } = hold;
  startRipple(x, y, organ.r, reach, 60, 18, 0.9);
  startRipple(x, y, organ.r, reach * 0.7, 40, 10, 0.9, 0.12);
  shedCrumbs(hold, 18, context);
  context.debris.puff(x, y, holdLand, { count: 24, speed: 380, startRadius: organ.r + 40 });
  context.feel.tremble(4.4 * nearness, 0.45);
};

const yank: ActReaction = ({ x, y, nearness, holdLand }, { debris, feel }) => {
  startRipple(x, y, 360, 24, 60, -18, 0.45, 0, 1.3);
  debris.puff(x, y, holdLand, { count: 16, speed: 90, startRadius: 120 });
  feel.tremble(3 * nearness, 0.3);
};

const chew: ActReaction = (act, context) => {
  const { facing } = act.hold.organ;
  slam({ ...act, ...pointAt(act.hold, facing, 120) }, 1.2, context);
  context.feel.freeze(0.05);
};

/** A hand comes down. Close to the organ it has no room to swing. */
const strike: ActReaction = (act, context) => {
  const reach = Math.hypot(act.x - act.hold.x, act.y - act.hold.y);
  slam(act, reach > 40 ? 1 : 0.5, context);
};

const release: ActReaction = ({ x, y, nearness }, { feel }) => {
  startRipple(x, y, 20, 320, 40, 9, 0.7);
  feel.tremble(2.4 * nearness, 0.26);
};

const skip: ActReaction = ({ hold }) =>
  startRipple(hold.x, hold.y, hold.organ.r * 2.4, hold.organ.r, 40, -8, 0.6);

/** The Still offers you the last crystal: a slow swell, and green motes going up all round it. */
const offer: ActReaction = ({ hold }, { debris }) => {
  startRipple(hold.x, hold.y, hold.organ.r, 440, 90, 4, 2.6);
  for (let i = 0; i < 6; i++) {
    const { x, y } = pointAt(hold, (i * TAU) / 6 + chance(), hold.organ.r + 26);
    const life = between(2.4, 3.6);
    debris.glints.add(x, 4, y, 0, 10, 0, 3, 3, 3, life, POWER_COLOR.mend, 'rise', i * 0.12, 1.5);
  }
};

/** Keyed as the game says it: the plain name as an act begins, the name with '!' as it lets rip. Those left out speak for themselves. */
const ACT_REACTIONS: Record<string, ActReaction | undefined> = {
  offer,
  'inhale!': inhale,
  'draw!': draw,
  'blow!': blow,
  'pulse!': pulse,
  'race!': pulse,
  'shriek!': shockwave,
  'fist!': shockwave,
  'yank!': yank,
  'chew!': chew,
  'tap!': strike,
  'sweep!': strike,
  'reach!': strike,
  'fence!': release,
  'fling!': release,
  'spit!': release,
  'skip!': skip,
};

/** Something heavy hits the ground. */
function slam(
  { x, y, nearness, holdLand }: Act,
  force: number,
  { debris, rings, feel }: ReactionContext,
): void {
  startRipple(x, y, 14, 330 * force, 40, 13 * force, 0.8);
  debris.puff(x, y, holdLand, { count: 14 * force, speed: 340, startRadius: 24 });
  rings.add({
    x,
    y,
    height: 0,
    from: 24,
    to: 96 * force,
    thickness: 12 * force,
    life: 0.4,
    color: holdLand.hold,
  });
  debris.spray(debris.crumbs, x, y, {
    count: 7 * force,
    speed: [90, 280],
    lift: [120, 340],
    size: [2.6, 5],
    life: [0.7, 1.4],
    colors: [holdLand.hold, holdLand.ridge],
    startRadius: 24,
  });
  feel.tremble(4 * force * nearness, 0.32);
}
