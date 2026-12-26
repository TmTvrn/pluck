import { TAU } from '../../../math/index.ts';

export type Random = () => number;

/** One way a thing can ring: Hz, strength, seconds to die away to a thousandth, and how far it starts above its pitch: soft things sag as they ring. */
export type Mode = readonly [hz: number, strength: number, seconds: number, sag?: number];

/** The contact that sets an object ringing. */
export interface Touch {
  /** Length of the contact. Longer is softer. */
  milliseconds: number;
  /** How bright the contact is. */
  hz: number;
}

/** Follows a value over the length of a sound, 0..1. */
export type Curve = (progress: number) => number;

/** Seconds a struck pitch takes to sag to its resting place. */
const SAG_TIME = 0.022;

/** A length of silence that sounds are added to, one on top of another. */
export class Tape {
  readonly samples: Float32Array;
  readonly sampleRate: number;
  readonly random: Random;

  constructor(sampleRate: number, seconds: number, random: Random) {
    this.sampleRate = sampleRate;
    this.random = random;
    this.samples = new Float32Array(Math.ceil(sampleRate * seconds));
  }

  vary(value: number, share: number): number {
    return value * (1 + (this.random() * 2 - 1) * share);
  }

  /** Rings a set of modes, each a little off, as no two blows land alike. */
  ring(at: number, gain: number, modes: readonly Mode[], attack = 0.0008, spread = 0.025): this {
    const { samples, sampleRate } = this;
    const start = Math.floor(at * sampleRate);
    const settle = Math.exp(-1 / (SAG_TIME * sampleRate));
    const rise = Math.max(1, attack * sampleRate);
    for (const [hz, strength, seconds, sag] of modes) {
      const step = (this.vary(hz, spread) * TAU) / sampleRate;
      if (step > 2.4) continue;
      const fall = Math.exp(-6.9 / (this.vary(seconds, 0.15) * sampleRate));
      let level = gain * this.vary(strength, 0.25);
      let phase = 0;
      let bend = sag ?? 0;
      for (let i = start, n = 0; i < samples.length && level > 1e-5; i++, n++) {
        samples[i] = samples[i]! + Math.sin(phase) * level * (n < rise ? n / rise : 1);
        phase += step * (1 + bend);
        bend *= settle;
        level *= fall;
      }
    }
    return this;
  }

  /** The touch itself: a breath of noise under a rounded window. */
  touch(at: number, gain: number, { milliseconds, hz }: Touch): this {
    const { samples, sampleRate } = this;
    const start = Math.floor(at * sampleRate);
    const length = Math.max(8, Math.floor((milliseconds * sampleRate) / 1000));
    const smoothing = 1 - Math.exp((-TAU * hz) / sampleRate);
    let once = 0;
    let twice = 0;
    for (let i = 0; i < length && start + i < samples.length; i++) {
      const t = (i + 1) / length;
      once += (this.random() * 2 - 1 - once) * smoothing;
      twice += (once - twice) * smoothing;
      samples[start + i] =
        samples[start + i]! +
        twice * gain * Math.sin((Math.min(1, t * 6) * Math.PI) / 2) * (1 - t) ** 2 * 2.4;
    }
    return this;
  }

  /** Noise through a throat that changes shape. */
  gurgle(at: number, seconds: number, gain: number, hz: Curve, resonance: number, loudness: Curve): this {
    const { samples, sampleRate } = this;
    const start = Math.floor(at * sampleRate);
    const length = Math.floor(seconds * sampleRate);
    let low = 0;
    let band = 0;
    for (let i = 0; i < length && start + i < samples.length; i++) {
      const t = i / length;
      const tuning = 2 * Math.sin(Math.PI * Math.min(0.22, hz(t) / sampleRate));
      low += tuning * band;
      const high = this.random() * 2 - 1 - low - band / resonance;
      band += tuning * high;
      samples[start + i] =
        samples[start + i]! + band * gain * loudness(t) * Math.min(1, t * 40) * Math.min(1, (1 - t) * 40);
    }
    return this;
  }

  /** A small round tone that rises as it closes. */
  bubble(at: number, hz: number, seconds: number, gain: number, rise = 1.8): this {
    const { samples, sampleRate } = this;
    const start = Math.floor(at * sampleRate);
    const length = Math.floor(seconds * sampleRate);
    let phase = 0;
    for (let i = 0; i < length && start + i < samples.length; i++) {
      const t = i / length;
      phase += (TAU * hz * (1 + (rise - 1) * t * t)) / sampleRate;
      samples[start + i] = samples[start + i]! + Math.sin(phase) * gain * Math.min(1, t * 12) * (1 - t) ** 2;
    }
    return this;
  }

  /** Stick and slip: hide, rope, a hinge. A run of tiny pulls through a body with a voice of its own. */
  creak(at: number, seconds: number, gain: number, pullsPerSecond: Curve, body: readonly Mode[]): this {
    let elapsed = 0;
    while (elapsed < seconds) {
      const t = elapsed / seconds;
      const loudness = Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.8;
      this.ring(at + elapsed, gain * loudness * this.vary(1, 0.45), body, 0.0012, 0.05);
      elapsed += 1 / this.vary(pullsPerSecond(t), 0.22);
    }
    return this;
  }

  /** Ends on nothing and peaks at one. */
  finish(): Float32Array {
    this.removeOffset();
    this.fadeEnd();
    return normalize(this.samples);
  }

  private removeOffset(): void {
    const { samples } = this;
    let filtered = 0;
    let previous = 0;
    for (let i = 0; i < samples.length; i++) {
      const sample = samples[i]!;
      filtered = sample - previous + 0.9985 * filtered;
      previous = sample;
      samples[i] = filtered;
    }
  }

  private fadeEnd(): void {
    const { samples, sampleRate } = this;
    const length = Math.min(samples.length, Math.floor(sampleRate * 0.012));
    for (let i = 0; i < length; i++)
      samples[samples.length - 1 - i] = (samples[samples.length - 1 - i]! * i) / length;
  }
}

/** Scales samples in place so that the loudest is exactly one. */
export function normalize(samples: Float32Array): Float32Array {
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0) for (let i = 0; i < samples.length; i++) samples[i] = samples[i]! / peak;
  return samples;
}
