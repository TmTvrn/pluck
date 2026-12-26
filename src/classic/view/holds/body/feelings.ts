// What a Hold feels, as numbers that ease from one moment to the next. Every part of its body reads these.
import type { Vec } from '../../../../math/index.ts';
import { Spring, approach, followShare, smoothstep } from '../../../../math/index.ts';
import type { GameEvent, Hold } from '../../../model/index.ts';
import type { Frame } from '../../stage/index.ts';

/** Out of sight for longer than this, and a Hold must catch up. Seconds. */
const LONGEST_GAP = 0.25;
/** Long enough for everything in it to arrive where it was going. Seconds. */
const CATCH_UP = 4;
const LONGEST_FRAME = 0.05;
/** How quickly fright wears off, per second. */
const CALMING = 1.4;

export class Feelings {
  /** Its own clock, so that no two breathe together. Seconds. */
  time = 0;
  /** Since it was last drawn. Seconds. */
  dt = 0;
  /** The world's clock: what the simulation stamps things with. Seconds. */
  worldTime = 0;
  /** The player asked for less movement. */
  isCalm = false;
  /** 0 asleep, 1 awake. */
  awake = 0;
  /** Seconds since it let go; 0 while it holds on. */
  freeFor = 0;
  /** 0..1, wearing off. */
  fright = 0;
  /** How far it has wound up to strike, 0..1. */
  windUp = 0;
  /** What the last blow is doing to the organ: where it is pushed, and how squashed it is. */
  readonly flinch = { x: 0, z: 0, squash: 0 };
  private readonly shock = new Spring(240, 10);
  private readonly blowFrom: Vec = { x: 0, y: 1 };
  private isFresh = true;

  constructor(private readonly hold: Hold) {}

  get asleep(): number {
    return 1 - smoothstep(this.awake);
  }

  /** Moves the clocks on. Comes before react(), which comes before settle(). */
  tick(frame: Frame): void {
    const { hold } = this;
    const now = frame.world.time;
    const isFirst = this.isFresh;
    this.isFresh = false;
    this.dt = isFirst || now - this.worldTime > LONGEST_GAP ? CATCH_UP : Math.min(LONGEST_FRAME, frame.dt);
    this.isCalm = frame.calm;
    this.time = frame.time + hold.x * 0.013;
    this.worldTime = now;
    this.freeFor = hold.freedAt === undefined ? 0 : Math.max(0.0001, now - hold.freedAt);
    // At the very start of a game it is seen to wake; anywhere else it is as awake as it should be at once.
    const wakesBeforeUs = isFirst && now < 0.5 && !this.freeFor;
    this.awake +=
      ((hold.awake || this.freeFor ? 1 : 0) - this.awake) *
      followShare(hold.awake ? 2.4 : 1.1, wakesBeforeUs ? 0 : this.dt);
  }

  /** `event` happened to this Hold. */
  react(event: GameEvent): void {
    switch (event.type) {
      case 'crack':
      case 'break':
        this.fright = Math.max(this.fright, 0.6);
        break;
      case 'organ-hit':
      case 'organ-shut': {
        const x = event.x - this.hold.x;
        const y = event.y - this.hold.y;
        const length = Math.hypot(x, y) || 1;
        this.blowFrom.x = x / length;
        this.blowFrom.y = y / length;
        this.startle(event.type === 'organ-hit' ? 11 : 4);
        break;
      }
      case 'wake':
      case 'phase':
        this.startle(7);
    }
  }

  settle(): void {
    this.fright = Math.max(0, this.fright - this.dt * CALMING);
    this.windUp = approach(this.windUp, this.hold.organ.windUp, 26, this.dt);
    const shock = this.shock.pullTo(0, this.dt);
    this.flinch.x = -this.blowFrom.x * shock * 16;
    this.flinch.z = -this.blowFrom.y * shock * 16;
    this.flinch.squash = shock;
  }

  /** A fast shiver, up to `size` either way. Each `seed` shivers out of step. */
  tremble(seed: number, size: number): number {
    return this.isCalm || size === 0 ? 0 : Math.sin(this.time * 53 + seed * 2.1) * size;
  }

  private startle(kick: number): void {
    this.fright = 1;
    this.shock.kick(kick);
  }
}
