// Where everything stands. Data, and the few pure questions people ask of it.
export { BURR_POSTS } from './burr-posts.ts';
export type { BurrPost } from './burr-posts.ts';
export { distanceOutside, flatness } from './ground.ts';
export { HOLD_SPECS, RAIL_CLEARANCE, outerRailRadius } from './hold-specs.ts';
export type { HoldSpec } from './hold-specs.ts';
export { LAMP_JOBS, LAMP_SPECS } from './lamps.ts';
export { LAND_SPECS, landAt, landSpec } from './lands.ts';
export { FLIPPER_SHAPE, SOLID_KINDS, WELL_DISH, gapBetweenParts } from './part-shapes.ts';
export type { PartSpec } from './part-shapes.ts';
export { PART_SPECS } from './parts.ts';
export { FREE_RAILS, makeRails } from './rails.ts';
export { ROADS, roadLength } from './roads.ts';
