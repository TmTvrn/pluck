// Teaches by doing: one short line at the moment it is useful, gone for good once you have done it. No page needed.
import { GROOVES, HOLLOWS, PLACE } from '../model/index.ts';
import type { EventType, GameEvent, World } from '../model/index.ts';
import { HERE, duelOf } from '../sim/index.ts';

export type Lesson =
  | 'move'
  | 'shoot'
  | 'catch'
  | 'throw'
  | 'dash'
  | 'whirl'
  | 'ram'
  | 'fetch'
  | 'spring'
  | 'strike'
  | 'charm'
  | 'dive'
  | 'respin'
  | 'duel'
  | 'own';

/** Seconds a line stays, and seconds of quiet before it may come back. */
const SHOWS: Record<Lesson, readonly [number, number]> = {
  move: [6, 5],
  shoot: [6, 8],
  catch: [4, 6],
  throw: [9, 1],
  dash: [5, 9],
  whirl: [12, 2],
  ram: [99, 0],
  fetch: [5, 20],
  spring: [6, 12],
  strike: [99, 0],
  dive: [3, 0],
  respin: [99, 0],
  charm: [8, 14],
  duel: [99, 0],
  own: [99, 0],
};
/** Once the Still is awake there is enough to look at: a line comes back only this much later. */
const CALM = 30;

/** These push aside whatever is being read. */
const CANNOT_WAIT: ReadonlySet<Lesson> = new Set(['ram', 'throw', 'dive', 'strike', 'respin', 'duel', 'own']);
/** And these are what a fight is about. */
const HELPS_IN_FIGHT: ReadonlySet<Lesson> = new Set(['strike', 'throw', 'ram', 'own', 'respin']);

/** You have done it once: that is enough. The rest of the lessons ask for more than that. */
const TAUGHT: Partial<Record<EventType, Lesson>> = {
  'foe-hit': 'shoot',
  'boss-hit': 'shoot',
  'arc-hit': 'shoot',
  catch: 'catch',
  dash: 'dash',
  throw: 'throw',
  spring: 'spring',
  charm: 'charm',
  charged: 'whirl',
  'blade-back': 'fetch',
  slingshot: 'dash',
};

/** Once shown, a line stays at least this long; the whirl takes a moment to get into. */
const least = (lesson: Lesson): number => (lesson === 'whirl' ? 4 : 1.3);

export class Teacher {
  private line: Lesson | null = null;
  private changedAt = -9;
  private readonly learnt = new Set<Lesson>();
  private readonly since = new Map<Lesson, number>();
  /** Blows that went home through its open mouth. */
  private strikes = 0;
  /** Rivals sent flying. */
  private flung = 0;
  /** Old Hum lies there. */
  private hasFallen = false;

  has = (lesson: Lesson): boolean => this.learnt.has(lesson);

  /** The line to show now, if any. */
  update(world: World, events: readonly GameEvent[]): Lesson | null {
    const { top } = world;
    this.watch(world, events);
    if (world.phase !== 'play' || world.thrown >= 0 || world.boss.mood === 'freed' || top.down >= 0)
      return null;
    const now = world.phaseTime;
    let next: Lesson | null = null;
    for (const lesson of this.useful(world))
      if (this.mayShow(lesson, world)) {
        next = lesson;
        break;
      }
    // Long enough to be read, unless you have done it or something cannot wait.
    const isGone = this.line === 'own' && !HERE.hint?.(world);
    const isRead = !this.line || isGone || now < this.changedAt || now - this.changedAt > least(this.line);
    if (this.line && !isRead && !this.learnt.has(this.line) && !(next && CANNOT_WAIT.has(next)))
      return this.line;
    if (next !== this.line) this.changedAt = now;
    this.line = next;
    return next;
  }

  private watch({ top, thrown, boss }: World, events: readonly GameEvent[]): void {
    if (thrown < 0 && Math.hypot(top.vx, top.vy) > 200) this.learnt.add('move');
    for (const { type, size, n } of events) {
      if (type === 'hum-falls') this.hasFallen = true;
      else if (type === 'hum-turns' && (n ?? 0) >= 3) this.learnt.add('respin');
      if (type === 'duel-hit' && ++this.flung > 4) this.learnt.add('duel');
      if (type === 'boss-hit' && boss.open > 0 && ++this.strikes > 7) this.learnt.add('strike');
      const taught = TAUGHT[type];
      if (taught) this.learnt.add(taught);
      if (type === 'land' && size === 1) this.learnt.add('dive');
      if (type === 'slingshot' && size === 1 && top.ram > 0) this.learnt.add('ram');
      if (type === 'hurt' && n === 0) this.since.delete('fetch');
    }
  }

