// The top runs into a Hold. Soft things bounce it; a hard enough run cracks a cell, or hurts an organ that is open.
import type { HoldImpact, Organ, Top, World } from '../../model/index.ts';
import { damageCell, damageOrgan } from '../holds/index.ts';
import type { MotionNotes } from '../top/index.ts';
import { addSpin, makeNoise } from '../top/index.ts';

/** How it leaves: never slower than `least`, else this share of the speed it came in at. */
const BOUNCE = { least: 170, restitution: 0.68, organ: 320 } as const;
/** Closing speeds that do harm, the speed the top is thrown back at, and seconds until it can do harm again. */
const RAM = {
  cell: { speed: 600, back: 520, rest: 0.3 },
  organ: { speed: 420, back: 760, rest: 0.9 },
} as const;
/** Bumps closer together than this, in seconds, are one bump to the ear. */
const QUIET = 0.09;

/** Sideways kick from the top's own turning, as a share of its speed. */
const SIDESTEP = { share: 0.17, most: 110 } as const;

export function bounceOffHold(world: World, motion: MotionNotes, impact: HoldImpact): void {
  const top = world.top;
  const { nx, ny } = impact;
  const closing = -(top.vx * nx + top.vy * ny);
  if (closing < -1) return;
  const speedBefore = Math.hypot(top.vx, top.vy);
  const isQuiet = motion.bumpQuietLeft > 0;
  motion.bumpQuietLeft = QUIET;

  const back = ram(world, motion, impact, closing);
  top.vx += nx * (back + closing);
  top.vy += ny * (back + closing);
  sidestep(top, nx, ny);
  top.surgeLeft = 0;
  if (closing > 60) motion.sinceBounce = 0;
  if (isQuiet) return;
  world.events.push({ type: 'bump', x: impact.x, y: impact.y, nx, ny, speed: Math.max(0, closing) });
  if (speedBefore > 300) makeNoise(world, impact.x, impact.y, 0.3);
}

/** Does whatever harm the run was hard enough for. Returns how fast the top is thrown back. */
function ram(world: World, motion: MotionNotes, impact: HoldImpact, closing: number): number {
  const bounce = Math.max(BOUNCE.least, closing * BOUNCE.restitution);
  const isRested = motion.ramRestLeft <= 0;
  if (impact.kind === 'cell') {
    if (closing <= RAM.cell.speed || !isRested) return bounce;
    motion.ramRestLeft = RAM.cell.rest;
    damageCell(world, impact.hold, impact.cell, 1);
    addSpin(world, 0.02);
    makeNoise(world, impact.x, impact.y, 0.8);
    return Math.max(bounce, RAM.cell.back);
  }
  const { organ } = impact.hold;
  if (!canBeHurt(organ) || closing <= RAM.organ.speed || !isRested) return Math.max(bounce, BOUNCE.organ);
  motion.ramRestLeft = RAM.organ.rest;
  const hpBefore = organ.hp;
  damageOrgan(world, impact.hold, 1, impact.x, impact.y);
  if (organ.hp < hpBefore) addSpin(world, 0.08);
  makeNoise(world, impact.x, impact.y, 1);
  return RAM.organ.back;
}

/** An organ takes harm while it is open wide enough, or stunned. */
export const canBeHurt = (organ: Organ): boolean => organ.open > 0.35 || organ.stunLeft > 0;

/** The top is turning, so it always walks a little to the same side off whatever it touches (up from a floor, to the right): more when it spins fast. */
export function sidestep(top: Top, nx: number, ny: number): void {
  const speed = Math.hypot(top.vx, top.vy);
  const step = Math.min(SIDESTEP.most, speed * SIDESTEP.share) * (0.25 + 0.75 * top.spin);
  top.vx += -ny * step;
  top.vy += nx * step;
}
