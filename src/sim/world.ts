// OWNER: Guide. Building the world, and its progress: lands, sets, checkpoints, toppling, freeing.
import { rng } from '../types.ts';
import type { Groove, Part, World } from '../types.ts';
import { makeHolds } from './holds/index.ts';
import { HOLDS, LANDS } from './places.ts';
import { makeTop } from './top.ts';
export interface Progress { freed: string[]; score: number; at?: string; time?: number; }
export function makeWorld(p: Progress = { freed: [], score: 0 }): World {
  const grooves: Groove[] = HOLDS.flatMap((h) => h.rails.map((r, lane) => ({ id: `${h.id}:${lane}`, x: h.x, y: h.y, r, lane, hold: h.id, land: h.land })));
  const parts: Part[] = ([[-470, -190], [-560, -20], [-420, 70], [500, -250]] as const).map(([x, y], i) => ({ id: `b${i}`, kind: 'bumper', land: 'suede', x, y, r: 54, x2: x, y2: y, angle: 0, lit: 0, at: -9, state: 0 }));
  return { phase: 'title', time: 0, since: 0, top: makeTop(grooves[1]!, 2.4), holds: makeHolds(), grooves, shots: [], minions: [], parts, lamps: [], lands: LANDS.map((l) => ({ id: l.id, x: l.x, y: l.y, r: l.r, holds: HOLDS.filter((h) => h.land === l.id).map((h) => h.id), open: 1, moving: 0, done: false })), here: 'suede', checkpoint: grooves[1]!.id, score: p.score, combo: 0, noise: { x: 0, y: 0, loud: 0, at: -9 }, events: [], nextId: 1, random: rng(1977) };
}
export function updateWorld(_w: World, _dt: number): void {}
export const progressOf = (w: World): Progress => ({ freed: w.holds.filter((h) => h.freedAt !== undefined).map((h) => h.id), score: w.score });