  /** What would help at this moment and is still to be learnt, most pressing first. */
  private *useful(world: World): Generator<Lesson> {
    const { top, boss, foes, shots, loose, clearedAt, time, gifts } = world;
    const near = (it: { x: number; y: number }): number => Math.hypot(it.x - top.x, it.y - top.y);
    const wants = (lesson: Lesson): boolean => !this.learnt.has(lesson);
    if (this.hasFallen) return wants('respin') ? yield 'respin' : undefined;
    if (wants('move')) return yield 'move';
    // In the dish nothing else counts.
    const duel = duelOf(world);
    if (duel?.mood === 'fights' && !duel.second) return wants('duel') ? yield 'duel' : undefined;
    if (HERE.hint?.(world)) return yield 'own';
    if (wants('dive') && top.lift > 60 && foes.some((foe) => near(foe) < 480)) return yield 'dive';
    if (wants('ram') && top.charge > 1) return yield 'ram';
    if (wants('throw') && top.held > 0) return yield 'throw';
    if (wants('strike') && boss.open > 0 && !HERE.hint) return yield 'strike';
    // A hollow is won and it is quiet: first the choice, then the spring, and nothing else.
    const isOffered = gifts.some(({ taken, sunk, age, x, y }) => {
      return taken < 0 && sunk < 0 && age > 0.6 && near({ x, y }) < 700;
    });
    if (isOffered && wants('charm')) return yield 'charm';
    if (
      wants('spring') &&
      !isOffered &&
      HOLLOWS.some((hollow, i) => clearedAt[i]! >= 0 && time - clearedAt[i]! > 2 && near(hollow) < 700)
    )
      yield 'spring';
    const isTheirs = ({ kind }: World['shots'][number]): boolean =>
      kind === 'pellet' || kind === 'mote' || kind === 'comet';
    const isShotAt = wants('catch') && shots.some((shot) => isTheirs(shot) && near(shot) < 420);
    if (isShotAt && !this.since.has('catch')) yield 'catch';
    if (
      wants('dash') &&
      foes.some(({ kind, mood, x, y }) => kind === 'rival' && mood === 'warning' && near({ x, y }) < 420)
    )
      yield 'dash';
    // Later lands have something else to say in their first minutes: there it only speaks up when you are half way.
    const isFirst = PLACE.id === 'white';
    // Once you are on your way round, nothing else distracts you until you glow.
    if (wants('ram') && top.groove >= 0 && top.charge > (isFirst ? 0.12 : 0.5)) return yield 'whirl';
    // The ram matters most of all with the Still ahead, so every groove you come by offers it.
    const isTime = isFirst || boss.mood !== 'asleep';
    if (
      isTime &&
      !HERE.hint &&
      wants('ram') &&
      !wants('shoot') &&
      GROOVES.some((groove) => near(groove) < groove.r + 300)
    )
      yield 'whirl';
    if (isShotAt) yield 'catch';
    if (wants('fetch') && loose.some((blade) => near(blade) < 450)) yield 'fetch';
    const isAwake = boss.mood !== 'asleep' && boss.mood !== 'drinking';
    if (wants('shoot') && ((isAwake && near(boss) < 760) || foes.some((foe) => near(foe) < 560)))
      yield 'shoot';
    if (wants('dash') && time > 20) yield 'dash';
  }

  private mayShow(lesson: Lesson, { phaseTime: now, top, boss }: World): boolean {
    if (lesson === 'whirl' && top.charge > 0.12) return true;
    const [shows, pause] = SHOWS[lesson];
    const isBusy = boss.mood !== 'asleep' && !HELPS_IN_FIGHT.has(lesson);
    const rests = pause + (isBusy ? CALM : 0);
    const since = this.since.get(lesson);
    if (since === undefined || now < since || now - since >= shows + rests) {
      this.since.set(lesson, now);
      return true;
    }
    return now - since < shows;
  }
}
