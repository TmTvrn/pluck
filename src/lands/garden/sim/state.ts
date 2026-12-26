// What this land has besides thieves and its creature: flowers that throw you and winds that carry you. Plain data, made
// fresh with every new game and kept beside its world.
import type { Vec } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import type { Course } from './land.ts';
import { COURSES, CUPS } from './land.ts';

export interface Cup extends Vec {
  to?: Vec;
  /** At the rim of the Bud's bowl: folded until it wakes. */
  isRim: boolean;
  isOpen: boolean;
  /** Seconds since you rolled in, or -1; which way you came; and seconds until it takes you again. */
  held: number;
  came: number;
  /** You came in fast: it throws you farther. */
  isFast: boolean;
  rest: number;
  /** You must leave it before it takes you again. */
  isLeft: boolean;
  /** 1 just after it has thrown something, then less. For the picture. */
  flung: number;
}

export interface Wind extends Course {
  /** Points the same distance apart, each with the way the wind goes there. */
  points: readonly (Vec & { tx: number; ty: number })[];
  step: number;
  box: readonly [number, number, number, number];
  /** 1 or -1, and 0..1 how hard it blows. */
  way: 1 | -1;
  strength: number;
  /** How far the pollen in it has drifted. For the picture. */
  drift: number;
}

/** You in the air. */
export interface Flight {
  from: Vec;
  to: Vec;
  /** Seconds, and how long it takes. */
  since: number;
  lasts: number;
  /** It was aimed at something: a thief it goes on finding while he runs, or a place. Steer aside and it is up to you. */
  isAimed: boolean;
  prey?: Foe;
  /** Diving: from how high. */
  dives: number;
  /** Flowers in a row without touching the ground between. */
  hops: number;
}

/** What a thief of this land remembers. */
export interface Mind {
  /** The puffball: how near it is to sneezing. The kite: 1 as a bolt goes by under it, then less. */
  tickled: number;
  /** Seconds since it was thrown into the air, for the picture. */
  tossed: number;
  /** Where it hangs along its wind. */
  wind: number;
  along: number;
  isKicked: boolean;
}

export interface Toys {
  cups: Cup[];
  winds: Wind[];
  flight?: Flight;
  /** Which wind you are in, or -1; and whether it carries you: it does unless you push against it. */
  inside: number;
  isRiding: boolean;
  /** You came down this tick. */
  landed?: Vec & { isDive: boolean; r: number };
  /** Your shots that the wind has lifted. */
  lifted: WeakSet<object>;
  minds: Map<number, Mind>;
  hops: number;
}

const all = new WeakMap<World, Toys>();

export function toysOf(world: World): Toys {
  let toys = all.get(world);
  if (!toys) {
    toys = {
      cups: CUPS.map(({ x, y, to, isRim = false }) => ({
        x,
        y,
        ...(to && { to }),
        isRim,
        isOpen: !isRim,
        held: -1,
        came: 0,
        isFast: false,
        rest: 0,
        isLeft: true,
        flung: 0,
      })),
      winds: COURSES.map(lay),
      inside: -1,
      isRiding: false,
      lifted: new WeakSet(),
      minds: new Map(),
      hops: 0,
    };
    all.set(world, toys);
  }
  return toys;
}

export function mindOf(toys: Toys, id: number): Mind {
  let mind = toys.minds.get(id);
  if (!mind) {
    mind = { tickled: 0, tossed: -1, wind: -1, along: 0, isKicked: false };
    toys.minds.set(id, mind);
  }
  return mind;
}

/** A smooth line through its points, cut into even steps. */
export function lay(course: Course): Wind {
  const { through, isLoop, half } = course;
  const n = through.length;
  const at = (i: number): readonly [number, number] =>
    isLoop ? through[((i % n) + n) % n]! : through[Math.max(0, Math.min(n - 1, i))]!;
  const fine: Vec[] = [];
  for (let i = 0; i < (isLoop ? n : n - 1); i++)
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const mix = (j: 0 | 1): number =>
        0.5 *
        (2 * b[j] +
          (c[j] - a[j]) * t +
          (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
          (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
      fine.push({ x: mix(0), y: mix(1) });
    }
  const last = isLoop ? at(0) : at(n - 1);
  fine.push({ x: last[0], y: last[1] });
  const long = fine.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p.x - fine[i - 1]!.x, p.y - fine[i - 1]!.y) : 0),
    0,
  );
  const count = Math.round(long / 26);
  const step = long / count;
  const even: Vec[] = [];
  let [done, i] = [0, 1];
  for (let k = 0; k <= count; k++) {
    let far = Math.hypot(fine[i]!.x - fine[i - 1]!.x, fine[i]!.y - fine[i - 1]!.y);
    while (done + far < k * step && i < fine.length - 1) {
      done += far;
      i++;
      far = Math.hypot(fine[i]!.x - fine[i - 1]!.x, fine[i]!.y - fine[i - 1]!.y);
    }
    const t = far ? Math.min(1, (k * step - done) / far) : 0;
    even.push({
      x: fine[i - 1]!.x + (fine[i]!.x - fine[i - 1]!.x) * t,
      y: fine[i - 1]!.y + (fine[i]!.y - fine[i - 1]!.y) * t,
    });
  }
  // A loop ends where it begins: once is enough.
  if (isLoop) even.pop();
  const m = even.length;
  const points = even.map((p, k) => {
    const a = isLoop ? even[(k + m - 1) % m]! : even[Math.max(0, k - 1)]!;
    const b = isLoop ? even[(k + 1) % m]! : even[Math.min(m - 1, k + 1)]!;
    const wide = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { ...p, tx: (b.x - a.x) / wide, ty: (b.y - a.y) / wide };
  });
  const [xs, ys] = [points.map(({ x }) => x), points.map(({ y }) => y)];
  return {
    ...course,
    points,
    step,
    box: [Math.min(...xs) - half, Math.min(...ys) - half, Math.max(...xs) + half, Math.max(...ys) + half],
    way: 1,
    strength: course.isBud ? 0 : 1,
    drift: 0,
  };
}
