// Short ways from one place to another: the creature throws you on to the next land, and a gate at home draws you in.
import { smoothBetween } from '../../math/index.ts';
import type { Vec } from '../../math/index.ts';
import type { World } from '../../engine/model/index.ts';
import type { Film, Scene } from './theatre.ts';
import { dress, passes } from './theatre.ts';

export const FLINGS = 1.25;

/** It ducks, and up you go, out of the picture. */
export function fling(world: World, isSmall: boolean, ends: () => void): Scene {
  const { top } = world;
  const from = { x: top.x, y: top.y };
  const far = Math.hypot(from.x, from.y) || 1;
  // Beside it, wherever you were.
  const by = { x: (from.x / far) * 190, y: (from.y / far) * 190 };
  return {
    name: 'fling',
    lasts: FLINGS,
    holds: true,
    deaf: 0.15,
    ends,
    pose(moment, tells) {
      const { t, calm } = moment;
      const to = smoothBetween(0, 0.3, t);
      const up = Math.max(0, t - 0.42);
      if (passes(moment, 0.08)) tells.push({ type: 'boss-hit', x: 0, y: 0, size: isSmall ? 0.4 : 1 });
      if (passes(moment, 0.42))
        tells.push({ type: 'toss', x: by.x, y: by.y, angle: -Math.PI / 2, size: 1, n: 3 });
      return dress(top, {
        x: from.x + (by.x - from.x) * to,
        y: from.y + (by.y - from.y) * to - 200 * up,
        vx: 0,
        vy: calm ? 0 : -500 * up,
        groove: -1,
        lift: up > 0 ? 1 + 1500 * up - 260 * up * up : 0,
        turn: top.turn + t * 30,
      });
    },
  };
}

/** Into the doorway, until there is nothing but its light. */
export function through(gate: Vec, facing: number, now: () => Film | undefined, ends: () => void): Scene {
  let from: Film | undefined;
  return {
    name: 'through',
    lasts: 0.55,
    holds: true,
    deaf: 9,
    ends,
    film({ t, calm }) {
      from ??= now();
      const share = smoothBetween(0, 0.55, t) * (calm ? 0.35 : 1);
      const eye = [gate.x + Math.sin(facing) * 110, 66, gate.y + Math.cos(facing) * 110];
      const at = [gate.x, 60, gate.y];
      const mix = (a: readonly number[], b: readonly number[]): [number, number, number] =>
        [0, 1, 2].map((k) => a[k]! + (b[k]! - a[k]!) * share) as [number, number, number];
      if (!from) return undefined;
      return { eye: mix(from.eye, eye), at: mix(from.at, at), share: 1 };
    },
  };
}
