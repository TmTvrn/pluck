export { AWAKENING_GLSL, AWAKENING_UNIFORMS, aliveAt, updateAwakening } from './awakening.ts';
export { FREED, freedWaveRadius } from './freed-wave.ts';
export { dishDepthAt, groundAt, makeGroundSample, sampleGround, wellDepthAt } from './ground-height.ts';
export type { GroundSample } from './ground-height.ts';
export { LAND_IDS, findLand } from './land-borders.ts';
export type { LandSpot } from './land-borders.ts';
export { HOLD_GROUNDS } from './land-relief.ts';
export { POURED_LAND_GLSL, findPouredLand } from './poured-lands.ts';
export { clearRipples, rippleHeightAt, startRipple, updateRipples, withRipples } from './ripples.ts';
