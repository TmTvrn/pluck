// How each act of a Hold announces itself while it winds up. One entry per act, keyed by the name the game gives it.
// An act without an entry (aim, draw, skip, spit, chew, glare, fling, offer) is told by the body and the dust.
import type { Vec } from '../../../../math/index.ts';
import { TAU, angleOf, pointAt } from '../../../../math/index.ts';
import type { Hold } from '../../../model/index.ts';
import type { Gap, WarningPen } from './pen.ts';
import { ARROW_SPACING, HEAT, lampColor } from './pen.ts';

export interface WindUp {
  hold: Hold;
  /** 0..1; it strikes at 1. */
  progress: number;
}

type ActWarning = (pen: WarningPen, windUp: WindUp) => void;

/** Hands reach no further round a Hold than this. */
const HAND_REACH = 372;
/** The palm of a sweep covers this much of a circle, in radians. */
const SWEEP_WIDTH = 1.7;
/** Which joint of the Still is its ear. */
const STILL_EAR = 3;

const isStill = (hold: Hold): boolean => hold.kind === 'still';

const headingToTop = (pen: WarningPen, hold: Hold): number => {
  const { top } = pen.frame.world;
  return angleOf(top.x - hold.x, top.y - hold.y);
};
/** Hands come down on the circle the top is on. */
const handRadius = (pen: WarningPen, hold: Hold): number => {
  const { top } = pen.frame.world;
  return Math.min(Math.hypot(top.x - hold.x, top.y - hold.y), HAND_REACH);
};
/** Where a hand will come down. */
const target = ({ memory, x, y }: Hold): Vec => ({ x: memory.targetX ?? x, y: memory.targetY ?? y });
const ear = (hold: Hold): Vec => hold.joints[isStill(hold) ? STILL_EAR : 0] ?? hold;
/** Just outside everything the Hold is made of. */
const outside = (hold: Hold): number => (hold.memory.extent ?? hold.organ.r) + 34;

/** `count` ways through, spread evenly. `offset` is in shares of the space between two. */
const evenGaps = (count: number, turn: number, offset: number, halfWidth: number): Gap[] =>
  Array.from({ length: count }, (_, i) => ({ angle: turn + ((i + offset) * TAU) / count, halfWidth }));

const tap: ActWarning = (pen, { hold, progress }) => pen.strikeZone(target(hold), 54, progress);

/** The hand will close here. */
const reach: ActWarning = (pen, { hold, progress }) => {
  pen.strikeZone(target(hold), 48, progress);
  pen.brackets(target(hold), progress, progress > 0.8);
};

const sweep: ActWarning = (pen, { hold, progress }) => {
  const radius = handRadius(pen, hold);
  const direction = hold.memory.dir ?? 1;
  const towardTop = headingToTop(pen, hold);
  const middle = progress < 0.6 ? towardTop : (hold.memory.aimAngle ?? towardTop);
  const count = Math.round((SWEEP_WIDTH * radius) / ARROW_SPACING);
  for (let i = 0; i < count; i++) {
    const angle = middle + direction * (-SWEEP_WIDTH / 2 + (SWEEP_WIDTH * (i + 0.5)) / count);
    pen.arrow(pointAt(hold, angle, radius), angle + (direction * Math.PI) / 2, {
      width: 1.2,
      length: 1,
      isLit: i < progress * count,
      color: lampColor(progress),
    });
  }
};

/** Two rows closing on each other along the circle. */
const closeIn =
  (halfWidth: number): ActWarning =>
  (pen, { hold, progress }) => {
    const radius = handRadius(pen, hold);
    const middle = hold.memory.aimAngle ?? headingToTop(pen, hold);
    for (const side of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const place = pointAt(hold, middle + side * (halfWidth - i * 0.08), radius);
        pen.arrow(place, middle + side * halfWidth - (side * Math.PI) / 2, {
          width: 1.3,
          length: 1.1,
          isLit: i < progress * 3.2,
        });
      }
  };

