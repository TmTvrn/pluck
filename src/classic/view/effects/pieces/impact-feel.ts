// Weight: held frames, slow motion, a tremor that rolls, a shove of the camera and a zoom punch.
// This game is in constant contact, so the scale is set by its smallest hits: a bumper barely moves the picture, a freed Hold moves everything.
import { clamp } from '../../../../math/index.ts';
import { chance } from './random.ts';

/** How far a tremor may usually go, in ground units. */
const USUAL_TREMOR_LIMIT = 8;
const MOST_TREMORS = 8;
/** Freezes shorter than this share a cooldown, so a run of bumpers stays fluid. In seconds. */
const SMALL_FREEZE = 0.045;
const SMALL_FREEZE_COOLDOWN = 0.24;
/** The springs are stepped at least this finely, in seconds. */
const SPRING_STEP = 0.008;
const MOST_SHOVE = 14;

interface Tremor {
  age: number;
  life: number;
  strength: number;
  /** Direction of the blow; 0, 0 when it has none. */
  x: number;
  y: number;
  seed: number;
}

/** Pulled back to rest at 0 after every push. */
class Spring {
  value = 0;
  private speed = 0;
  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}
  push(speed: number): void {
    this.speed += speed;
  }
  step(dt: number): void {
    this.speed += (-this.value * this.stiffness - this.speed * this.damping) * dt;
    this.value += this.speed * dt;
  }
  reset(): void {
    this.value = this.speed = 0;
  }
}

export class ImpactFeel {
  /** In ground units; `punch` is a share of the camera's distance. */
  readonly shake = { x: 0, y: 0, punch: 0 };
  /** Speed of the game this frame: 1 full, 0 frozen. */
  rate = 1;
  /** How far a tremor may go, in ground units. */
  tremorLimit = USUAL_TREMOR_LIMIT;
  private freezeLeft = 0;
  private smallFreezeCooldown = 0;
  private slowLeft = 0;
  private slowLength = 1;
  private slowRate = 1;
  private readonly tremors: Tremor[] = [];
  private readonly shoveX = new Spring(520, 30);
  private readonly shoveY = new Spring(520, 30);
  private readonly zoom = new Spring(260, 20);
  private clock = 0;

  reset(): void {
    this.freezeLeft = this.slowLeft = 0;
    this.rate = 1;
    this.restoreTremorLimit();
    this.tremors.length = 0;
    for (const spring of [this.shoveX, this.shoveY, this.zoom]) spring.reset();
    this.rest();
  }

  restoreTremorLimit(): void {
    this.tremorLimit = USUAL_TREMOR_LIMIT;
  }

  /** Counts down freezes and slow motion in real time, and says how fast the game may run this frame. */
  pace(dt: number, isCalm: boolean): number {
    this.smallFreezeCooldown = Math.max(0, this.smallFreezeCooldown - dt);
    if (isCalm) this.freezeLeft = this.slowLeft = 0;
    return (this.rate = this.nextRate(dt));
  }

  private nextRate(dt: number): number {
    if (this.freezeLeft > 0) {
      this.freezeLeft -= dt;
      return 0;
    }
    if (this.slowLeft > 0) {
      this.slowLeft = Math.max(0, this.slowLeft - dt);
      const progress = 1 - this.slowLeft / this.slowLength;
      return this.slowRate + (1 - this.slowRate) * progress * progress;
    }
    return 1;
  }

  /** A held frame. */
  freeze(seconds: number): void {
    if (seconds < SMALL_FREEZE) {
      if (this.smallFreezeCooldown > 0) return;
      this.smallFreezeCooldown = SMALL_FREEZE_COOLDOWN;
    }
    this.freezeLeft = Math.max(this.freezeLeft, seconds);
  }

  /** Slow motion that starts at `rate` and eases back to full speed. A shorter one never cuts off a longer one. */
  slowDown(seconds: number, rate: number): void {
    if (seconds < this.slowLeft) return;
    this.slowLeft = this.slowLength = seconds;
    this.slowRate = rate;
  }

  /** Makes the picture roll. With a direction (0 up, clockwise), four fifths of it runs along the blow. */
  tremble(strength: number, seconds: number, direction?: number): void {
    if (this.tremors.length >= MOST_TREMORS) this.tremors.shift();
    this.tremors.push({
      age: 0,
      life: seconds,
      strength,
      x: direction === undefined ? 0 : Math.sin(direction),
      y: direction === undefined ? 0 : -Math.cos(direction),
      seed: chance() * 90,
    });
  }

  /** Knocks the camera sideways; it springs back. */
  shove(direction: number, strength: number): void {
    this.shoveX.push(Math.sin(direction) * strength * 22);
    this.shoveY.push(-(Math.cos(direction) * strength * 22));
  }

  /** Knocks the camera closer (or further, below zero); it springs back. */
  punchZoom(strength: number): void {
    this.zoom.push(strength * 14);
  }

  update(realSeconds: number, isCalm: boolean): void {
    const dt = Math.min(0.05, realSeconds);
    this.clock += dt;
    const tremor = this.rollTremors(dt);
    const steps = Math.max(1, Math.round(dt / SPRING_STEP));
    for (let i = 0; i < steps; i++) {
      this.shoveX.step(dt / steps);
      this.shoveY.step(dt / steps);
      this.zoom.step(dt / steps);
    }
    if (isCalm) {
      this.rest();
      return;
    }
    const reach = Math.hypot(tremor.x, tremor.y);
    const kept = reach > this.tremorLimit ? this.tremorLimit / reach : 1;
    this.shake.x = tremor.x * kept + clamp(this.shoveX.value, -MOST_SHOVE, MOST_SHOVE);
    this.shake.y = tremor.y * kept + clamp(this.shoveY.value, -MOST_SHOVE, MOST_SHOVE);
    this.shake.punch = clamp(this.zoom.value, -0.05, 0.08);
  }

  private rollTremors(dt: number): { x: number; y: number } {
    const sum = { x: 0, y: 0 };
    for (let i = this.tremors.length - 1; i >= 0; i--) {
      const tremor = this.tremors[i]!;
      tremor.age += dt;
      if (tremor.age >= tremor.life) {
        this.tremors.splice(i, 1);
        continue;
      }
      const strength = tremor.strength * (1 - tremor.age / tremor.life) ** 2;
      const time = (this.clock + tremor.seed) * 1.9;
      const along = rollingNoise(time) * strength;
      const across = rollingNoise(time + 40) * strength;
      if (tremor.x || tremor.y) {
        sum.x += tremor.x * along - tremor.y * across * 0.25;
        sum.y += tremor.y * along + tremor.x * across * 0.25;
      } else {
        sum.x += along;
        sum.y += across;
      }
    }
    return sum;
  }

  private rest(): void {
    this.shake.x = this.shake.y = this.shake.punch = 0;
  }
}

/** Sines that never line up, so a shake rolls instead of rattling. */
const rollingNoise = (time: number): number =>
  Math.sin(time * 17.1) * 0.43 + Math.sin(time * 31.7) * 0.27 + Math.sin(time * 7.3) * 0.3;
