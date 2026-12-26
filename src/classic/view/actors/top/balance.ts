import * as THREE from 'three';
import { Spring, approach, clamp, followShare, smoothstep } from '../../../../math/index.ts';
import type { GameEvent, Top } from '../../../model/index.ts';
import type { Frame } from '../../stage/index.ts';
import type { Moment } from './moment.ts';

const SCALE = 0.94;
/** Blows nearer than this were yours. */
const NEAR = 130;
/** Speeding up faster than this looks no different. Units per second, per second. */
const MOST_ACCELERATION = 2600;
/** Radians of lean for each unit of acceleration, and of speed. */
const LEAN_BY_ACCELERATION = 0.00021;
const LEAN_BY_SPEED = 0.00034;
const MOST_LEAN = 0.5;
const MOST_TILT = 1.35;
/** How wide it sways in calm mode, at most. */
const CALM_SWAY = 0.12;
/** How far above the ground its tip is. */
const ON_GROUND = 1.5;
const ON_RAIL = 13;
const IN_A_GRIP = 44;
/** Seconds it takes to fall over. */
const FALLING = 0.7;

const axis = new THREE.Vector3();
const part = new THREE.Matrix4();

/** How the top stands: it leans into every change of speed, sways, squashes under blows, and falls over. */
export class Balance {
  /** Which way up it is. */
  readonly lean = new THREE.Quaternion();
  /** Squashed along the line of the last blow. */
  readonly squashed = new THREE.Matrix4();
  /** How fast it looks to spin, 0..1. It dies away as the top falls. */
  spin = 0;
  private readonly leanX = new Spring(150, 13);
  private readonly leanY = new Spring(150, 13);
  private readonly squash = new Spring(420, 15);
  /** The way the last blow went. */
  private blowX = 0;
  private blowY = 1;
  private lastVx = 0;
  private lastVy = 0;
  private accelerationX = 0;
  private accelerationY = 0;
  private downFor = 0;
  /** 0 standing, 1 lying. */
  private fall = 0;
  /** Where it is in its sway, in radians. */
  private gait = 0;
  private lift = 0;

  reset(top: Top): void {
    this.lastVx = top.vx;
    this.lastVy = top.vy;
    this.downFor = 0;
    this.lift = 0;
  }

  react(event: GameEvent, top: Top): void {
    switch (event.type) {
      case 'part':
      case 'bump':
        if (Math.hypot(event.x - top.x, event.y - top.y) < NEAR) this.blow(event.nx, event.ny, event.speed);
        return;
      case 'latch':
        return this.blow(0, 1, 200);
      case 'hit': {
        const speed = Math.hypot(top.vx, top.vy) || 1;
        return this.blow(top.vx / speed, top.vy / speed, 500);
      }
      case 'surge':
        return this.push(event.angle, -6);
      case 'throw':
        return this.push(event.angle, 3.4);
      case 'reset':
        return this.squash.kick(8);
    }
  }

  /** Works out everything, and sets the moment's height. */
  update(moment: Moment): void {
    this.feelAcceleration(moment);
    this.fallOver(moment);
    this.tilt(moment);
    this.standOn(moment);
    this.squeeze(moment);
  }

  private blow(x: number, y: number, speed: number): void {
    const length = Math.hypot(x, y);
    if (length > 0.01) {
      this.blowX = x / length;
      this.blowY = y / length;
    }
    this.squash.kick(clamp(speed / 60, 2, 9));
  }

  private push(angle: number, kick: number): void {
    this.squash.kick(kick);
    this.blowX = Math.sin(angle);
    this.blowY = -Math.cos(angle);
  }

  private feelAcceleration({ top, dt }: Moment): void {
    if (dt <= 0) return;
    const share = followShare(14, dt);
    const x = clamp((top.vx - this.lastVx) / dt, -MOST_ACCELERATION, MOST_ACCELERATION);
    const y = clamp((top.vy - this.lastVy) / dt, -MOST_ACCELERATION, MOST_ACCELERATION);
    this.accelerationX += (x - this.accelerationX) * share;
    this.accelerationY += (y - this.accelerationY) * share;
    this.lastVx = top.vx;
    this.lastVy = top.vy;
  }

  private fallOver({ top, dt, isDown }: Moment): void {
    this.downFor = isDown ? this.downFor + dt : Math.max(0, Math.min(1, this.downFor) - dt * 2.5);
    this.fall = smoothstep(this.downFor / FALLING);
    this.spin = isDown ? top.spin * (1 - this.fall) : top.spin;
    this.gait += dt * (isDown ? 11 - 6 * this.fall : 6.5 + this.spin * 5);
  }

  /**
   * Lean with the push and the pull; sway on top of that, wider the slower it spins; and lie rolling about
   * once down.
   */
  private tilt({ frame, top, dt, isDown }: Moment): void {
    const { spin, fall, gait } = this;
    const wobble = isDown ? 1 : Math.max(top.wobble, clamp((0.3 - spin) / 0.3, 0, 1) * 0.55);
    const wide = 0.035 + wobble * 0.34;
    const sway = frame.calm ? Math.min(CALM_SWAY, wide) : wide;
    const roll = fall * 0.57;
    let x = this.accelerationX * LEAN_BY_ACCELERATION + top.vx * LEAN_BY_SPEED;
    let y = this.accelerationY * LEAN_BY_ACCELERATION + top.vy * LEAN_BY_SPEED;
    const wanted = Math.hypot(x, y);
    if (wanted > MOST_LEAN) {
      x *= MOST_LEAN / wanted;
      y *= MOST_LEAN / wanted;
    }
    x =
      this.leanX.pullTo(x, dt) * (1 - fall) +
      Math.sin(gait) * sway * (1 - fall) +
      Math.sin(gait * 0.6) * roll;
    y =
      this.leanY.pullTo(y, dt) * (1 - fall) +
      Math.cos(gait) * sway * (1 - fall) +
      Math.cos(gait * 0.6) * roll;
    const tilt = Math.hypot(x, y);
    if (tilt > 1e-4) this.lean.setFromAxisAngle(axis.set(y / tilt, 0, -x / tilt), Math.min(MOST_TILT, tilt));
    else this.lean.identity();
  }

  private standOn(moment: Moment): void {
    const { frame, top, dt } = moment;
    let lift = top.mode === 'rail' ? ON_RAIL : ON_GROUND;
    if (top.mode === 'held' && isGripped(frame)) lift = IN_A_GRIP;
    this.lift = approach(this.lift, lift, 16, dt);
    moment.height = frame.ground(top.x, top.y) + this.lift;
  }

  /** Squash along the line of the blow, bulge across it. */
  private squeeze({ frame, dt }: Moment): void {
    const squash = clamp(this.squash.pullTo(0, dt), -0.45, 0.5) * (frame.calm ? 0.5 : 1);
    const angle = Math.atan2(this.blowX, this.blowY);
    this.squashed.makeRotationY(angle);
    part.makeScale((1 + squash * 0.55) * SCALE, (1 + squash * 0.35) * SCALE, (1 - squash * 0.8) * SCALE);
    this.squashed.multiply(part);
    this.squashed.multiply(part.makeRotationY(-angle));
  }
}

const isGripped = ({ world }: Frame): boolean => world.holds.some((hold) => Boolean(hold.memory.grip));
