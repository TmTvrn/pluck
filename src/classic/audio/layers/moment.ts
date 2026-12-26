import { clamp } from '../../../math/index.ts';
import type { World } from '../../model/index.ts';

/** Share of the first fade-in covered each second. */
const FADE_IN_SPEED = 0.6;

/** What every sound needs to know about this frame. One object, brought up to date each time. */
export class Moment {
  /** Set by begin(), before anything reads it. */
  world!: World;
  dt = 0;
  /** When changes made this frame take hold, on the audio clock. */
  now = 0;
  isMuted = false;
  /** How fast the world is really running, 0..1: less in slow motion, 0 when it is stopped. */
  pace = 1;
  /** 0..1, rising once, so that nothing starts with a jolt. */
  fadeIn = 0;
  private hushLeft = 0;
  private lastWorldTime = 0;

  /** Everything endless goes nearly silent for a while. */
  hush(seconds: number): void {
    this.hushLeft = seconds;
  }

  /** Called first in a frame, so that reactions can look around. */
  begin(world: World, dt: number, now: number, isMuted: boolean): void {
    this.world = world;
    this.dt = dt;
    this.now = now;
    this.isMuted = isMuted;
    if (dt > 0) {
      const pace = clamp((world.time - this.lastWorldTime) / dt, 0, 1);
      this.pace += (pace - this.pace) * Math.min(1, dt * 14);
    }
    this.lastWorldTime = world.time;
  }

  /** Called after the reactions, which may have asked for a hush. */
  passTime(): void {
    this.hushLeft = Math.max(0, this.hushLeft - this.dt);
    this.fadeIn = Math.min(1, this.fadeIn + this.dt * FADE_IN_SPEED);
  }

  /** 0..1. `whenHushed` is the share that is left during a hush. */
  loudness(whenHushed = 0.06): number {
    return (this.hushLeft > 0 ? whenHushed : 1) * this.fadeIn;
  }

  /** Pitches sink a little in slow motion. */
  get sag(): number {
    return 0.7 + 0.3 * this.pace;
  }

  /** The top makes no sound while it lies on its side, or on the title and at the end. */
  get isTopSilent(): boolean {
    const { phase, top } = this.world;
    return top.mode === 'down' || phase === 'title' || phase === 'ending';
  }
}
