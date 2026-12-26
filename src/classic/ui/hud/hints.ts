import './hints.css';
import type { GameEvent, Hold, World } from '../../model/index.ts';
import { flipperInReach } from '../../sim/table/index.ts';
import type { Device } from '../basics/index.ts';
import { HINTS, KEY_CAPS, makeLive } from '../basics/index.ts';
import type { Lesson } from './lessons.ts';
import { Lessons } from './lessons.ts';

type HintId = keyof typeof HINTS;

/** What decides whether a hint would help now. */
interface Situation {
  world: World;
  lessons: Lessons;
  awake: Hold | undefined;
  /** Seconds since any Hold was awake. */
  calmFor: number;
}

/** When each hint helps, the most urgent first. */
const WHEN: readonly (readonly [HintId, (situation: Situation) => boolean])[] = [
  ['move', ({ world }) => world.top.mode === 'rail'],
  [
    'throw',
    ({ world, lessons }) =>
      world.top.held.length > 0 && lessons.knows('catch') && lessons.secondsSince('catch') > 0.25,
  ],
  ['catch', ({ world }) => world.top.held.length === 0 && isCrystalNear(world)],
  [
    'flip',
    ({ world, lessons }) =>
      lessons.knows('let-go') && world.top.mode === 'free' && flipperInReach(world) !== undefined,
  ],
  ['open', ({ lessons, awake }) => lessons.knows('shut') && awake !== undefined],
  [
    'wear',
    ({ world, lessons }) => lessons.timesDone('throw') >= 3 && world.top.held.length > 0 && !world.top.worn,
  ],
  [
    'lane-change',
    ({ world, lessons, awake }) =>
      lessons.timesDone('throw') >= 4 && awake !== undefined && world.top.mode === 'rail',
  ],
  [
    'let-go',
    ({ world, awake, calmFor }) => world.lands[0]!.done && world.top.mode === 'rail' && !awake && calmFor > 1,
  ],
  [
    'surge',
    ({ world, lessons, awake }) =>
      world.top.mode === 'free' && !awake && lessons.knows('let-go') && lessons.secondsSince('let-go') > 0.4,
  ],
];

/** Events that show the player has got it. */
const LEARNED_BY: Partial<Record<GameEvent['type'], Lesson>> = {
  catch: 'catch',
  throw: 'throw',
  wear: 'wear',
  'lane-change': 'lane-change',
  'let-go': 'let-go',
  surge: 'surge',
  'organ-shut': 'shut',
  'organ-hit': 'open',
};
/** Known already to anyone who has freed a Hold before. */
const KNOWN_TO_THE_EXPERIENCED: readonly Lesson[] = [
  'move',
  'catch',
  'throw',
  'lane-change',
  'wear',
  'open',
  'let-go',
];

/** Seconds a hint is shown at most, and at least unless it is learned sooner. */
const LONGEST = 8;
const SHORTEST = 1.5;
/** A hint that ran its full time this often without being learned is given up on. */
const MOST_SHOWINGS = 3;
/** Seconds of quiet: at the start, after a hint that did its work, and after one that did not. */
const PAUSE_AT_START = 0.8;
const PAUSE_AFTER = 0.4;
const PAUSE_AFTER_IGNORED = 6;
/** Riding faster than this for this many seconds counts as knowing how to move. */
const RIDING_SPEED = 120;
const RIDING_TIME = 0.9;
/** A flipper that hits at least this hard was flipped by the player. */
const FLIP_SPEED = 200;

/** Teaching: one line at a time, only while it is useful, gone for good once the hands have done it. */
export class Hints {
  private readonly line = makeLive('hint moulded');
  readonly node = this.line.node;
  private readonly lessons = new Lessons();
  private readonly showings = new Map<HintId, number>();
  private current: HintId | undefined;
  private shownFor = 0;
  private pauseLeft = 1;
  private riddenFor = 0;
  private calmFor = 0;

  constructor() {
    this.line.setAttribute('role', 'status');
    this.line.show(false);
  }

  reset(world: World): void {
    this.lessons.reset();
    this.showings.clear();
    this.current = undefined;
    this.pauseLeft = PAUSE_AT_START;
    this.riddenFor = 0;
    this.calmFor = 0;
    this.line.show(false);
    if (world.holds.some((hold) => hold.freedAt !== undefined))
      for (const lesson of KNOWN_TO_THE_EXPERIENCED) this.lessons.learn(lesson);
  }

  /** Called before anything is noticed, so that it is remembered as happening now. */
  passTime(dt: number): void {
    this.lessons.passTime(dt);
  }

  /** Learns from what the player did. */
  notice(event: GameEvent): void {
    const lesson = LEARNED_BY[event.type];
    if (lesson) this.lessons.learn(lesson);
    else if (event.type === 'part' && event.kind === 'flipper' && event.speed > FLIP_SPEED)
      this.lessons.learn('flip');
  }

  update(world: World, awake: Hold | undefined, device: Device, dt: number): void {
    this.calmFor = awake ? 0 : this.calmFor + dt;
    this.noticeRiding(world, dt);
    const useful = this.pickUseful(world, awake);
    if (this.current) this.keepOrDrop(this.current, useful, world, dt);
    else this.showWhenQuiet(useful, device, dt);
  }

  private noticeRiding({ phase, top }: World, dt: number): void {
    if (phase !== 'play' || top.mode !== 'rail' || Math.hypot(top.vx, top.vy) <= RIDING_SPEED) return;
    this.riddenFor += dt;
    if (this.riddenFor > RIDING_TIME && !this.lessons.knows('move')) this.lessons.learn('move');
  }

  private pickUseful(world: World, awake: Hold | undefined): HintId | undefined {
    if (world.phase !== 'play') return undefined;
    const situation: Situation = { world, lessons: this.lessons, awake, calmFor: this.calmFor };
    for (const [hint, helps] of WHEN)
      if (!this.lessons.knows(hint) && this.timesShown(hint) < MOST_SHOWINGS && helps(situation)) return hint;
    return undefined;
  }

  private keepOrDrop(current: HintId, useful: HintId | undefined, world: World, dt: number): void {
    this.shownFor += dt;
    const isIgnored = this.shownFor > LONGEST;
    if (!isIgnored) {
      if (useful === current) return;
      const isTooSoon = this.shownFor < SHORTEST && !this.lessons.knows(current);
      if (isTooSoon && !useful && world.phase === 'play') return;
    }
    if (isIgnored) this.showings.set(current, this.timesShown(current) + 1);
    this.current = undefined;
    this.pauseLeft = isIgnored ? PAUSE_AFTER_IGNORED : PAUSE_AFTER;
    this.line.show(false);
  }

  private showWhenQuiet(useful: HintId | undefined, device: Device, dt: number): void {
    this.pauseLeft -= dt;
    if (this.pauseLeft > 0 || !useful) return;
    this.current = useful;
    this.shownFor = 0;
    this.line.setHtml(HINTS[useful](KEY_CAPS[device]));
    this.line.show(true);
  }

  private timesShown(hint: HintId): number {
    return this.showings.get(hint) ?? 0;
  }
}

/** A crystal you could catch: in flight, or about to be thrown. */
function isCrystalNear(world: World): boolean {
  return (
    world.shots.some((shot) => !shot.fromPlayer && shot.power) ||
    world.holds.some((hold) => hold.awake && hold.cells.some((cell) => cell.charge > 0 && cell.power))
  );
}
