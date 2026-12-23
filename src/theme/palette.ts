// Colour as data: locked roles, and the six lands.
import type { LandId, Power } from '../model/index.ts';
import type { Surface } from './surfaces.ts';
export const ROLE_COLOR = {
  ivory: '#fff4e4',
  mint: '#25e0b0',
  steel: '#dfe3ea',
  glass: '#0b070d',
  heat: '#ff2d2d',
  warn: '#ffc62e',
} as const;
export const POWER_COLOR: Record<Power, string> = {
  push: '#ff8a2e',
  split: '#ff5fae',
  bore: '#3d9bff',
  burst: '#8d5cff',
  mend: '#39d98a',
};
export interface LandLook {
  deep: string;
  mid: string;
  ridge: string;
  /** Light that seems to soak in. */ glow: string;
  sky: string;
  fog: string;
  hold: string;
  holdGlow: string;
  accent: string;
  key: string;
  fill: string;
  feel: Surface;
  /** Second colour of the ground, in veins and creases. */ vein: string;
  /** Two colours for the furniture of this land. */ toyA: string;
  toyB: string;
  /** The rubber of the flippers: nothing else in the land has it. */ flip: string;
  /** Light at the horizon, and thrown up from the ground. */ horizon: string;
  bounce: string;
}
export const LAND_LOOK: Record<LandId, LandLook> = {
  // Plum flock and hot coral crests; a sea-glass Hold; honey crystal.
  suede: {
    deep: '#2a1450',
    mid: '#64235c',
    ridge: '#ee765e',
    glow: '#ff8a66',
    sky: '#3a1a5e',
    fog: '#4a1c52',
    hold: '#4aa39a',
    holdGlow: '#c8ffb0',
    accent: '#ffcf9a',
    key: '#fff0dc',
    fill: '#c9b8ff',
    feel: 'flock',
    vein: '#93316a',
    toyA: '#f4637c',
    toyB: '#34479e',
    flip: '#8fe3d0',
    horizon: '#ff9a7a',
    bounce: '#7a2468',
  },
  // Aubergine folds edged in mint-white, an apricot Hold, ice crystal.
  gill: {
    deep: '#1d0f3a',
    mid: '#483070',
    ridge: '#a9e8cf',
    glow: '#b8ffd9',
    sky: '#20124a',
    fog: '#2a1a55',
    hold: '#e8a15c',
    holdGlow: '#fff0a8',
    accent: '#9adcff',
    key: '#eef6ff',
    fill: '#a98cff',
    feel: 'ribbed',
    vein: '#6a4aa8',
    toyA: '#e8568a',
    toyB: '#58b8a8',
    flip: '#ffb98a',
    horizon: '#9adfd0',
    bounce: '#3a2068',
  },
  // Acid foam over cool grey, salmon in the creases, a salmon Hold, lilac crystal.
  pith: {
    deep: '#6f7c8c',
    mid: '#b4d45c',
    ridge: '#dde6a6',
    glow: '#f4ffb8',
    sky: '#7f93a8',
    fog: '#a3b2a8',
    hold: '#f08a78',
    holdGlow: '#ffd0b8',
    accent: '#cdbcff',
    key: '#fffbe4',
    fill: '#a8c4e8',
    feel: 'pores',
    vein: '#e9a593',
    toyA: '#5b66b4',
    toyB: '#9a6cb4',
    flip: '#ff93a6',
    horizon: '#f4f2c4',
    bounce: '#9aa864',
  },
  // Oxblood bisque with petrol in the seams, chalky reefs of bone, frost-blue crystal.
  marrow: {
    deep: '#12404c',
    mid: '#54182a',
    ridge: '#d8cbb9',
    glow: '#e8917c',
    sky: '#15303f',
    fog: '#1f3844',
    hold: '#efe0c8',
    holdGlow: '#ffffff',
    accent: '#c4e2ff',
    key: '#ffeedd',
    fill: '#8fb4d8',
    feel: 'rubber',
    vein: '#6f2c40',
    toyA: '#eab394',
    toyB: '#9a5f8c',
    flip: '#8fdbe6',
    horizon: '#e0a08c',
    bounce: '#4a2a34',
  },
  // Slate under copper straps, an orchid Hold, aqua crystal.
  tendon: {
    deep: '#15243a',
    mid: '#36546f',
    ridge: '#865a4e',
    glow: '#d9a58c',
    sky: '#1a3050',
    fog: '#22385a',
    hold: '#c98bd0',
    holdGlow: '#ffd8f5',
    accent: '#b4f0ea',
    key: '#fff1de',
    fill: '#86b4ff',
    feel: 'weave',
    vein: '#4c5f86',
    toyA: '#cf7f62',
    toyB: '#7d5fc0',
    flip: '#8fd4ff',
    horizon: '#f0b48a',
    bounce: '#2f4a63',
  },
  // Nothing yet: warm and cool whites, waiting.
  plaster: {
    deep: '#9d9aa6',
    mid: '#d3cfce',
    ridge: '#fbf8f2',
    glow: '#ffffff',
    sky: '#b9bccb',
    fog: '#c9c7cd',
    hold: '#e9e6e2',
    holdGlow: '#ffffff',
    accent: '#ffffff',
    key: '#fffaf2',
    fill: '#d5dcf0',
    feel: 'plaster',
    vein: '#b9b4bc',
    toyA: '#f1ebe2',
    toyB: '#c9c8d6',
    flip: '#cfc4ff',
    horizon: '#ffffff',
    bounce: '#c9c6c4',
  },
};
/** The last land, once it lets go: the other five colours, washed and bright. */
export const FLOOD_LOOK: Record<
  Exclude<LandId, 'plaster'>,
  { deep: string; mid: string; ridge: string; vein: string; accent: string }
> = {
  suede: { deep: '#8c4a9c', mid: '#d676a4', ridge: '#ffc0a0', vein: '#e88f98', accent: '#ffd8a8' },
  gill: { deep: '#5f55b8', mid: '#988ae6', ridge: '#c8f7ea', vein: '#b8a8f2', accent: '#a8e2ff' },
  pith: { deep: '#6aa58a', mid: '#bfd080', ridge: '#fdf2b4', vein: '#98c69c', accent: '#d8c8ff' },
  marrow: { deep: '#a8485c', mid: '#dd8478', ridge: '#fdebd8', vein: '#eba890', accent: '#d2e8ff' },
  tendon: { deep: '#3f7fa8', mid: '#74b8c8', ridge: '#f3c4a4', vein: '#94d0d0', accent: '#c8fff6' },
};
