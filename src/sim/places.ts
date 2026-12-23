// OWNER: Guide. Where everything stands. Pure data.
import type { HoldKind, LandId, Vec } from '../types.ts';
export const LANDS: readonly ({ id: LandId; r: number; after: LandId[] } & Vec)[] = [
  { id: 'suede', x: 0, y: 0, r: 1150, after: [] }, { id: 'gill', x: -2300, y: -900, r: 1150, after: ['suede'] }, { id: 'pith', x: 2300, y: -900, r: 1150, after: ['suede'] },
  { id: 'marrow', x: -1500, y: 1900, r: 1150, after: ['suede'] }, { id: 'tendon', x: 1500, y: 1900, r: 1150, after: ['suede'] }, { id: 'plaster', x: 0, y: -2700, r: 1400, after: ['gill', 'pith', 'marrow', 'tendon'] },
];
export const HOLDS: readonly ({ id: string; kind: HoldKind; land: LandId; rails: number[] } & Vec)[] = [
  { id: 'looker', kind: 'looker', land: 'suede', x: 0, y: 0, rails: [250, 322] }, { id: 'listener', kind: 'listener', land: 'gill', x: -2300, y: -900, rails: [330] }, { id: 'gulper', kind: 'gulper', land: 'pith', x: 2300, y: -900, rails: [260, 335] },
  { id: 'throb', kind: 'throb', land: 'marrow', x: -1500, y: 1900, rails: [310, 385] }, { id: 'clutch', kind: 'clutch', land: 'tendon', x: 1500, y: 1900, rails: [350] }, { id: 'still', kind: 'still', land: 'plaster', x: 0, y: -2700, rails: [360, 440, 520] },
];
