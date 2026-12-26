// The Still's body: a piece of every other Hold, and what holds each piece in place.
import { TAU, approach, clamp, mod } from '../../../math/index.ts';
import type { Cell, Hold, Joint, Power } from '../../model/index.ts';
import {
  makeArcCell,
  makeGemCell,
  makeJoint,
  memoryOf,
  placeAt,
  poseRing,
  powerFrom,
  remember,
} from './grammar/index.ts';
import type { EarMemory, HandMemory, HandShape, MouthMemory } from './habits/index.ts';
import { giveHand, handOf, jawAngle, newEar, newHandMemory, newMouth, poseEar } from './habits/index.ts';

/** The Looker's: one ring of lids. */
const LIDS = { count: 8, r: 136, thickness: 30 };
const LID_POWERS: readonly (Power | undefined)[] = ['push', undefined, 'mend', undefined];
/** The Gulper's: seven fangs to a jaw. */
const FANGS = { count: 7, r: 25, circle: 188 };
const FANG_POWERS: readonly (Power | undefined)[] = [
  'burst',
  undefined,
  'push',
  undefined,
  'split',
  undefined,
  'bore',
];
/** The Listener's: a shell of most of a turn, winding in by `drop`. */
const SHELL = { count: 14, r: 252, drop: 22, turns: 0.86, thickness: 28 };
const SHELL_POWERS: readonly (Power | undefined)[] = [
  'push',
  undefined,
  'split',
  undefined,
  'push',
  'mend',
  undefined,
];
/** The Clutch's: three fingers, folded along the shell until they are wanted. Radii of the knuckles from the socket out. */
const FINGERS = 3;
const KNUCKLE_RADII = [28, 25, 22];
const KNUCKLES = KNUCKLE_RADII.length;
const KNUCKLE_POWERS: readonly (Power | undefined)[] = [
  undefined,
  'push',
  'burst',
  undefined,
  'split',
  'push',
  undefined,
  'bore',
  'push',
];
/** The Throb's: three chambers half way between the fingers, on tubes that grow by `swell`. */
const CHAMBERS = { count: 3, r: 32, orbit: 292, swell: 8 };
const CHAMBER_POWERS: readonly Power[] = ['push', 'burst', 'split'];

/** Which cells each piece is made of: from the first up to, but not including, the second. */
type CellSpan = readonly [from: number, to: number];
const LID_CELLS: CellSpan = [0, 8];
const JAW_CELLS: CellSpan = [8, 22];
const SHELL_CELLS: CellSpan = [22, 36];
const FINGER_CELLS: CellSpan = [36, 45];
const CHAMBER_CELLS: CellSpan = [45, 48];
const JOINTS = { firstTube: 0, ear: 3, mouth: 4, firstFinger: 5 };

/** What it lets go of as each phase begins, for good. */
export const LET_GO: readonly (readonly CellSpan[])[] = [
  [],
  [SHELL_CELLS],
  [JAW_CELLS, CHAMBER_CELLS],
  [LID_CELLS, FINGER_CELLS],
];

export interface StillMemory extends EarMemory, MouthMemory, HandMemory {
  /** Angles of the first lid, of the shell's mouth, and of the first chamber. */
  lens: number;
  shell: number;
  turn: number;
  /** Seconds into its last breath, and before it holds something out again. */
  last: number;
  offer: number;
}

const HAND: HandShape = {
  fingers: FINGERS,
  knuckles: KNUCKLES,
  firstCell: FINGER_CELLS[0],
  firstJoint: JOINTS.firstFinger,
  bones: [44, 50, 48],
  socketDistance: 270,
  socketAngle: (hold, finger) => memoryOf<StillMemory>(hold).turn + ((finger + 0.5) * TAU) / FINGERS,
  atRest: { lean: 1.4, curl: 0.22, stretch: 0.8 },
};

/** Where its ear is turned. */
export const earOf = (hold: Hold): Joint => hold.joints[JOINTS.ear]!;

export function buildStill(hold: Hold): void {
  remember<StillMemory>(hold, {
    ...newEar(hold),
    ...newMouth(),
    ...newHandMemory(hold),
    lens: 0,
    shell: 0,
    turn: 0,
    last: 0,
    offer: 0,
  });
  addLids(hold);
  addJaw(hold, 1);
  addJaw(hold, 2);
  addShell(hold);
  addFingers(hold);
  for (let i = 0; i < CHAMBERS.count; i++)
    hold.cells.push(
      makeGemCell(hold, { group: 7 + i, index: 0, r: CHAMBERS.r, hp: 3, power: CHAMBER_POWERS[i] }),
    );
  addJoints(hold);
  giveHand(hold, HAND, 4);
}

function addLids(hold: Hold): void {
  const shape = {
    group: 0,
    r: LIDS.r,
    thickness: LIDS.thickness,
    halfAngle: Math.PI / LIDS.count - 0.04,
    hp: 2,
  };
  for (let index = 0; index < LIDS.count; index++)
    hold.cells.push(makeArcCell(hold, { ...shape, index, power: powerFrom(LID_POWERS, index) }));
}

