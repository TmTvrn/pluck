// Shapes for toys: everything has thickness, soft bevels and few triangles.
// Convention: y is up, things stand on y = 0 unless said otherwise, and an angle of 0 points to -z
// (up the screen). Turn a mesh to simulation angle a with rotation.y = -a.
export { sheet, boxTemplate } from './bendable-boxes.ts';
export { NORMAL_OF_FORM, addSolid, bendMaterial, bentShadow } from './bending.ts';
export type { Bend } from './bending.ts';
export { facet } from './facets.ts';
export { fuse } from './fused-toys.ts';
export type { ToyPiece } from './fused-toys.ts';
export { gemShape } from './gem-cuts.ts';
export { grid, ringStrip } from './grids.ts';
export { InstancePool } from './instance-pool.ts';
export { InstancedDraw } from './instanced-draw.ts';
export type { InstancedDrawOptions } from './instanced-draw.ts';
export { lathe } from './lathe.ts';
export { cluster, join, stripped } from './merging.ts';
export { painted } from './painted.ts';
export { pose } from './pose.ts';
export { arcSlab, slab } from './rounded-blocks.ts';
export { moveVertices, sculpt } from './sculpt.ts';
export { spar } from './spar.ts';
export { swayInWind } from './sway-in-wind.ts';
export { taperedTube, tube } from './tubes.ts';
