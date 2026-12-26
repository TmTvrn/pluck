// The end of a run: each result drops in and adds its points, then the medal, and what the next one asks for.
import type { World } from '../model/index.ts';
import { HOLLOWS, PLACE } from '../model/index.ts';
import { SCORE, allTrails, rankFor, tally } from '../sim/index.ts';
import type { Tally } from '../sim/index.ts';
import { save, saved } from './options.ts';
import { amount } from './purse.ts';

/** Seconds before the first result, between two, and how long the points take to count. */
const FIRST = 0.35;
const APART = 0.34;
/** From here on one press starts again. */
export const COUNTED = FIRST + APART * 6;

const clock = (seconds: number): string =>
  Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');

/** What to try for next, in one line. */
export function nextGoal({ total, hollows, trails, blades }: Tally): string {
  const next = SCORE.ranks[rankFor(total) + 1];
  const tip =
    hollows < HOLLOWS.length
      ? `Wake all ${HOLLOWS.length} hollows`
      : blades < 6
        ? 'Keep all 6 blades'
        : trails < allTrails()
          ? 'Follow more trails'
          : 'Never drop your combo';
  return next ? `Next: ${next[0]} at ${amount(next[1])} · ${tip}` : `Top medal! · ${tip}`;
}

export class Ending {
  private readonly box: HTMLElement;
  private readonly total: HTMLElement;
  private chips: HTMLElement[] = [];
  private result?: Tally;
  private start = 0;
  private shown = 0;
  /** The land you go to from here. */
  next?: string;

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
    // The first land's records keep the names they always had.
    const own = PLACE.id === 'white' ? '' : '.' + PLACE.id;
    const { time, blades, trails, hollows, best, bonus, total } = result;
    const { points, owed } = world.score;
    this.start = this.shown = points + owed;
    const fastest = Number(saved('fastest' + own));
    const highest = Number(saved('score' + own));
    const isFastest = time > 0 && (!fastest || time < fastest);
    const isHighest = total > highest;
    if (isFastest) save('fastest' + own, String(time));
    if (isHighest) save('score' + own, String(total));
    const plus = (points: number): string => (points ? '+' + amount(points) : '–');
    const rows = [
      [clock(time), isFastest && fastest ? 'Fastest!' : 'Time', plus(bonus[0])],
      [`${blades}/6`, 'Blades', plus(bonus[1])],
      // A land without trails has no hollows either.
      ...(world.drops.length
        ? [
            [`${trails}/${allTrails()}`, 'Trails', plus(bonus[2])],
            [`${hollows}/${HOLLOWS.length}`, 'Hollows', plus(bonus[3])],
          ]
        : []),
      ['×' + best, 'Best', 'combo'],
    ];
    this.box.querySelector('.tally')!.innerHTML = rows
      .map(([value, name, points]) => `<div><b>${value}</b><i>${name}</i><u>${points}</u></div>`)
      .join('');
    this.chips = [...this.box.querySelectorAll<HTMLElement>('.tally div')];
    const rank = rankFor(total);
    this.box.querySelector<HTMLElement>('.medal')!.dataset.rank = String(rank);
    this.box.querySelector('.sum span')!.textContent = SCORE.ranks[rank]![0];
    this.box.querySelector('.goal')!.textContent = nextGoal(result);
    this.box.querySelector('.again')!.textContent =
      (isHighest ? (highest ? 'New best! ' : '') : `Best ${amount(highest)} · `) + onText(this.next);
    return result;
  }
}

function onText(next?: string): string {
  const { classList } = document.body;
  const what = next ? 'to go on to ' + next : 'to go again';
  return classList.contains('touch')
    ? 'Tap ' + what
    : (classList.contains('pad') ? 'A' : 'Enter') + ' ' + what;
}
