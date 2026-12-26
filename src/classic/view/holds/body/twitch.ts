import { wander } from '../../../../math/index.ts';

interface Habit {
  /** Seconds between one and the next: at least this, and up to `spread` more. */
  wait: number;
  spread: number;
  /** How quickly it is over, per second. */
  fading: number;
}

/** Something small that happens now and then: a blink, a flick of the ear, a lick of the lips. */
export class Twitch {
  /** Jumps to 1, then wears off. */
  strength = 0;

  constructor(
    private secondsToNext: number,
    /** Which wandering number sets its rhythm, and how quickly that wanders. */
    private readonly seed: number,
    private readonly restlessness: number,
  ) {}

  update(time: number, dt: number, habit: Habit, mayStart = true): void {
    this.secondsToNext -= dt;
    if (this.secondsToNext < 0) {
      this.secondsToNext = habit.wait + habit.spread * Math.abs(wander(time * this.restlessness, this.seed));
      if (mayStart) this.strength = 1;
    }
    this.strength = Math.max(0, this.strength - dt * habit.fading);
  }

  /** 0, up to 1 halfway through, and back to 0. */
  get swing(): number {
    return Math.sin(Math.min(1, this.strength) * Math.PI);
  }
}