function addJaw(hold: Hold, group: 1 | 2): void {
  for (let index = 0; index < FANGS.count; index++) {
    const power = powerFrom(FANG_POWERS, index + (group - 1) * 2);
    hold.cells.push(makeGemCell(hold, { group, index, r: FANGS.r, hp: 2, power }));
  }
}

function addShell(hold: Hold): void {
  const halfAngle = (SHELL.turns * Math.PI) / SHELL.count - 0.03;
  for (let index = 0; index < SHELL.count; index++) {
    const r = SHELL.r - (SHELL.drop * (index + 0.5)) / SHELL.count;
    const power = powerFrom(SHELL_POWERS, index);
    hold.cells.push(
      makeArcCell(hold, { group: 3, index, r, thickness: SHELL.thickness, halfAngle, hp: 2, power }),
    );
  }
}

function addFingers(hold: Hold): void {
  for (let finger = 0; finger < FINGERS; finger++)
    KNUCKLE_RADII.forEach((r, index) => {
      const power = powerFrom(KNUCKLE_POWERS, finger * KNUCKLES + index);
      hold.cells.push(makeGemCell(hold, { group: 4 + finger, index, r, hp: 2, power }));
    });
}

function addJoints(hold: Hold): void {
  const radii = Array.from({ length: CHAMBERS.count }, () => 296);
  radii.push(90, 190);
  for (let finger = 0; finger < FINGERS; finger++) radii.push(30, ...KNUCKLE_RADII);
  hold.joints.push(...radii.map((r) => makeJoint(hold, r)));
}

export function poseStill(hold: Hold, dt: number): void {
  const { lens, shell, gape } = memoryOf<StillMemory>(hold);
  poseRing(hold, LID_CELLS[0], LIDS.count, lens);
  poseJaw(hold, JAW_CELLS[0], -1);
  poseJaw(hold, JAW_CELLS[0] + FANGS.count, 1);
  for (let i = 0; i < SHELL.count; i++)
    hold.cells[SHELL_CELLS[0] + i]!.angle = mod(shell + ((i + 0.5) / SHELL.count) * SHELL.turns * TAU, TAU);
  for (let i = 0; i < CHAMBERS.count; i++) poseChamber(hold, i);
  poseEar(hold, earOf(hold));
  const mouth = hold.joints[JOINTS.mouth]!;
  mouth.angle = hold.organ.facing;
  mouth.value = gape;
  handOf(hold).pose(dt);
}

function poseJaw(hold: Hold, firstCell: number, side: 1 | -1): void {
  for (let i = 0; i < FANGS.count; i++) {
    const cell = hold.cells[firstCell + i]!;
    const angle = jawAngle(hold, side, (i + 0.5) / FANGS.count);
    placeAt(cell, hold, angle, FANGS.circle);
    cell.angle = mod(angle, TAU);
  }
}

const tubeOf = (hold: Hold, chamber: number): Joint => hold.joints[JOINTS.firstTube + chamber]!;
const chamberOf = (hold: Hold, chamber: number): Cell => hold.cells[CHAMBER_CELLS[0] + chamber]!;

function poseChamber(hold: Hold, chamber: number): void {
  const angle = mod(memoryOf<StillMemory>(hold).turn + (chamber * TAU) / CHAMBERS.count, TAU);
  const tube = tubeOf(hold, chamber);
  tube.r = CHAMBERS.orbit + CHAMBERS.swell * tube.value;
  tube.angle = angle;
  placeAt(tube, hold, angle, tube.r);
  const cell = chamberOf(hold, chamber);
  cell.x = tube.x;
  cell.y = tube.y;
  cell.angle = angle;
}

/** The tubes swell with the beat, one after another. */
export function swellTubes(hold: Hold, dt: number): void {
  for (let i = 0; i < CHAMBERS.count; i++) {
    const tube = tubeOf(hold, i);
    const isWhole = chamberOf(hold, i).hp > 0;
    const swollen = isWhole ? clamp(Math.abs(hold.organ.beat) * 1.6 - i * 0.25, 0, 1) : 0;
    tube.value = approach(tube.value, swollen, 12, dt);
  }
}

const isKnuckle = (cell: number): boolean => cell >= FINGER_CELLS[0] && cell < FINGER_CELLS[1];

/** Each knuckle hangs from the one before it. */
export const knuckleBefore = (cell: number): number | undefined =>
  isKnuckle(cell) && (cell - FINGER_CELLS[0]) % KNUCKLES ? cell - 1 : undefined;

/** The knuckles beyond a broken one go with it, without a sound. True if it was a knuckle that broke. */
export function dropKnucklesBeyond(hold: Hold, broken: number, time: number): boolean {
  if (!isKnuckle(broken)) return false;
  for (let i = broken + 1; (i - FINGER_CELLS[0]) % KNUCKLES; i++) {
    const cell = hold.cells[i]!;
    if (cell.hp <= 0) continue;
    cell.hp = 0;
    cell.changedAt = time;
    cell.charge = 0;
  }
  return true;
}
