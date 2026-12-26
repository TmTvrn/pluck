/** `value`, up to `share` more or less. */
export const vary = (value: number, share = 0.06): number => value * (1 + (Math.random() * 2 - 1) * share);

export const between = (low: number, high: number): number => low + (high - low) * Math.random();
