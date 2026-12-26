// The rules of the journey: which land comes next, what you bring along, what is kept, and what counts as a best.
// No page and no picture in here, so that all of it can be tested.
import type { Memento, Setup } from '../engine/sim/index.ts';
import type { Guests } from './home/index.ts';
import type { Best, Book, Kind, Stage, Trip } from './save.ts';

/** journey: land after land. visit: one land for its own sake. creatures: one freed creature after another. rink: the Carousel. cup: the
 * Cup. two: against whoever sits beside you. */
export type What = 'journey' | 'visit' | 'creatures' | 'rink' | 'cup' | 'two';
/** What has no end but your falls. */
export const isEndless = (what: What): what is 'rink' | 'cup' => what === 'rink' || what === 'cup';

export interface Run {
  what: What;
  kind: Kind;
  /** The lands to go through, and which of them you are in. */
  order: readonly string[];
  at: number;
  luck: number;
  /** The charms you came into this land with. */
  brought: readonly string[];
  charms: readonly string[];
  from?: Memento;
  done: Stage[];
}

/** What a land won means. */
export interface Verdict {
  /** Your best here until now. */
  before?: Best;
  /** The land you go on to, if any. */
  next?: string;
  /** All of it together, at the very end of a run of several lands, and your best of that until now. */
  whole?: Best & { before?: Best };
}

export class Journey {
  readonly book: Book;
  readonly lands: readonly string[];
  run: Run;

  constructor(book: Book, lands: readonly string[]) {
    this.book = book;
    this.lands = lands;
    this.run = this.fresh('visit', 'plain', [this.home]);
  }

  /** The land the title shows: where you left off, or the first. */
  get home(): string {
    const { trip, reached } = this.book.saved;
    return trip?.land ?? reached.at(-1) ?? this.lands[0]!;
  }

  get land(): string {
    return this.run.order[this.run.at]!;
  }

  /** What the land you are in grows from. */
  get seed(): number {
    return 7 + (((this.run.luck - 1) * 13 + this.run.at * 5) % 9973);
  }

  get canContinue(): boolean {
    return !!this.book.saved.trip;
  }

  /** From the first land, with nothing. */
  begin(luck: number): void {
    this.offer(luck);
    this.arrive();
  }

  /** A journey you have not begun: nothing is written down yet. */
  offer(luck: number): void {
    this.run = this.fresh('journey', 'plain', this.lands, [], luck);
  }

  /** Where you left off. */
  resume(): void {
    const { trip } = this.book.saved;
    if (!trip) return;
    const { luck, land, charms, brought, from, done } = trip;
    this.run = {
      ...this.fresh('journey', 'plain', this.lands, brought, luck),
      at: this.lands.indexOf(land),
      charms,
      done: [...done],
      ...(from && { from }),
    };
  }

  visit(land: string, kind: Kind = 'plain', charms: readonly string[] = [], luck = 1): void {
    this.run = this.fresh('visit', kind, [land], charms, luck);
    this.arrive();
  }

  /** Every creature you have freed, in the order of the lands. */
  meetCreatures(charms: readonly string[], luck = 1): void {
    const { freed } = this.book.saved;
    this.run = this.fresh(
      'creatures',
      'plain',
      this.lands.filter((land) => freed.includes(land)),
      charms,
      luck,
    );
  }

  /** Round and round, with nothing but your luck. */
  ride(land: string, luck: number, what: 'rink' | 'cup' | 'two' = 'rink'): void {
    this.run = this.fresh(what, 'plain', [land], [], luck);
  }

  /** What the land is made with. */
  setup(): Setup {
    const { what, kind, charms, luck, from } = this.run;
    const way = what === 'creatures' ? 'creature' : kind;
    return { charms, luck: luck + this.lands.indexOf(this.land), way, ...(from && { from }) };
  }

  /** Who is at home by now, which gates are open, and which one your journey goes on through. */
  guests(): Guests {
    const { freed, reached, trip } = this.book.saved;
    const open = this.lands.filter((land, i) => !i || freed.includes(land) || reached.includes(land));
    const next = trip?.land ?? open.find((land) => !freed.includes(land));
    return { freed: [...freed], open, ...(next && { next }) };
  }

  /** Through a gate at home: on with your journey if it is there, or that land by itself. */
  through(land: string, luck: number): void {
    const { trip, freed, reached } = this.book.saved;
    if (trip?.land === land) return this.resume();
    // Who has not been anywhere yet sets out.
    if (!trip && !freed.length && reached.length < 2 && land === this.lands[0]) return this.begin(luck);
    this.visit(land, 'plain', [], luck);
  }

