/** When a Hold lets go, one great wave leaves it and the land wakes as it passes. */
export const FREED = {
  /** Seconds after 'freed' that it leaves; the last Hold takes longer. */
  wave: 1,
  stillWave: 1.7,
  /** How far it goes, and how many seconds that takes. */
  reach: 2200,
  travel: 3,
} as const;

/** How far the wave has come, `since` seconds after 'freed'; 0 before it leaves. The last Hold's is slower. */
export function freedWaveRadius(since: number, isLastHold = false): number {
  const leaves = isLastHold ? FREED.stillWave : FREED.wave;
  const travel = isLastHold ? FREED.travel * 1.6 : FREED.travel;
  const progress = (since - leaves) / travel;
  return progress <= 0 ? 0 : FREED.reach * (1 - (1 - Math.min(1, progress)) ** 1.6);
}
