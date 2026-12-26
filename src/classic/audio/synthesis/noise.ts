import type { Random } from './tape.ts';

/** Seconds over which the end of the noise is blended into its beginning. */
const SEAM = 0.05;

/** White noise that can be looped without a click. */
export function loopingNoise(sampleRate: number, seconds: number, random: Random): Float32Array {
  const samples = new Float32Array(Math.round(sampleRate * seconds));
  for (let i = 0; i < samples.length; i++) samples[i] = random() * 2 - 1;
  const seam = Math.floor(sampleRate * SEAM);
  for (let i = 0; i < seam; i++) {
    const t = i / seam;
    const end = samples.length - seam + i;
    samples[end] = samples[end]! * Math.sqrt(1 - t) + samples[i]! * Math.sqrt(t);
  }
  return samples.slice(seam);
}

/** One ear's worth of a soft room dying away: noise that darkens as it fades. */
export function roomEcho(length: number, random: Random): Float32Array {
  const samples = new Float32Array(length);
  let smoothed = 0;
  for (let i = 0; i < length; i++) {
    const t = i / length;
    smoothed += (random() * 2 - 1 - smoothed) * (0.42 - 0.36 * t);
    samples[i] = smoothed * (1 - t) ** 3.4 * Math.min(1, i / 300);
  }
  return samples;
}
