// Turns the frames of whatever screen it is into the even ticks of the game, and back into an even picture. The game runs
// 120 ticks a second. A screen of 60, 90 or 144 pictures a second never fits exactly, so each picture shows the moment
// between the last two ticks that is due now: nothing judders, and slow motion is smooth. A press waits here until the
// game can use it.
import { SLOWEST, SLOWS, STOPS, WAITS } from '../engine/index.ts';
import type { GameEvent, Intent, World } from '../engine/model/index.ts';
import { TICK } from '../engine/sim/index.ts';

/** A frame may be this long. A slower machine plays slower, instead of falling further and further behind. */
const LONGEST = 0.05;
/** Longer than this was no frame but a pause: a hidden window, a dialog. The game goes on as if nothing had been. */
const AWAY = 2;

/** How much time a frame counts for, from how long it took. */
export function frameTime(took: number): number {
  if (!(took > 0)) return 0;
  return took > AWAY ? 1 / 60 : Math.min(LONGEST, took);
}

/** What moves evenly, and how far it may go in a tick before it counts as a leap that must not be smoothed away. */
const MOVES: Record<string, number> = {
  x: 60,
  y: 60,
  r: 20,
  lift: 60,
  bendX: 40,
  bendY: 40,
  turn: 0.7,
  angle: 0.7,
  gaze: 0.7,
  low: 0.7,
  drift: 60,
  push: 40,
  // How far a petal is open, a foot lifted, a moon grown, the wind-up box leant.
  open: 0.3,
  up: 0.3,
  grown: 0.3,
  lean: 0.3,
  breath: 0.3,
};
/** Clocks: they only ever run on by a tick, or begin again. */
const CLOCKS = new Set(['time', 'phaseTime', 'thrown', 'since', 'age']);

/** Remembers where everything was a tick ago, and puts it in between for as long as a picture takes. */
export class Between {
  private readonly things: Record<string, unknown>[] = [];
  private readonly keys: string[] = [];
  private readonly was: number[] = [];
  private readonly is: number[] = [];
  private many = 0;
  private readonly met = new Set<object>();

  /** Before a tick. */
  remember(roots: readonly object[]): void {
    this.many = 0;
    this.met.clear();
    for (const root of roots) this.walk(root as Record<string, unknown>, 0);
  }

  private walk(it: Record<string, unknown>, depth: number): void {
    if (this.met.has(it)) return;
    this.met.add(it);
    for (const key in it) {
      const value = it[key];
      if (typeof value === 'number') {
        if (!(key in MOVES) && !CLOCKS.has(key)) continue;
        this.things[this.many] = it;
        this.keys[this.many] = key;
        this.was[this.many++] = value;
      } else if (typeof value === 'object' && value && depth < 4 && !SKIPPED.has(key) && isPlain(value))
        this.walk(value as Record<string, unknown>, depth + 1);
    }
  }

  /** `share`: 0 a tick ago, 1 now. Undo it with `restore` before the game goes on. */
  show(share: number): void {
    for (let i = 0; i < this.many; i++) {
      const [thing, key, was] = [this.things[i]!, this.keys[i]!, this.was[i]!];
      const now = thing[key] as number;
      this.is[i] = now;
      const step = now - was;
      if (step === 0) continue;
      if (CLOCKS.has(key) ? step > 0 && step < TICK * 1.5 : Math.abs(step) < MOVES[key]!)
        thing[key] = was + step * share;
    }
  }

  restore(): void {
    for (let i = 0; i < this.many; i++) this.things[i]![this.keys[i]!] = this.is[i];
  }
}
/** Big, or never moving. */
const SKIPPED = new Set([
  'paint',
  'events',
  'drops',
  'score',
  'charms',
  'country',
  'land',
  'world',
  'points',
]);
const isPlain = (it: object): boolean =>
  !ArrayBuffer.isView(it) && !(it instanceof Map) && !(it instanceof Set) && !(it instanceof WeakSet);

/** Whatever is played: one tick on. */
export interface Plays {
  readonly world: World;
  readonly creature: object;
  tick(intent: Intent): void;
}

export class Pace {
  private unspent = 0;
  /** Seconds left of standing still after a heavy blow. */
  private stopped = 0;
  /** Seconds left of slow motion, and how long it was. */
  private slowed = 0;
  private slowedFor = 1;
  /** Seconds a press goes on waiting for its moment. Standing still uses none of it. */
  private dash = 0;
  private shoot = 0;
  private hold = 0;
  private readonly between = new Between();

  again(): void {
    this.unspent = this.stopped = this.slowed = this.dash = this.shoot = this.hold = 0;
    this.between.remember([]);
  }

  /** So many seconds on. `intent` is what the hands hold now, and what they have pressed since the last time. */
  advance(
    game: Plays,
    dt: number,
    intent: Intent,
    tapped: { shoot: boolean; hold: boolean } = NOTHING,
  ): void {
    if (intent.dash) this.dash = WAITS.dash;
    if (tapped.shoot) this.shoot = WAITS.shoot;
    if (tapped.hold) this.hold = TICK;
    this.stopped -= dt;
    this.slowed = Math.max(0, this.slowed - dt);
    const pace = SLOWEST + (1 - SLOWEST) * (1 - this.slowed / this.slowedFor) ** 2;
    if (this.stopped <= 0) this.unspent += dt * pace;
    while (this.unspent >= TICK) {
      this.unspent -= TICK;
      if (this.unspent < TICK) this.between.remember([game.world, game.creature]);
      this.tick(game, intent);
    }
  }

  /** The game holds still while something is shown: the blows and slow motion run out, and no press is kept for later. */
  wait(dt: number): void {
    this.stopped -= dt;
    this.slowed = Math.max(0, this.slowed - dt);
    this.dash = this.shoot = this.hold = 0;
  }

  /** A press is offered to the game tick after tick, until something comes of it or its time is up. */
  private tick(game: Plays, { x, y, shoot, hold }: Intent): void {
    const { top, events } = game.world;
    const [dashRest, shootRest, before] = [top.dashRest, top.shootRest, events.length];
    game.tick({
      x,
      y,
      shoot: shoot || this.shoot > 0,
      hold: hold || this.hold > 0,
      dash: this.dash > 0,
    });
    const isDashed =
      top.dashRest > dashRest ||
      events.slice(before).some(({ type }) => type === 'dash' || type === 'slingshot');
    this.dash = isDashed ? 0 : this.dash - TICK;
    this.shoot = top.shootRest > shootRest ? 0 : this.shoot - TICK;
    this.hold -= TICK;
  }

  /** Heavy blows stop the world for a moment, the greatest slow it down. */
  feel(events: readonly GameEvent[]): void {
    for (const { type } of events) {
      this.stopped = Math.max(this.stopped, STOPS[type] ?? 0);
      if ((SLOWS[type] ?? 0) > this.slowed) this.slowed = this.slowedFor = SLOWS[type]!;
    }
  }

  /** Runs `draw` with the world as it is at this very moment, and leaves the world exactly as it was. */
  show(draw: () => void): void {
    this.between.show(Math.min(1, this.unspent / TICK));
    try {
      draw();
    } finally {
      this.between.restore();
    }
  }
}
const NOTHING = { shoot: false, hold: false };
