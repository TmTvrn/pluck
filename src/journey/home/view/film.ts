// The camera at home. It stands before the whole island for the title, and comes nearer once you play: never so near that
// you lose sight of where everybody lives.
import { smoothBetween } from '../../../math/index.ts';
import type { World } from '../../../engine/model/index.ts';
import type { Film } from '../../../engine/view/index.ts';

export const TITLE = { eye: [150, 650, 1720], at: [0, 82, 30] } as const;

const seen = new WeakMap<World, { x: number; y: number }>();

export function filmAt(world: World, dt: number, time: number, calm: boolean): Film {
  const { top, phase, phaseTime } = world;
  let at = seen.get(world);
  if (!at) seen.set(world, (at = { x: top.x, y: top.y }));
  const share = 1 - Math.exp(-3.2 * dt);
  at.x += (top.x - at.x) * share;
  at.y += (top.y - at.y) * share;
  // On the title it sways a little, as if it stood in a boat.
  const sway = calm ? 0 : Math.sin(time * 0.22);
  const near = phase === 'title' ? 0 : smoothBetween(0, 1.4, phaseTime);
  const [x, y] = [at.x * 0.5, 30 + at.y * 0.56];
  const eye = [x + 40, 760, y + 1240] as const;
  const mix = (a: number, b: number): number => a + (b - a) * near;
  return {
    eye: [
      mix(TITLE.eye[0] + 120 * sway, eye[0]),
      mix(TITLE.eye[1] + 18 * Math.sin(time * 0.31), eye[1]),
      mix(TITLE.eye[2], eye[2]),
    ],
    at: [mix(TITLE.at[0], x), mix(TITLE.at[1], 26), mix(TITLE.at[2], y)],
    share: 1,
  };
}
