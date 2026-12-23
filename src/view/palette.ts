// OWNER: Maker. Colour as data: locked roles, and the six lands.
import type { LandId, Power } from '../types.ts';
export const ROLE = { ivory: '#fff4e4', mint: '#25e0b0', steel: '#dfe3ea', glass: '#0b070d', heat: '#ff2d2d', warn: '#ffc62e' } as const;
export const POWER: Record<Power, string> = { push: '#ff8a2e', split: '#ff5fae', bore: '#3d9bff', burst: '#8d5cff', mend: '#39d98a' };
export interface LandLook { deep: string; mid: string; ridge: string; /** Light that seems to soak in. */ glow: string; sky: string; fog: string; hold: string; holdGlow: string; accent: string; key: string; fill: string; feel: import('./materials.ts').Feel; }
export const LOOK: Record<LandId, LandLook> = {
  suede: { deep: '#2b1548', mid: '#6b2560', ridge: '#e0705a', glow: '#ff7a5c', sky: '#2a1230', fog: '#2a1230', hold: '#4aa39a', holdGlow: '#c8ffb0', accent: '#ffb84a', key: '#fff0dc', fill: '#c9b8ff', feel: 'flock' },
  gill: { deep: '#1c1033', mid: '#3e2560', ridge: '#9fe0c2', glow: '#b8ffd9', sky: '#170d2a', fog: '#1b1033', hold: '#e8a15c', holdGlow: '#fff0a8', accent: '#7ee0ff', key: '#eaf6ff', fill: '#b58cff', feel: 'ribbed' },
  pith: { deep: '#38403a', mid: '#8a9440', ridge: '#dfe88a', glow: '#f6ffb0', sky: '#2c332f', fog: '#3a423a', hold: '#f08a78', holdGlow: '#ffd0b8', accent: '#ff7ab0', key: '#fffbe4', fill: '#9fc4d8', feel: 'pores' },
  marrow: { deep: '#2a0610', mid: '#6e1420', ridge: '#efd8bf', glow: '#ff9a7a', sky: '#1c040b', fog: '#26060f', hold: '#efe0c8', holdGlow: '#ffffff', accent: '#ffcf6a', key: '#ffe6d0', fill: '#7a8cff', feel: 'glaze' },
  tendon: { deep: '#111d2e', mid: '#2f4a63', ridge: '#c9793f', glow: '#ffb27a', sky: '#0e1826', fog: '#14202f', hold: '#c98bd0', holdGlow: '#ffd8f5', accent: '#57e0d0', key: '#fff1de', fill: '#86b4ff', feel: 'weave' },
  plaster: { deep: '#8f8d92', mid: '#c9c6c4', ridge: '#f4f1ec', glow: '#ffffff', sky: '#a9a7ab', fog: '#b9b6b6', hold: '#e9e6e2', holdGlow: '#ffffff', accent: '#ffffff', key: '#ffffff', fill: '#d5dcea', feel: 'plaster' },
};
