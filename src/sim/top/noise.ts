import type { World } from '../../model/index.ts';

/** Share of its loudness a noise loses each second. */
const FADE = 2.5;

/** Anything loud calls this; the Listener is always listening. A whisper does not cover a shout. */
export function makeNoise(world: World, x: number, y: number, loud: number): void {
  const stillHeard = world.noise.loud * Math.max(0, 1 - (world.time - world.noise.at) * FADE);
  if (loud < stillHeard) return;
  world.noise = { x, y, loud, at: world.time };
}
