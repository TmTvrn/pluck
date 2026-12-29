// Somebody new at home: it comes down out of the sky onto its stand, and its slice of the island takes on its colour.
import { during, smoothBetween } from '../../math/index.ts';
import type { World } from '../../engine/model/index.ts';
import { HOME_LAND, SEATS, homeOf, sliceOf } from '../home/index.ts';
import type { HomeScenery } from '../home/view/index.ts';
import { PALE } from '../home/view/index.ts';
import type { Film, Scene } from './theatre.ts';
import { passes } from './theatre.ts';

/** Seconds from one to the next, until it is down, and for all of it. */
const NEXT = 0.55;
const DOWN = 1.15;

export function arriving(
  world: World,
  home: HomeScenery,
  lands: readonly string[],
  now: () => Film | undefined,
  ends: () => void,
): Scene {
  const lasts = DOWN + 1.75 + NEXT * (lands.length - 1);
  const { paint } = world;
  const { x0, y0 } = HOME_LAND.bounds;
  const which = lands.map((land) => SEATS.findIndex((seat) => seat.land === land));
  const toys = lands.map((land) => home.toys.find(({ soul }) => soul.seat.land === land));
  const full = Float32Array.from(paint.amount);
  // Looked at together, from where all of them can be seen.
  const middle = which.reduce(
    (sum, i) => ({ x: sum.x + SEATS[i]!.x / which.length, y: sum.y + SEATS[i]!.y / which.length }),
    { x: 0, y: 0 },
  );
  const wide = lands.length > 1 ? 1500 : 860;
  const at = lands.length > 1 ? { x: middle.x * 0.5, y: middle.y * 0.5 } : middle;
  let from: Film | undefined;
  const show = (t: number): void => {
    which.forEach((i, k) => (PALE.value[i] = 1 - smoothBetween(DOWN, DOWN + 0.6, t - k * NEXT)));
    for (let i = 0; i < paint.amount.length; i++) {
      const x = x0 + ((i % paint.columns) + 0.5) * paint.cell;
      const y = y0 + (Math.floor(i / paint.columns) + 0.5) * paint.cell;
      const k = which.indexOf(sliceOf(x, y));
      if (k < 0 || Math.hypot(x, y) < 150) continue;
      const seat = SEATS[which[k]!]!;
      const reach = Math.max(0, t - k * NEXT - DOWN) * 900;
      paint.amount[i] = Math.hypot(x - seat.x, y - seat.y) < reach ? full[i]! : 0;
    }
  };
  show(0);
  return {
    name: 'arriving',
    lasts,
    holds: true,
    deaf: 0.4,
    ends() {
      paint.amount.set(full);
      PALE.value.fill(0);
      for (const toy of toys) if (toy) Object.assign(toy.move, { up: 0, squash: 0 });
      ends();
    },
    film({ t, calm }) {
      from ??= now();
      if (!from) return undefined;
      const share = during(0, 0.75, lasts - 0.75, lasts, t) * (calm ? 0.4 : 1);
      const eye = [at.x + 40, 330 + wide * 0.12, at.y + wide];
      const to = [at.x, 100, at.y];
      const mix = (a: readonly number[], b: readonly number[]): [number, number, number] =>
        [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * share) as [number, number, number];
      return { eye: mix(from.eye, eye), at: mix(from.at, to), share: 1 };
    },
    pose(moment, tells) {
      const { t, calm } = moment;
      show(t);
      toys.forEach((toy, k) => {
        if (!toy) return;
        const { x, y, land } = toy.soul.seat;
        const age = t - k * NEXT;
        const falls = Math.min(1, Math.max(0, (age - DOWN + 0.75) / 0.75));
        const since = age - DOWN;
        toy.move.up =
          (1 - falls * falls) * (calm ? 260 : 760) + (since > 0 ? hop(since) * (calm ? 12 : 46) : 0);
        toy.move.squash =
          since > 0 ? 0.5 * Math.exp(-6 * since) * Math.cos(since * 22) : falls > 0 ? -0.12 : 0;
        if (!passes(moment, k * NEXT + DOWN)) return;
        const it = homeOf(world).residents.find(({ seat }) => seat.land === land)!;
        Object.assign(it, { since: 0, force: 0.5 });
        tells.push({ type: 'land', x, y, size: 1 }, { type: 'bloom', x, y, size: 380 });
        tells.push({ type: 'chime', x, y, n: 3 + k, size: 0.6 });
      });
      return undefined;
    },
  };
}

/** Two small hops when it is down. */
const hop = (since: number): number =>
  since < 0.42
    ? Math.sin((since / 0.42) * Math.PI)
    : since < 0.7
      ? 0.4 * Math.sin(((since - 0.42) / 0.28) * Math.PI)
      : 0;