const fist: ActWarning = (pen, { hold, progress }) => {
  const turn = hold.memory.turn ?? 0;
  const gaps = isStill(hold) ? evenGaps(3, turn + Math.PI / 3, 0.5, 0.27) : evenGaps(5, turn, 0.5, 0.27);
  pen.pulseRing(hold, 156, progress, gaps, outside(hold));
};

const shriek: ActWarning = (pen, { hold, progress }) => {
  const radius = Math.max(90, outside(hold));
  const gaps = evenGaps(4, headingToTop(pen, hold) + 0.5, 0, 0.3);
  pen.pulseRing(hold, radius, progress, gaps, outside(hold) + 34);
};

/** A standing chamber shelters what is behind it. */
const pulse: ActWarning = (pen, { hold, progress }) => {
  const turn = hold.memory.turn ?? 0;
  if (isStill(hold)) {
    pen.pulseRing(hold, 180, progress, evenGaps(3, turn, 0.5, 0.3), 330);
    return;
  }
  const isRace = hold.organ.act === 'race';
  const gaps = evenGaps(5, turn, isRace ? 0.5 : 0, 0.27);
  if (!isRace)
    gaps.forEach((gap, chamber) => (gap.halfWidth = hold.cells[chamber * 3]!.hp > 0 ? 0.01 : 0.33));
  pen.pulseRing(hold, 142, progress, gaps, 268);
};

const inhale: ActWarning = (pen, { hold, progress }) => {
  for (const side of [-0.36, 0, 0.36])
    for (let i = 0; i < 4; i++) {
      const direction = hold.organ.facing + side;
      pen.arrow(pointAt(hold, direction, 330 - i * 34), direction + Math.PI, {
        width: 1.15 - i * 0.08,
        length: 1.15 - i * 0.08,
        isLit: i < progress * 4.4,
      });
    }
};

const blow: ActWarning = (pen, { hold, progress }) => {
  for (let row = 0; row < 6; row++) {
    const direction = hold.organ.facing + ((row - 2.5) * 1.7) / 5;
    for (let i = 0; i < 4; i++)
      pen.arrow(pointAt(hold, direction, 214 + i * 30), direction, {
        width: 0.95,
        length: 0.95,
        isLit: i < progress * 4.4,
        color: lampColor(progress),
      });
  }
};

const yank: ActWarning = (pen, { hold, progress }) => {
  for (let row = 0; row < 8; row++) {
    const angle = (row * TAU) / 8;
    for (let i = 0; i < 2; i++)
      pen.arrow(pointAt(ear(hold), angle, 150 - i * 34 - 26 * progress), angle + Math.PI, {
        width: 1,
        length: 1,
        isLit: i < progress * 2.3,
        clearance: 38,
      });
  }
};

const prick: ActWarning = (pen, { hold, progress }) =>
  pen.strikeZone(ear(hold), 92 - 34 * progress, progress);

/** A row of arrows runs out along its horn. Only the Listener answers. */
const answer: ActWarning = (pen, { hold, progress }) => {
  const { phase } = hold.organ;
  if (phase <= 0) return;
  const { x, y } = hold.joints[0] ?? hold;
  for (const side of phase > 1 ? [-0.24, 0, 0.24] : [-0.13, 0.13]) {
    const direction = angleOf(x - hold.x, y - hold.y) + side;
    for (let i = 0; i < 6; i++)
      pen.arrow(pointAt(hold, direction, outside(hold) + i * 34), direction, {
        width: 0.85,
        length: 0.95,
        isLit: i < progress * 6.3,
        color: HEAT,
        glow: 0.8,
        clearance: 38,
      });
  }
};

export const ACT_WARNINGS: Record<string, ActWarning | undefined> = {
  tap,
  reach,
  sweep,
  pinch: closeIn(0.5),
  fence: closeIn(0.65),
  fist,
  shriek,
  pulse,
  race: pulse,
  inhale,
  blow,
  yank,
  prick,
  answer,
};
