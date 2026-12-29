// Looks on while you play and rolls a marble in when you have earned one. Several take turns, and none comes into a scene.
import type { GameEvent, World } from '../engine/model/index.ts';
import { medalShare, rankFor } from '../engine/sim/index.ts';
import type { Deed } from './deeds.ts';
import { Onlooker, keptDeeds } from './deeds.ts';
import { CHARMS } from './furnish.ts';
import type { Journey } from './journey.ts';
import { marbleOf } from './pages/marbles.ts';
import { landOf } from './places.ts';

/** What is written down when these happen may be worth a marble. */
const KEEPS: readonly GameEvent['type'][] = ['charm', 'duel-won', 'won', 'cup-won', 'round', 'over'];
/** Milliseconds one stays, and until the next one after it. */
const STAYS = 4200;
const APART = 500;

export class Marbles {
  /** For the sound of it. */
  onRoll = (): void => {};
  private readonly box: HTMLElement;
  private readonly journey: Journey;
  private readonly waiting: Deed[] = [];
  private readonly onlooker = new Onlooker();
  private until = 0;

  constructor(root: HTMLElement, journey: Journey) {
    this.journey = journey;
    this.box = document.createElement('div');
    this.box.className = 'marble';
    this.box.setAttribute('role', 'status');
    root.append(this.box);
    // What was done before there were marbles comes without a fuss.
    journey.award(this.kept().map(({ id }) => id));
  }

  /** What you do in a land may earn you some. */
  watch(world: World, events: readonly GameEvent[]): void {
    if (!events.length || world.phase === 'title' || this.journey.run.what === 'two') return;
    const fresh = this.onlooker.look(world, events, this.journey.book.saved.deeds);
    if (events.some(({ type }) => KEEPS.includes(type))) fresh.push(...this.kept());
    if (!fresh.length) return;
    this.journey.award(fresh.map(({ id }) => id));
    this.waiting.push(...fresh);
  }

  /** The next one, once the last is out of the way. */
  roll(isCalm: boolean): void {
    const now = performance.now();
    if (now < this.until) return;
    const { box } = this;
    box.classList.remove('on');
    if (now < this.until + APART) return;
    const next = this.waiting.shift();
    if (!next) return;
    box.classList.toggle('calm', isCalm);
    box.innerHTML = `${marbleOf(next)}<p><b>${next.name}</b><span>${next.line}</span></p>`;
    box.classList.add('on');
    this.until = now + STAYS;
    this.onRoll();
  }

  /** Those that can be read from the save. */
  private kept(): Deed[] {
    const { journey } = this;
    const { lands, book } = journey;
    return keptDeeds(book.saved, {
      lands: lands.length,
      charms: CHARMS.length,
      isGold: ({ bests }) =>
        lands.some((land) =>
          (['plain', 'restless'] as const).some((kind) => {
            const best = bests[land]?.[kind];
            return !!best && rankFor(best.points, medalShare(landOf(land), kind)) >= 3;
          }),
        ),
    });
  }
}
