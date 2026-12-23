// OWNER: Mechanic. Bumpers, slings, flippers and the rest: how they move, and what they do to whatever hits them.
import type { World } from '../types.ts';
export function updateParts(w: World, dt: number): void { for (const p of w.parts) p.lit = Math.max(0, p.lit - dt * 2.5); }
