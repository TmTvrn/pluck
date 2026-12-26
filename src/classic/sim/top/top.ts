import { pointAt } from '../../../math/index.ts';
import type { Rail, Top } from '../../model/index.ts';
import { railRadiusAt } from './rails.ts';
import { SPIN } from './spin.ts';

/** The top's radius on the ground. */
export const TOP_RADIUS = 24;
/** Crystals it can carry at once. */
export const CARRY_LIMIT = 3;

export function makeTop(rail: Rail, angle: number): Top {
  return {
    ...pointAt(rail, angle, railRadiusAt(rail, angle)),
    vx: 0,
    vy: 0,
    facing: angle + Math.PI,
    mode: 'rail',
    railId: rail.id,
    angle,
    orbit: 0,
    spin: SPIN.start,
    totalTurn: 0,
    wobble: 0,
    safeFor: 0,
    surgeLeft: 0,
    surgeCooldown: 0,
    fieldUp: false,
    fieldTime: 0,
    breath: 1,
    held: [],
    recoil: 0,
  };
}

/** Out of phase: the bore's dash passes through cells, shots and rails alike. */
export const isPiercing = (top: Top): boolean => top.worn?.power === 'bore' && top.worn.left > 0;
