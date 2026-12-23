// Finding a land, or rail by its name, and what a Hold's state means.
import type { Hold, Land, LandId, Rail, World } from '../../model/index.ts';
import { HOLD_SPECS, outerRailRadius } from '../layout/index.ts';

export const landById = (world: World, landId: LandId): Land =>
  world.lands.find((land) => land.id === landId)!;

export const railById = (world: World, id: string | undefined): Rail | undefined =>
  id === undefined ? undefined : world.rails.find((rail) => rail.id === id);

export const isFree = (hold: Hold): boolean => hold.freedAt !== undefined;

const OUTER_RAILS = new Map(HOLD_SPECS.map((spec) => [spec.id, outerRailRadius(spec)]));

export const outerRailOf = (hold: Hold): number => OUTER_RAILS.get(hold.id) ?? 320;
