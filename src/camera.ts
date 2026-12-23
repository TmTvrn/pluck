// OWNER: Cartographer. Frames the castle and the ship in a fight; leads and pulls back in flight.
import type { Camera, GameEvent, World } from './types.ts';
export const makeCamera = (w: World): Camera => ({ x: w.ship.x, y: w.ship.y, zoom: 1, vx: 0, vy: 0 });
export function updateCamera(c: Camera, w: World, _events: readonly GameEvent[], dt: number): void { const k = Math.min(1, dt * 4); const px = c.x; const py = c.y; c.x += (w.ship.x - c.x) * k; c.y += (w.ship.y - c.y) * k; if (dt) { c.vx = (c.x - px) / dt; c.vy = (c.y - py) / dt; } }
