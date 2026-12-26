// What the Wheelhouse has besides thieves: its wheels, and the clay round Lump. Plain data, made fresh with every game and
// kept beside its world.
import type { World } from '../../../engine/model/index.ts';
import type { Course } from './land.ts';
import { COURSES } from './land.ts';

export interface Wheel extends Course {
  /** How far it has turned, and how fast it turns now. */
  turn: number;
  speed: number;
  /** 0..1 of the speed at which everything flies off. */
  share: number;
  /** Clingers holding on to it. */
  held: number;
  /** 1 just after it has flung everything off, then less. For the picture. */
  flung: number;
  /** Something keeps it from being driven: 1 not at all, 0 altogether. */
  gives: number;
}

export interface Coil {
  place: number;
  r: number;
  /** An index into TINTS. */
  tint: number;
  /** How thick the clay is all the way round, 0..1, and how long each place has been left alone. */
  thick: Float32Array;
  alone: Float32Array;
  /** 0..1 while it is being rolled out. Below 0 it is still to come. */
  grown: number;
}

/** A ring running out over the ground from where Lump landed. */
export interface Wave {
  r: number;
  hasHit: boolean;
}

export interface Works {
  wheels: Wheel[];
  coils: Coil[];
  /** How far the coils have turned. They go round with Lump's wheel. */
  waves: Wave[];
  /** Which wheel carries you, or -1. */
  riding: number;
  /** Seconds since the clay last flew from your blades. */
  sinceCurl: number;
  /** Up in the air before it lands, 0..1. For the picture. */
  hop: number;
}

const all = new WeakMap<World, Works>();

export function worksOf(world: World): Works {
  let works = all.get(world);
  if (!works) {
    works = {
      wheels: COURSES.map((course) => ({
        ...course,
        turn: 0,
        speed: course.rest,
        share: 0,
        held: 0,
        flung: 0,
        gives: 1,
      })),
      coils: [],
      waves: [],
      riding: -1,
      sinceCurl: 1,
      hop: 0,
    };
    all.set(world, works);
  }
  return works;
}

export const lumpsWheel = (works: Works): Wheel => works.wheels.at(-1)!;
