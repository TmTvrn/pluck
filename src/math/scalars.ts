/** Remainder that is never negative. */
export const mod = (value: number, size: number): number => ((value % size) + size) % size;

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));