  /** The creatures that have become free since you were last at home. Asked again, there are none. */
  newcomers(): string[] {
    const { book, lands } = this;
    const { freed, housed } = book.saved;
    const fresh = lands.filter((land) => freed.includes(land) && !housed.includes(land));
    if (!fresh.length) return [];
    housed.push(...fresh);
    book.write();
    return fresh;
  }

  /** Done for the first time: it is yours. */
  award(deeds: readonly string[]): void {
    const { saved } = this.book;
    const fresh = deeds.filter((id) => !saved.deeds.includes(id));
    if (!fresh.length) return;
    saved.deeds.push(...fresh);
    this.book.write();
  }

  /** You have seen how it began. */
  opened(): void {
    if (this.book.saved.opened) return;
    this.book.saved.opened = true;
    this.book.write();
  }

  /** Whether this is the first time you stand before the creature of this land. Asked again, it no longer is. */
  meets(): boolean {
    const { book, land } = this;
    if (book.saved.met.includes(land)) return false;
    book.saved.met.push(land);
    book.write();
    return true;
  }

  /** Keeps how far you are, so that you can stop at any moment. */
  keep(charms: readonly string[], from: Memento): void {
    this.book.find(charms);
    const { outdone } = this.book.saved;
    if (from.duel && this.lands.includes(this.land) && !outdone.includes(this.land)) outdone.push(this.land);
    if (this.run.what !== 'journey') return this.book.write();
    // Between two lands the next one has been written down already.
    if (this.run.done.some(({ land }) => land === this.land)) return;
    Object.assign(this.run, { charms: [...charms], from });
    this.note();
  }

  /** The creature is free. */
  won(result: Best, charms: readonly string[], round = 0): Verdict {
    const { run, book } = this;
    if (isEndless(run.what)) {
      const before = book.ride(result, round, run.what);
      book.find(charms);
      book.write();
      return before ? { before } : {};
    }
    const stage = { land: this.land, points: result.points, time: result.time };
    run.done = [...run.done.filter(({ land }) => land !== this.land), stage];
    run.charms = [...charms];
    delete run.from;
    const next = run.order[run.at + 1];
    const verdict: Verdict = {};
    if (run.what !== 'creatures') {
      const before = book.free(this.land, run.kind, result);
      if (before) verdict.before = before;
    }
    if (next) verdict.next = next;
    else if (run.what === 'journey' || run.what === 'creatures') {
      const whole = sum(run.done);
      const before = book.finish(run.what, whole);
      verdict.whole = { ...whole, ...(before && { before }) };
    }
    if (run.what === 'journey') {
      if (next) {
        book.reach(next);
        book.saved.trip = {
          ...this.trip(),
          land: next,
          brought: [...charms],
        };
      } else delete book.saved.trip;
    }
    book.write();
    return verdict;
  }

  /** On to the next land with what you carry. */
  goOn(): boolean {
    const { run } = this;
    if (run.at + 1 >= run.order.length) return false;
    run.at++;
    run.brought = run.charms;
    delete run.from;
    this.arrive();
    return true;
  }

  /** The same land over again, just as you came into it. */
  again(): void {
    const { run } = this;
    run.charms = run.brought;
    run.done = run.done.filter(({ land }) => land !== this.land);
    delete run.from;
    if (run.what === 'journey') this.note();
  }

  private arrive(): void {
    this.book.reach(this.land);
    if (this.run.what === 'journey') this.note();
    else this.book.write();
  }

  private note(): void {
    this.book.saved.trip = this.trip();
    this.book.write();
  }

  private trip(): Trip {
    const { luck, charms, brought, done, from } = this.run;
    return {
      luck,
      land: this.land,
      charms: [...charms],
      brought: [...brought],
      done: [...done],
      ...(from && { from }),
    };
  }

  private fresh(
    what: What,
    kind: Kind,
    order: readonly string[],
    charms: readonly string[] = [],
    luck = 1,
  ): Run {
    return { what, kind, order, at: 0, luck, brought: charms, charms, done: [] };
  }
}

export const sum = (stages: readonly Best[]): Best => ({
  points: stages.reduce((all, { points }) => all + points, 0),
  time: stages.reduce((all, { time }) => all + time, 0),
});

/** Luck is the one thing that is new every time. */
export const newLuck = (): number => 1 + (Date.now() % 99991);
