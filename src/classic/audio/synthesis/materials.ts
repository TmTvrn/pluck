// What things are made of: the ways a stone, a steel plate and a lump of rubber ring.
import type { Mode } from './tape.ts';

// A free bar and a small thick plate: near enough to a cut stone, and neither is a chord.
export const stone = (hz: number, seconds: number): Mode[] => [
  [hz, 1, seconds],
  [hz * 1.007, 0.5, seconds * 0.8],
  [hz * 2.32, 0.42, seconds * 0.5],
  [hz * 2.76, 0.3, seconds * 0.42],
  [hz * 4.25, 0.2, seconds * 0.24],
  [hz * 5.4, 0.12, seconds * 0.16],
];

export const plate = (hz: number, seconds: number): Mode[] => [
  [hz, 1, seconds],
  [hz * 1.51, 0.7, seconds * 0.8],
  [hz * 2.33, 0.5, seconds * 0.55],
  [hz * 3.07, 0.35, seconds * 0.4],
  [hz * 4.62, 0.2, seconds * 0.25],
];

export const rubber = (hz: number, seconds: number): Mode[] => [
  [hz, 1, seconds * 1.7, 0.7],
  [hz * 1.62, 0.4, seconds, 0.5],
  [hz * 2.5, 0.18, seconds * 0.6, 0.3],
];
