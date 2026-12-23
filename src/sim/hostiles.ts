// OWNER: Warden. Shots that are not yours (mine === false), drones, and what they do to the ship.
import type { World } from '../types.ts';
export function updateHostiles(w: World, dt: number): void { for (const s of w.shots) if (!s.mine) { s.x += s.vx * dt; s.y += s.vy * dt; s.age += dt; } w.shots = w.shots.filter((s) => s.age < s.life); }
