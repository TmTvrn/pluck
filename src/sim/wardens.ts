// OWNER: Warden. The five fights as data. Positions belong to the Cartographer's PLACES.
import type { Power, RegionId } from '../types.ts';
import { PLACES } from './places.ts';
export interface WardenSpec { id: string; region: RegionId; name: string; x: number; y: number; eye: number; hp: number; seed: number; grooves: number[]; rings: { r: number; n: number; speed: number; powers: (Power | undefined)[] }[]; }
export const WARDENS: WardenSpec[] = [
  { id: 'blink', region: 'harbor', name: 'Blink', ...PLACES.blink, eye: 40, hp: 5, seed: 1, grooves: [212, 292], rings: [{ r: 84, n: 10, speed: 0.2, powers: ['slug', undefined] }, { r: 126, n: 12, speed: -0.14, powers: ['slug', undefined, undefined] }] },
  { id: 'left', region: 'twins', name: 'Left', ...PLACES.left, eye: 36, hp: 5, seed: 2, grooves: [200, 270], rings: [{ r: 78, n: 10, speed: 0.25, powers: ['split', undefined] }, { r: 116, n: 12, speed: -0.2, powers: ['slug', undefined] }] },
  { id: 'right', region: 'twins', name: 'Right', ...PLACES.right, eye: 36, hp: 5, seed: 3, grooves: [200, 270], rings: [{ r: 78, n: 10, speed: -0.25, powers: ['drill', undefined] }, { r: 116, n: 12, speed: 0.2, powers: ['slug', undefined] }] },
  { id: 'squint', region: 'belt', name: 'Squint', ...PLACES.squint, eye: 42, hp: 7, seed: 4, grooves: [240, 320], rings: [{ r: 86, n: 12, speed: 0.15, powers: ['drill', undefined] }, { r: 124, n: 12, speed: -0.12, powers: ['bomb', undefined, undefined] }, { r: 162, n: 14, speed: 0.1, powers: ['slug', undefined] }] },
  { id: 'sleepless', region: 'loom', name: 'The Sleepless', ...PLACES.sleepless, eye: 42, hp: 8, seed: 5, grooves: [240, 320], rings: [{ r: 86, n: 12, speed: 0.4, powers: ['mend', undefined, 'split'] }, { r: 124, n: 12, speed: -0.3, powers: ['bomb', undefined] }, { r: 162, n: 14, speed: 0.25, powers: ['slug', undefined, 'split'] }] },
  { id: 'great', region: 'center', name: 'The Great Eye', ...PLACES.great, eye: 60, hp: 14, seed: 6, grooves: [300, 380, 460], rings: [{ r: 108, n: 12, speed: 0.3, powers: ['drill', 'mend', undefined] }, { r: 146, n: 14, speed: -0.25, powers: ['bomb', undefined] }, { r: 184, n: 16, speed: 0.2, powers: ['split', undefined] }, { r: 222, n: 18, speed: -0.15, powers: ['slug', undefined] }] },
];
