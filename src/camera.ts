// OWNER: Guide. Where we look from.
import type { Camera, GameEvent, World } from './types.ts';
export const makeCamera = (w: World): Camera => ({ x: w.top.x, y: w.top.y, distance: 1450, tilt: 0.7, turn: 0, vx: 0, vy: 0 });
export function updateCamera(c: Camera, w: World, _e: readonly GameEvent[], dt: number, _aspect: number, _calm: boolean): void { const k = Math.min(1, dt * 3); c.x += (w.top.x * 0.5 - c.x) * k; c.y += (w.top.y * 0.5 - c.y) * k; }
