// The rounds of the Carousel. Each is a floor with thieves on it, in waves. When the last one bursts two charms and a spring
// come up; the spring throws you to the next floor, and there it begins again, with more of them. After three falls it ends.
import { TAU, clamp, seededRandom } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import { HOLLOWS, outside } from '../../../engine/model/index.ts';
import type { Born, Creature } from '../../../engine/sim/index.ts';
import { dropTrails, spread, tell } from '../../../engine/sim/index.ts';
import { silkOf } from '../../../lands/loom/sim/index.ts';
import type { Toy } from './land.ts';
import { FLOOR_R, TOYS, WELLS, WHEEL_R } from './land.ts';
import { RINK, WORTH } from './tuning.ts';

const COMMON = ['rival', 'rival', 'pod', 'bearer'];
/** Who is at home on a floor. */
const NATIVES: Readonly<Record<Toy, readonly string[]>> = {
  rings: ['rival', 'pod', 'bearer'],
  flowers: ['sneezer', 'gardener', 'kite'],
  wheel: ['spout', 'clinger'],
  silk: ['bobbin', 'pompon', 'tailor'],
  water: ['clam', 'jelly'],
  chimes: ['drummer', 'spinner'],
  crown: ['drummer', 'spinner', 'gardener', 'sneezer', 'clam'],
};
/** Those who need nothing but a floor under them. */
const GUESTS = ['spinner', 'drummer', 'gardener', 'clam', 'sneezer', 'doll', 'doll'];

export class Rounds implements Creature {
  /** Counted from 1; 0 while you are still on your way in. */
  round = 0;
  /** Which floor it is on. */
  which = 0;
  /** Waves still under the ground. */
  waves: Born[][] = [];
  /** Seconds left before the first of them rises. */
  private soon = -1;
  private isClean = true;
  private isWon = false;
  private blades = 0;
  private wasDown = false;
  private nextId = 7000;
  private readonly random: () => number;
  /** Falls given back. */
  private spared = 0;
  /** 0..1 of the way through the turn you are on, for the picture. */
  get turned(): number {
    return this.round ? (this.which + 1) / TOYS.length : 0;
  }

  constructor(world: World) {
    this.random = seededRandom(world.luck * 71 + 5);
  }

  /** Falls you may still take. */
  left(world: World): number {
    return Math.max(0, RINK.falls - world.score.falls + this.spared);
  }

  update(world: World, _intent: unknown, dt: number): void {
    const { top, clearedAt, secondAt } = world;
    if (this.round && !this.isWon && clearedAt[this.which]! >= 0) this.won(world);
    const blades = top.blades.filter(Boolean).length;
    if (blades < this.blades) this.isClean = false;
    this.blades = blades;
    if (world.phase !== 'play') return;
    this.fall(world);
    if (world.phase !== 'play' || world.thrown >= 0) return;
    const here = HOLLOWS.findIndex(({ x, y }) => Math.hypot(top.x - x, top.y - y) < FLOOR_R - 60);
    if (!this.round) {
      if (here === 0) this.begin(world, 0);
    } else if (clearedAt[this.which]! >= 0 && here >= 0 && here !== this.which) this.begin(world, here);
    if (this.soon < 0) {
      // A wave has gone up: the one after it waits its turn.
      if (this.waves.length && secondAt[this.which]! >= 0) {
        this.waves.shift();
        if (this.waves.length) secondAt[this.which] = -1;
      }
      return;
    }
    this.soon -= dt;
    // There is always somebody on the floor, or it would count as yours: the first one breaks through a little early.
    if (this.soon < 0) this.raise(world);
  }

  /** Whoever comes next, for the rules of the hollows. */
  next(which: number): readonly Born[] {
    return which === this.which && this.round ? (this.waves[0] ?? []) : [];
  }

  private begin(world: World, which: number): void {
    const { clearedAt, secondAt } = world;
    const from = this.which;
    this.round++;
    this.which = which;
    this.isClean = true;
    this.isWon = false;
    this.soon = RINK.waits;
    clearedAt[from] = clearedAt[which] = -1;
    secondAt[from] = 0;
    // The waves below count as standing, so nothing is over before it has begun.
    secondAt[which] = -1;
    this.waves = this.plan(world, which);
    world.gifts.length = 0;
    world.drops = world.drops.filter(({ trail }) => trail < dropTrails());
    const { x, y } = HOLLOWS[which]!;
    // They have been here for a while: hardly anything is left.
    spread(world, x, y, FLOOR_R * 1.7, -1);
    tell(world, 'round', x, y, { n: this.round, size: FLOOR_R });
  }

  private raise(world: World): void {
    this.soon = -1;
    const wave = this.waves.shift() ?? [];
    wave.forEach((born, i) => {
      const foe = this.make(world, born);
      Object.assign(foe, { mood: 'rising', since: -0.12 * i, alert: 0, rest: 0.9 + 0.5 * i });
      world.foes.push(foe);
      tell(world, 'foe-rise', foe.x, foe.y);
    });
    world.secondAt[this.which] = this.waves.length ? -1 : world.time;
  }

  /** Set by the country, which knows how thieves are made. */
  make: (world: World, born: Born) => Foe = () => {
    throw new Error('nobody makes thieves');
  };

  private won(world: World): void {
    this.isWon = true;
    const { score, top } = world;
    // Here you have to look after your blades.
    top.blades.fill(true);
    top.blades.fill(false, Math.min(top.blades.length, this.blades + RINK.mends));
    score.pot += RINK.round * this.round;
    if (this.isClean) {
      score.pot += RINK.clean;
      tell(world, 'clean', world.top.x, world.top.y, { n: RINK.clean });
    }
    if (this.which === TOYS.length - 1 && this.left(world) < RINK.falls && this.spared < RINK.spares) {
      this.spared++;
      tell(world, 'spared', world.top.x, world.top.y, { n: this.left(world) });
    }
  }

