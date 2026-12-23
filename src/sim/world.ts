// OWNER: Cartographer. The map: regions, spools, debris, scraps, progress, checkpoints.
import { rng } from '../types.ts';
import type { Groove, Region, RegionId, World } from '../types.ts';
import { makeCastles } from './castles.ts';
import { makeShip } from './ship.ts';
export interface Progress { shut: string[]; scraps: string[]; }
export function makeWorld(progress: Progress = { shut: [], scraps: [] }): World {
  const castles = makeCastles(); const grooves: Groove[] = castles.flatMap((c) => c.grooves.map((r, lane) => ({ id: `${c.id}:${lane}`, x: c.x, y: c.y, r, lane, castle: c.id })));
  const ids: RegionId[] = ['harbor', 'twins', 'belt', 'loom', 'center'];
  const regions: Region[] = ids.map((id) => { const cs = castles.filter((c) => c.region === id); return { id, name: id, x: cs.reduce((n, c) => n + c.x, 0) / cs.length, y: cs[0]!.y, r: 900, castles: cs.map((c) => c.id), open: 1, done: cs.every((c) => progress.shut.includes(c.id)) }; });
  return { phase: 'title', time: 0, since: 0, ship: makeShip(grooves[1]!, Math.PI), castles, grooves, shots: [], drones: [], debris: [], scraps: [], regions, here: 'harbor', checkpoint: grooves[1]!.id, events: [], nextId: 1, random: rng(1980) };
}
export function updateWorld(_w: World, _dt: number): void {}
export const progressOf = (w: World): Progress => ({ shut: w.castles.filter((c) => c.shutAt !== undefined).map((c) => c.id), scraps: w.scraps.filter((s) => s.got).map((s) => s.id) });
