// Steps visual cost down when a machine runs slow, and never panics on a single hitch.
import { followShare } from '../../../math/index.ts';

export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  readonly tier: QualityTier;
  readonly maxPixelRatio: number;
  readonly shadowSize: number;
  readonly useLens: boolean;
  readonly useBloom: boolean;
  readonly samples: number;
}

const PRESETS: Record<QualityTier, QualitySettings> = {
  high: { tier: 'high', maxPixelRatio: 2, shadowSize: 2048, useLens: true, useBloom: true, samples: 4 },
  medium: {
    tier: 'medium',
    maxPixelRatio: 1.35,
    shadowSize: 1024,
    useLens: true,
    useBloom: true,
    samples: 2,
  },
  low: { tier: 'low', maxPixelRatio: 1, shadowSize: 1024, useLens: false, useBloom: false, samples: 0 },
};

const SLOW = 0.0225;
const VERY_SLOW = 0.048;
const HITCH = 0.1;
const SMOOTH = 0.016;
const MEMORY = 0.7;
const LOWEST = 0.5;

/** Watches real frame durations and steps quality down cleanly on slow machines. */
export class AdaptiveQuality {
  /** 1 at best, down to 0.5 on a slow machine. */
  level = 1;
  private readonly locked?: QualityTier;
  private frameTime = SMOOTH;
  private sinceStep = 0;
  private wasLate = false;

  constructor(override?: QualityTier) {
    this.locked = override;
    if (override === 'medium') this.level = 0.75;
    else if (override === 'low') this.level = 0.5;
  }

  get tier(): QualityTier {
    if (this.locked) return this.locked;
    if (this.level >= 0.85) return 'high';
    if (this.level >= 0.65) return 'medium';
    return 'low';
  }

  get settings(): QualitySettings {
    return PRESETS[this.tier];
  }

  /** Returns true when quality has just stepped down. */
  watch(seconds: number): boolean {
    if (this.locked || seconds <= 0) return false;
    // One long frame is a hitch or a returning tab; two in a row is a slow machine.
    const isLate = seconds > HITCH;
    const isHitch = isLate && !this.wasLate;
    this.wasLate = isLate;
    if (isHitch) return false;

    const dt = Math.min(0.5, seconds);
    this.sinceStep += dt;
    this.frameTime += (dt - this.frameTime) * followShare(1 / MEMORY, dt);
    const isVerySlow = this.frameTime > VERY_SLOW;
    const patience = isVerySlow ? 1.2 : 2.5;
    if (this.sinceStep < patience || this.frameTime < SLOW || this.level <= LOWEST) return false;

    this.level = Math.max(LOWEST, this.level * (isVerySlow ? 0.62 : 0.82));
    this.sinceStep = 0;
    this.frameTime = SMOOTH;
    return true;
  }
}

/** Reads an optional `?quality=high|medium|low` query override when running in a browser. */
export function qualityOverride(): QualityTier | undefined {
  if (typeof location === 'undefined') return undefined;
  const raw = new URLSearchParams(location.search).get('quality');
  if (raw === 'high' || raw === 'medium' || raw === 'low') return raw;
  return undefined;
}
