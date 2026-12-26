// The end of a run: each result drops in and adds its points, then the medal, and what the next one asks for.
import type { World } from '../model/index.ts';
import { HOLLOWS, PLACE } from '../model/index.ts';
import { HERE, SCORE, allTrails, medalShare, rankFor, rankForRound, tally } from '../sim/index.ts';
import type { Tally, Verdict } from '../sim/index.ts';
import { amount } from './purse.ts';

/** Seconds before the first result, between two, and how long the points take to count. */
const FIRST = 0.35;
const APART = 0.34;
/** From here on you can go on. */
export const COUNTED = FIRST + APART * 6;

export const clock = (seconds: number): string =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

/** What to try for next, in one line. */
export function nextGoal(
  { total, hollows, trails, blades, round }: Tally,
  way: World['way'] = 'plain',
  { per = 7, goal = (n: number): string => `in round ${n}` }: Partial<Verdict> = {},
): string {
  if (round !== undefined) {
    const rank = rankForRound(round, per) + 1;
    return SCORE.ranks[rank] ? `Next: ${SCORE.ranks[rank][0]} ${goal(rank * per)}` : 'Top medal!';
  }
  const share = medalShare(PLACE, way);
  const next = SCORE.ranks[rankFor(total, share) + 1];
  // With only the creature there, nothing else can be asked for.
  const isAlone = way === 'creature';
  const tip =
    !isAlone && hollows < HOLLOWS.length
      ? `Wake all ${HOLLOWS.length} hollows`
      : blades < 6
        ? 'Keep all 6 blades'
        : !isAlone && trails < allTrails()
          ? 'Follow more trails'
          : 'Never drop your combo';
  return next ? `Next: ${next[0]} at ${amount(next[1] * share)} · ${tip}` : `Top medal! · ${tip}`;
}

export class Ending {
  private readonly box: HTMLElement;
  private readonly total: HTMLElement;
  private chips: HTMLElement[] = [];
  private result?: Tally;
  private start = 0;
  private shown = 0;
  /** Asked once per ending: what was your best here until now? */
  judge: (result: Tally) => { points: number; time: number } | undefined = () => undefined;

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="ending"><h2>Awake!</h2><div class="tally"></div>
      <div class="sum"><i class="medal"></i><b></b><span></span></div>
      <small class="goal"></small><small class="again"></small></div>`,
    );
    this.box = root.querySelector<HTMLElement>('.ending')!;
    this.total = this.box.querySelector<HTMLElement>('.sum b')!;
  }

  update(world: World): void {
    const isWon = world.phase === 'won';
    this.box.classList.toggle('on', isWon);
    if (!isWon) {
      this.result = undefined;
      return;
    }
    this.result ??= this.fill(world);
    const { bonus, total } = this.result;
    const step = Math.floor((world.phaseTime - FIRST) / APART);
    this.chips.forEach((chip, i) => chip.classList.toggle('in', i <= step));
    const target =
      step > 4 ? total : bonus.slice(0, Math.max(0, step + 1)).reduce((a, b) => a + b, this.start);
    this.shown += (target - this.shown) * 0.22;
    if (target - this.shown < 5) this.shown = target;
    this.total.textContent = amount(this.shown);
    this.box.classList.toggle('counted', world.phaseTime > COUNTED);
  }

  private fill(world: World): Tally {
    const result = tally(world);
    const { time, blades, trails, hollows, best, bonus, total } = result;
    const { points, owed } = world.score;
    this.start = this.shown = points + owed;
    const before = this.judge(result);
    const isFastest = !!before?.time && time < before.time;
    const isHighest = !before || total > before.points;
    const plus = (points: number): string => (points ? '+' + amount(points) : '–');
    const verdict = HERE.verdict?.(world);
    const isEndless = result.round !== undefined;
    this.box.querySelector('h2')!.textContent = verdict?.title ?? 'Awake!';
    const rows = [
      [clock(time), isFastest ? 'Fastest!' : 'Time', isEndless ? '' : plus(bonus[0])],
      ...(isEndless
        ? world.charms.length
          ? [[String(world.charms.length), 'Charms', '']]
          : []
        : [[`${blades}/6`, 'Blades', plus(bonus[1])]]),
      // A land without trails has no hollows either.
      ...(world.drops.length && !isEndless
        ? [
            [`${trails}/${allTrails()}`, 'Trails', plus(bonus[2])],
            ...(HOLLOWS.length ? [[`${hollows}/${HOLLOWS.length}`, 'Hollows', plus(bonus[3])]] : []),
          ]
        : []),
      ['×' + best, 'Best', 'combo'],
    ];
    this.box.querySelector('.tally')!.innerHTML = rows
      .map(([value, name, points]) => `<div><b>${value}</b><i>${name}</i><u>${points}</u></div>`)
      .join('');
    this.chips = [...this.box.querySelectorAll<HTMLElement>('.tally div')];
    const rank = isEndless
      ? rankForRound(result.round!, verdict?.per)
      : rankFor(total, medalShare(PLACE, world.way));
    this.box.querySelector<HTMLElement>('.medal')!.dataset.rank = String(rank);
    this.box.querySelector('.sum span')!.textContent = SCORE.ranks[rank]![0];
    this.box.querySelector('.goal')!.textContent = nextGoal(result, world.way, verdict);
    this.box.dataset.way = world.way;
    this.box.querySelector('.again')!.textContent = !before
      ? {
          plain: isEndless ? '' : 'You may play it Restless now',
          restless: 'Your first restless medal!',
          creature: '',
        }[world.way]
      : isHighest
        ? 'New best!'
        : `Best ${amount(before.points)}`;
    return result;
  }
}
