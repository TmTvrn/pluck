// How soft things move: they overshoot, settle, follow and wander.
import { shortestTurn } from './angles.ts';
import { followShare } from './easing.ts';

/** A long frame is taken in steps of about a sixtieth, so that a stiff spring stays stable. Seconds. */
const LONGEST_STEP = 0.0167;
/** After this long any spring here has settled, so there is no more to catch up. Seconds. */
const LONGEST_CATCH_UP = 4;

/** A value on a spring, for anything soft. */
export class Spring {
  value: number;
  private readonly stiffness: number;
  private readonly damping: number;
  private speed = 0;

  constructor(stiffness = 160, damping = 11, start = 0) {
    this.stiffness = stiffness;
    this.damping = damping;
    this.value = start;
  }

  /** Lets the spring pull toward `target` for `dt` seconds. Returns where it has got to. */
  pullTo(target: number, dt: number): number {
    const steps = dt > 0.017 ? Math.ceil(dt / LONGEST_STEP) : 1;
    const step = Math.min(dt, LONGEST_CATCH_UP) / steps;
    for (let i = 0; i < steps; i++) {
      this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * step;
      this.value += this.speed * step;
    }
    return this.value;
  }

  kick(speed: number): void {
    this.speed += speed;
  }
}

/** An angle that follows another without spinning the long way round. */
export class Heading {
  angle: number;

  constructor(angle = Math.PI) {
    this.angle = angle;
  }

  follow(target: number, rate: number, dt: number): number {
    this.angle += shortestTurn(this.angle, target) * followShare(rate, dt);
    return this.angle;
  }
}

/** Springs from 0 to 1: overshoots, then settles. */
export const overshoot = (t: number): number =>
  t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.cos(t * 11) * Math.exp(-t * 5.5) * (1 - t);

/** Smooth wandering, -1..1. Each `seed` wanders its own way. */
export const wander = (time: number, seed: number): number =>
  Math.sin(time * 0.83 + seed * 12.9) * 0.5 +
  Math.sin(time * 1.71 + seed * 4.1) * 0.3 +
  Math.sin(time * 3.13 + seed * 7.7) * 0.2;
