// OWNER: Anatomist. Shots that are not yours, rings along the ground, minions, and what they do to the top.
import type { Minion, World } from '../types.ts';
export function updateHostiles(w: World, dt: number): void { for (const s of w.shots) if (!s.mine) { s.x += s.vx * dt; s.y += s.vy * dt; s.age += dt; } w.shots = w.shots.filter((s) => s.age < s.life); }
export function traceMinions(_w: World, _x0: number, _y0: number, _x1: number, _y1: number, _radius: number): { minion: Minion; t: number; x: number; y: number } | undefined { return undefined; }
export function damageMinion(_w: World, _m: Minion, _amount: number, _vx = 0, _vy = 0): void {}
