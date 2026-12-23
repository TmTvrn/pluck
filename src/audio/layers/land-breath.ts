import type { LandId } from '../../model/index.ts';
import type { Instruments, Mixer, NoiseBand } from '../mixer/index.ts';
import { between, glide } from '../mixer/index.ts';
import type { StruckObject } from '../synthesis/index.ts';
import type { Moment } from './moment.ts';

type Range = readonly [low: number, high: number];

/** How a land breathes. */
interface Breath {
  /** The middle of its air in Hz, and how narrow that air is. */
  windHz: number;
  windResonance: number;
  /** How high its crystals chime. */
  chimePitch: Range;
  /** What else stirs in it now and then, and how high. */
  stirs: readonly StruckObject[];
  stirPitch: Range;
}

const BREATH: Record<LandId, Breath> = {
  suede: {
    windHz: 300,
    windResonance: 0.6,
    chimePitch: [0.55, 1.1],
    stirs: ['creak', 'thunk'],
    stirPitch: [0.7, 1.1],
  },
  gill: {
    windHz: 480,
    windResonance: 1.2,
    chimePitch: [0.9, 1.7],
    stirs: ['wet', 'drip', 'drip'],
    stirPitch: [0.6, 1.2],
  },
  pith: {
    windHz: 380,
    windResonance: 0.9,
    chimePitch: [0.7, 1.3],
    stirs: ['drip', 'puff', 'wet'],
    stirPitch: [0.5, 0.9],
  },
  marrow: {
    windHz: 190,
    windResonance: 0.9,
    chimePitch: [0.4, 0.8],
    stirs: ['heart', 'tock', 'creak'],
    stirPitch: [0.7, 1],
  },
  tendon: {
    windHz: 260,
    windResonance: 1.4,
    chimePitch: [0.6, 1.2],
    stirs: ['creak', 'creak', 'tock'],
    stirPitch: [0.8, 1.4],
  },
  plaster: {
    windHz: 520,
    windResonance: 0.7,
    chimePitch: [0.45, 1.4],
    stirs: ['tock', 'glass'],
    stirPitch: [1.2, 1.8],
  },
};

export const windPitch = (land: LandId): number => BREATH[land].windHz;

/** A land held still is nearly silent. Freed, it chimes and creaks and breathes, at no fixed times. */
export class LandBreath {
  private readonly instruments: Instruments;
  private readonly wind: NoiseBand;
  /** 0 held still, 1 freed. Follows the land you are in. */
  private freedom = 0;
  private gust = 0;
  private gustTarget = 0;
  private nextGust = 0;
  private nextChime = 3;
  private nextStir = 6;

  constructor(mixer: Mixer, instruments: Instruments) {
    this.instruments = instruments;
    this.wind = mixer.startNoiseBand(0.5, 300, 0.7);
  }

  /** The wind gets up for a while. */
  rouse(): void {
    this.gustTarget = 1;
    this.nextGust = 2.5;
  }

  /** Leaves room for crystals that chime for another reason. */
  holdChimes(seconds: number): void {
    this.nextChime = seconds;
  }

  update(moment: Moment): void {
    const { world, dt } = moment;
    const loudness = moment.loudness(0.05);
    const breath = BREATH[world.currentLand];
    const follow = Math.min(1, dt * 0.6);
    this.freedom += (freedomOf(moment) - this.freedom) * follow;

    this.nextGust -= dt;
    if (this.nextGust <= 0) this.turnWind();
    this.gust += (this.gustTarget - this.gust) * follow;
    this.blow(breath, loudness, moment.now);

    this.nextChime -= dt;
    if (this.nextChime <= 0) this.chime(breath, loudness);

    this.nextStir -= dt;
    if (this.nextStir <= 0) this.stir(breath, loudness);
  }

  private turnWind(): void {
    this.gustTarget = Math.random() ** 1.4;
    this.nextGust = between(1.6, 5);
  }

  private blow(breath: Breath, loudness: number, now: number): void {
    const { gust, freedom } = this;
    const gain = 0.007 + 0.014 * gust + freedom * (0.014 + 0.05 * gust);
    glide(this.wind.gain.gain, gain * loudness, now, 0.5);
    glide(this.wind.filter.frequency, breath.windHz * (0.8 + 0.6 * gust), now, 0.6);
    glide(this.wind.filter.Q, breath.windResonance, now, 1);
  }

  private chime(breath: Breath, loudness: number): void {
    const isFree = this.freedom > 0.25;
    this.nextChime = isFree ? between(2.2, 7.5) : between(14, 30);
    const count = isFree ? 1 + Math.floor(Math.random() * 2.6) : 1;
    let delay = 0;
    for (let i = 0; i < count; i++) {
      this.instruments.strike('chime', {
        delay,
        gain: (0.012 + 0.06 * this.freedom) * between(0.5, 1) * loudness,
        size: 1 / between(...breath.chimePitch),
        pan: between(-0.6, 0.6),
        rank: 'small',
        room: 0.8,
        cutoff: 2600,
      });
      delay += between(0.12, 0.9);
    }
  }

  private stir(breath: Breath, loudness: number): void {
    this.nextStir = between(7, 16) / (0.6 + 0.9 * this.freedom);
    const object = breath.stirs[Math.floor(Math.random() * breath.stirs.length)]!;
    this.instruments.strike(object, {
      gain: (0.022 + 0.05 * this.freedom) * loudness,
      size: 1 / between(...breath.stirPitch),
      pan: between(-0.6, 0.6),
      rank: 'small',
      room: 0.7,
      cutoff: 900,
    });
  }
}

function freedomOf({ world }: Moment): number {
  for (const land of world.lands) if (land.id === world.currentLand) return land.moving;
  return 0;
}
