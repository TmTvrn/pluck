// OWNER: Warden. The five fights as data. Positions belong to the Cartographer's PLACES.
import type { Power, RegionId } from '../types.ts';
import { PLACES } from './places.ts';
/**
 * One mood of a fight. `phrase` is its score, one mark a beat, so that what you catch and what you
 * dodge never land on the same moment:
 *   1 2 3  that many cells swell together and their powers arrive together
 *   .      a rest
 *   l      the eye aims, but only if you have opened a clear line to it (else it is a 1)
 *   o b w  the eye aims: one red shot, two down one line, three spread
 */
export interface Mood {
  /** The mood begins at this many hp. */ hp: number;
  beat: number; phrase: string;
  /** Ring speed multiplier, power shot speed, gaze in rad/s. */ turn: number; shot: number; gaze: number;
  /** Seconds of aiming, of which the last `lock` are frozen. */ aim?: number; lock?: number;
  /** Seconds between ring reversals. */ reverse?: number;
  /** Seconds between mending cells doing their work. */ mend?: number;
  /** Sparks: how many at once, and seconds between. */ sparks?: [number, number];
  /** The lid keeps everything out unless it is aiming or stunned. */ lidded?: boolean;
  /** What it does while you ride its sibling. */ cover?: string;
}
export interface WardenSpec {
  id: string; region: RegionId; name: string; x: number; y: number; eye: number; hp: number; seed: number; grooves: number[];
  rings: { r: number; n: number; speed: number; powers: (Power | undefined)[] }[];
  moods: Mood[]; /** Lid at rest, 0 open to 1 shut. */ lid: number; /** Seconds between blinks, 0 for never. */ blink: number;
  /** Seconds of sitting still before it sends a blob. */ patience: number; /** Seconds for one broken cell to fold back by itself. */ fold?: number; sibling?: string;
}
const twin: Pick<WardenSpec, 'region' | 'eye' | 'hp' | 'grooves' | 'lid' | 'blink' | 'patience' | 'fold' | 'moods'> = {
  region: 'twins', eye: 36, hp: 6, grooves: [200, 270], lid: 0.15, blink: 3.4, patience: 5, fold: 11,
  moods: [
    { hp: 6, beat: 1.25, phrase: '1.12.1l.2.', turn: 1, shot: 188, gaze: 1.2, aim: 1, lock: 0.34, cover: '...o.....1' },
    { hp: 3, beat: 1.1, phrase: '12o.1.2o.3.', turn: 1.3, shot: 198, gaze: 1.35, aim: 0.95, lock: 0.32, cover: '..o...1..o.' },
  ],
};
export const WARDENS: WardenSpec[] = [
  // A gentle teacher: slugs only, and it does not fight back until it is truly frightened.
  { id: 'blink', region: 'harbor', name: 'Blink', ...PLACES.blink, eye: 40, hp: 8, seed: 1, grooves: [212, 292], lid: 0.12, blink: 1.7, patience: 8,
    rings: [{ r: 84, n: 10, speed: 0.2, powers: ['slug', undefined] }, { r: 126, n: 12, speed: -0.14, powers: ['slug', undefined, undefined] }],
    moods: [{ hp: 8, beat: 1.35, phrase: '11.12.13.', turn: 1, shot: 175, gaze: 1 }, { hp: 4, beat: 1.2, phrase: '12o1.3o.', turn: 1.5, shot: 185, gaze: 1.1, aim: 1.15, lock: 0.4 }] },
  // Two who finish each other's sentences. Ride one and the other covers it with red; its shots crack its sibling's walls.
  { id: 'left', name: 'Left', ...PLACES.left, seed: 2, sibling: 'right', ...twin, rings: [{ r: 78, n: 10, speed: 0.25, powers: ['split', undefined] }, { r: 116, n: 12, speed: -0.2, powers: ['slug', undefined] }] },
  { id: 'right', name: 'Right', ...PLACES.right, seed: 3, sibling: 'left', ...twin, rings: [{ r: 78, n: 10, speed: -0.25, powers: ['drill', undefined] }, { r: 116, n: 12, speed: 0.2, powers: ['slug', undefined] }] },
  // An old marksman. The lid opens only to aim, so every wound is a counter-shot. Knock and he looks sooner.
  { id: 'squint', region: 'belt', name: 'Squint', ...PLACES.squint, eye: 42, hp: 6, seed: 4, grooves: [240, 320], lid: 0.84, blink: 0, patience: 5, fold: 12,
    rings: [{ r: 86, n: 12, speed: 0.15, powers: ['drill', undefined] }, { r: 124, n: 12, speed: -0.12, powers: ['bomb', undefined, undefined] }, { r: 162, n: 14, speed: 0.1, powers: ['slug', undefined] }],
    moods: [{ hp: 6, beat: 1.2, phrase: '12o.1.3o.', turn: 1, shot: 200, gaze: 1.1, aim: 1.7, lock: 0.42, lidded: true }, { hp: 4, beat: 1.1, phrase: '2b.1o.3b.', turn: 1.25, shot: 210, gaze: 1.25, aim: 1.5, lock: 0.4, lidded: true }, { hp: 2, beat: 1.05, phrase: '2w1b.3w.', turn: 1.5, shot: 215, gaze: 1.4, aim: 1.4, lock: 0.38, lidded: true }] },
  // Never blinks, never stops mending. Break the green cells or it all comes back.
  { id: 'sleepless', region: 'loom', name: 'The Sleepless', ...PLACES.sleepless, eye: 42, hp: 11, seed: 5, grooves: [240, 320], lid: 0, blink: 0, patience: 5,
    rings: [{ r: 86, n: 12, speed: 0.4, powers: ['mend', undefined, 'split'] }, { r: 124, n: 12, speed: -0.3, powers: ['bomb', undefined] }, { r: 162, n: 14, speed: 0.25, powers: ['slug', undefined, 'split'] }],
    moods: [{ hp: 11, beat: 1.15, phrase: '112.1l3.', turn: 1, shot: 205, gaze: 1.35, aim: 0.9, lock: 0.3, reverse: 8, mend: 5, sparks: [1, 11] }, { hp: 7, beat: 1.1, phrase: '12o2.3l.', turn: 1.2, shot: 215, gaze: 1.45, aim: 0.85, lock: 0.3, reverse: 6.5, mend: 4.2, sparks: [2, 9] }, { hp: 3, beat: 1.05, phrase: '2b13.w3.', turn: 1.35, shot: 220, gaze: 1.6, aim: 0.8, lock: 0.3, reverse: 5.5, mend: 3.6, sparks: [2, 7] }] },
  // Every fight you have had, in order: the open calls, the marksman's lid, the loom that will not rest.
  { id: 'great', region: 'center', name: 'The Great Eye', ...PLACES.great, eye: 60, hp: 16, seed: 6, grooves: [300, 380, 460], lid: 0.08, blink: 5, patience: 4.5, fold: 9,
    rings: [{ r: 108, n: 12, speed: 0.3, powers: ['drill', 'mend', undefined] }, { r: 146, n: 14, speed: -0.25, powers: ['bomb', undefined] }, { r: 184, n: 16, speed: 0.2, powers: ['split', undefined] }, { r: 222, n: 18, speed: -0.15, powers: ['slug', undefined] }],
    moods: [{ hp: 16, beat: 1.2, phrase: '12o.3.12l.3', turn: 1, shot: 215, gaze: 1.3, aim: 1, lock: 0.33 }, { hp: 11, beat: 1.2, phrase: '2o.13b.2.1.', turn: 1.15, shot: 225, gaze: 1.4, aim: 1.4, lock: 0.38, lidded: true }, { hp: 6, beat: 1.12, phrase: '3w.12.b3.2.', turn: 1.35, shot: 230, gaze: 1.6, aim: 0.85, lock: 0.3, reverse: 6, mend: 4.5, sparks: [1, 9] }] },
];
