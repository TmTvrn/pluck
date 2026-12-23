// Chance, for looks only: nothing drawn here feeds the game, which has its own repeatable numbers.
export type Range = readonly [low: number, high: number];

export const chance = Math.random;
export const between = (low: number, high: number): number => low + (high - low) * chance();
export const pick = <T>(choices: readonly T[]): T => choices[Math.floor(chance() * choices.length)]!;
