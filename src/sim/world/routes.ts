// Finding the way from land to land.
import type { Hold, LandId, World } from '../../model/index.ts';
import { ROADS, roadLength } from '../layout/index.ts';
import { isFree, landById } from './lookup.ts';

const ROAD_LENGTHS = ROADS.map(roadLength);

/** The Hold to go to next: the nearest still holding, in open country. */
export function nextHold(world: World): Hold | undefined {
  let nearest: Hold | undefined;
  let least = Infinity;
  for (const hold of world.holds) {
    if (isFree(hold) || landById(world, hold.land).open < 1) continue;
    const distance = Math.hypot(hold.x - world.top.x, hold.y - world.top.y);
    if (distance < least) {
      least = distance;
      nearest = hold;
    }
  }
  return nearest;
}

/** Roads from one land to another through open country, first step first. Each is an index into ROADS, negative (~index) when walked from b to a. */
export function routeTo(world: World, from: LandId, goal: LandId): number[] {
  const canEnter = (landId: LandId): boolean => landById(world, landId).open >= 1 || landId === goal;
  const lengths = new Map<LandId, number>([[from, 0]]);
  const routes = new Map<LandId, number[]>([[from, []]]);
  const frontier = new Set<LandId>([from]);
  while (frontier.size) {
    let here = from;
    let walked = Infinity;
    for (const landId of frontier)
      if (lengths.get(landId)! < walked) {
        walked = lengths.get(landId)!;
        here = landId;
      }
    frontier.delete(here);
    if (here === goal) break;
    ROADS.forEach((road, index) => {
      const backward = road.b === here;
      if (!backward && road.a !== here) return;
      const there = backward ? road.a : road.b;
      if (!canEnter(there)) return;
      const length = walked + ROAD_LENGTHS[index]!;
      if (length >= (lengths.get(there) ?? Infinity)) return;
      lengths.set(there, length);
      routes.set(there, [...routes.get(here)!, backward ? ~index : index]);
      frontier.add(there);
    });
  }
  return routes.get(goal) ?? [];
}