  private fall(world: World): void {
    const { top } = world;
    const isDown = top.down >= 0;
    if (isDown && !this.wasDown) this.isClean = false;
    this.wasDown = isDown;
    if (!isDown || this.left(world) > 0 || top.down < RINK.ends) return;
    world.phase = 'won';
    world.phaseTime = 0;
    tell(world, 'over', top.x, top.y, { n: this.round });
  }

  /** Everybody of one round, wave by wave. */
  private plan(world: World, which: number): Born[][] {
    const { round } = this;
    const toy = TOYS[which]!;
    const count = 1 + RINK.waves.filter((from) => round >= from).length;
    const all = Math.min(RINK.most, RINK.first + RINK.each * (round - 1));
    return Array.from({ length: count }, (_, k) => {
      let purse = Math.max(2.5, (all / count) * (0.85 + 0.3 * (k / count)));
      const wave: Born[] = [];
      const has = (kind: string): number => wave.filter((born) => born.kind === kind).length;
      if (toy === 'wheel' && k % 2 === 0) {
        purse -= WORTH.spout!;
        wave.push(this.place(world, which, 'spout', wave));
      }
      while (purse > 0.6 && wave.length < RINK.wave) {
        const roll = this.random();
        const pool =
          round >= RINK.guests && roll < 0.22
            ? GUESTS
            : roll < (toy === 'crown' ? 0.7 : 0.62)
              ? NATIVES[toy]
              : COMMON;
        const kind = pool[Math.floor(this.random() * pool.length)]!;
        // One or two of the big ones are plenty.
        const most =
          { spout: 1, tailor: 1, doll: 1, bearer: 2, drummer: 2, sneezer: 2, pompon: 2, bobbin: 3 }[kind] ??
          3;
        if (has(kind) >= most) {
          purse -= 0.3;
          continue;
        }
        purse -= WORTH[kind]!;
        wave.push(this.place(world, which, kind, wave));
      }
      return wave;
    });
  }

  /** Somewhere that suits it, clear of the others, of the middle and of the toys. */
  private place(world: World, which: number, kind: string, others: readonly Vec[]): Born {
    const { x, y } = HOLLOWS[which]!;
    const toy = TOYS[which]!;
    const id = -this.nextId++;
    const life = this.lifeOf(kind);
    const born = (dx: number, dy: number): Born => ({
      id,
      kind: kind as Foe['kind'],
      x: Math.round(x + dx),
      y: Math.round(y + dy),
      ...(life && { life }),
    });
    if (kind === 'spout') return born(0, 0);
    if (kind === 'bobbin' || kind === 'pompon') {
      const threads = silkOf(world).threads.filter(({ lasts }) => !lasts);
      const middles = threads.map(({ a, b }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }));
      const free = middles.filter((at) => !others.some((o) => Math.hypot(o.x - at.x, o.y - at.y) < 60));
      const at = free[Math.floor(this.random() * free.length)] ?? middles[0]!;
      return born(at.x - x, at.y - y);
    }
    let best = born(0, -300);
    let most = -1e9;
    for (let i = 0; i < 24; i++) {
      const angle = this.random() * TAU;
      let far = 190 + this.random() * 400;
      if (kind === 'clinger') far = WHEEL_R - 90 - this.random() * 120;
      if (kind === 'kite') far = 590;
      let [dx, dy] = [Math.cos(angle) * far, Math.sin(angle) * far];
      if (kind === 'jelly') {
        const well = WELLS[Math.floor(this.random() * WELLS.length)]!;
        [dx, dy] = [well.x + Math.cos(angle) * 190, well.y + Math.sin(angle) * 190];
      }
      const at = { x: x + dx, y: y + dy };
      if (outside(at.x, at.y) > -110) continue;
      let room = 240;
      for (const other of others) room = Math.min(room, Math.hypot(other.x - at.x, other.y - at.y));
      // Not where you come down.
      room = Math.min(room, Math.hypot(dx, dy - 330) * 0.9);
      if (toy === 'water' && kind !== 'jelly')
        for (const well of WELLS) room = Math.min(room, Math.hypot(well.x - dx, well.y - dy) - 40);
      if (room > most) [best, most] = [born(dx, dy), room];
    }
    return best;
  }

  /** What makes them tougher as it goes on. Filled in by the country. */
  lifeOf: (kind: string) => number | undefined = () => undefined;

  get tougher(): number {
    return 1 + RINK.tougher * Math.max(0, this.round - 1);
  }

  /** How they behave by now. */
  heat(): {
    atOnce: number;
    gap: number;
    charge: number;
    pace: number;
    nearly: number;
    blow: number;
    lasts: number;
  } {
    const [lasts, sooner, least] = RINK.lasts as [number, number, number];
    const { round } = this;
    return {
      atOnce: RINK.atOnce.filter((from) => round >= from).length,
      nearly: Math.min(RINK.crowd, 1 + Math.floor(round / RINK.crowds)),
      blow: 1 + Math.floor(round / RINK.blows),
      lasts: Math.max(least, lasts - sooner * (round - 1)),
      gap: clamp(1 - 0.03 * round, 0.3, 1),
      charge: Math.min(860, 600 + 11 * round),
      pace: Math.min(RINK.fastest, 1 + RINK.faster * Math.max(0, round - 1)),
    };
  }
}
