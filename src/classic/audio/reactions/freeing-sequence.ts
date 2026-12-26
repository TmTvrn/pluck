// A Hold letting go, in step with the picture however slowly it runs: the last blow and a breath drawn in,
// ring after ring of crystal bursting free, the wave, and then a land that sounds alive.
import { between } from '../mixer/index.ts';
import type { Scene } from './scene.ts';

const RINGS = 5;
/** Seconds after the wave at which crystals come down. */
const FALL_DELAY = 1;
/** Seconds after which it is over, whatever has been played. */
const LONGEST = 9;

/** When things happen, in seconds of world time after the last blow. */
interface Timing {
  firstRing: number;
  betweenRings: number;
  wave: number;
}
const TIMING: Timing = { firstRing: 0.55, betweenRings: 0.085, wave: 1 };
/** The Still does not burst. It lets go slowly, and almost in silence. */
const GENTLE_TIMING: Timing = { firstRing: 0.9, betweenRings: 0.42, wave: 1.7 };

export class FreeingSequence {
  private isPlaying = false;
  private isGentle = false;
  private startedAt = 0;
  private ringsPlayed = 0;
  private hasWavePlayed = false;
  private hasFallPlayed = false;

  begin(scene: Scene, isGentle: boolean): void {
    this.isPlaying = true;
    this.isGentle = isGentle;
    this.startedAt = scene.world.time;
    this.ringsPlayed = 0;
    this.hasWavePlayed = this.hasFallPlayed = false;
    scene.moment.hush(9);
    scene.mixer.duck(0.05, 5);
    if (!isGentle) playLastBlow(scene);
    playBreathIn(scene, isGentle);
  }

  update(scene: Scene): void {
    if (!this.isPlaying) return;
    const age = scene.world.time - this.startedAt;
    const { firstRing, betweenRings, wave } = this.isGentle ? GENTLE_TIMING : TIMING;
    while (this.ringsPlayed < RINGS && age >= firstRing + this.ringsPlayed * betweenRings) {
      const ring = this.ringsPlayed++;
      if (this.isGentle) playGentleRing(scene, ring);
      else playBurstingRing(scene, ring);
    }
    if (this.ringsPlayed === RINGS && !this.hasWavePlayed && age >= wave) {
      this.hasWavePlayed = true;
      playWave(scene, this.isGentle);
    }
    if (this.hasWavePlayed && !this.hasFallPlayed && age >= wave + FALL_DELAY) {
      this.hasFallPlayed = true;
      playCrystalsFalling(scene);
    }
    // A new game starts the clock again, so a negative age means this one is gone.
    if (age > LONGEST || age < 0) this.isPlaying = false;
  }
}

function playLastBlow({ play }: Scene): void {
  play.strike('thunk', { gain: 0.7, size: 1.5, rank: 'vital', isBig: true });
  play.rumble({ from: 100, to: 36, seconds: 0.4, gain: 0.6, rank: 'vital', isBig: true });
}

function playBreathIn({ play }: Scene, isGentle: boolean): void {
  play.whoosh({
    delay: 0.12,
    from: 180,
    to: 620,
    resonance: 1.4,
    seconds: isGentle ? 3 : 1.4,
    gain: isGentle ? 0.16 : 0.24,
    attack: isGentle ? 2 : 1,
    rank: 'vital',
    isBig: true,
    room: 0.4,
  });
}

function playGentleRing({ play }: Scene, ring: number): void {
  play.strike('rim', {
    gain: 0.03,
    size: between(0.8, 2),
    rank: 'vital',
    isBig: true,
    room: 1,
    pan: between(-0.5, 0.5),
  });
  play.strike('chime', {
    gain: 0.1,
    size: 1.9 - ring * 0.2,
    rank: 'vital',
    isBig: true,
    room: 0.8,
    pan: between(-0.6, 0.6),
  });
}

function playBurstingRing(scene: Scene, ring: number): void {
  const { play } = scene;
  if (ring === 0) playFirstBurst(scene);
  const side = ring % 2 ? 1 : -1;
  play.strike('smash', {
    gain: 0.22 - ring * 0.02,
    size: 1.5 - ring * 0.16,
    rank: 'vital',
    isBig: true,
    room: 0.5,
    pan: side * 0.4,
  });
  play.strike('crumble', { delay: 0.12, gain: 0.2, size: 1.5, rank: 'large', isBig: true, pan: -side * 0.4 });
}

function playFirstBurst({ play }: Scene): void {
  play.rumble({ from: 96, to: 30, seconds: 1.3, gain: 0.44, attack: 0.012, rank: 'vital', isBig: true });
  play.strike('stretch', { gain: 0.24, size: 2.2, rank: 'vital', isBig: true, room: 0.4 });
  play.whoosh({
    filter: 'lowpass',
    from: 2200,
    to: 120,
    resonance: 0.5,
    seconds: 0.9,
    gain: 0.2,
    attack: 0.006,
    rank: 'vital',
    isBig: true,
  });
}

function playWave({ play }: Scene, isGentle: boolean): void {
  play.rumble({
    from: 30,
    to: 46,
    seconds: isGentle ? 3.4 : 2,
    gain: isGentle ? 0.16 : 0.26,
    attack: 0.5,
    rank: 'vital',
    isBig: true,
  });
  play.whoosh({
    from: 150,
    to: 900,
    resonance: 0.5,
    seconds: isGentle ? 4.5 : 2.6,
    gain: isGentle ? 0.2 : 0.3,
    attack: isGentle ? 1.6 : 0.7,
    rank: 'vital',
    isBig: true,
    room: 0.5,
  });
}

/** Crystals coming down, and then the land goes on by itself. */
function playCrystalsFalling({ play, moment, land }: Scene): void {
  for (let i = 0; i < 9; i++)
    play.strike('chime', {
      delay: i * between(0.22, 0.5),
      gain: 0.085 * (1 - i * 0.06),
      size: 1 / between(0.5, 1.5),
      rank: 'large',
      isBig: true,
      room: 0.9,
      pan: between(-0.6, 0.6),
      cutoff: 3000,
    });
  moment.hush(0.8);
  land.holdChimes(4);
}
