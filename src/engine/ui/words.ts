// Everything on the screen that is not the land: it hears what happens and passes it on to those who show it.
import type { GameEvent, World } from '../model/index.ts';
import { HOLLOWS, PLACE } from '../model/index.ts';
import { DUEL, HERE, duelOf } from '../sim/index.ts';
import { DangerRim } from './danger.ts';
import { Ending } from './ending.ts';
import { lineFor } from './lines.ts';
import type { Place } from './purse.ts';
import { Purse } from './purse.ts';
import { Tags } from './tags.ts';
import { Teacher } from './teach.ts';
import { Where } from './where.ts';

const WOUNDS = ['It cracked!', 'It cracked again!'];
const [VIOLET, ORANGE] = ['#8f4bf0', '#ff8a1f'];

export class Words {
  private readonly title: HTMLElement;
  private readonly hints: HTMLElement;
  private readonly danger: DangerRim;
  private readonly where: Where;
  private readonly tags: Tags;
  private readonly purse: Purse;
  private readonly ending: Ending;
  private readonly teacher = new Teacher();
  private phase = '';

  constructor(root: HTMLElement) {
    this.title = root.querySelector<HTMLElement>('.title')!;
    this.danger = new DangerRim(root);
    root.insertAdjacentHTML('beforeend', '<div class="hints" aria-hidden="true"></div>');
    this.hints = root.querySelector<HTMLElement>('.hints')!;
    this.where = new Where(root);
    this.tags = new Tags(root);
    this.purse = new Purse(root);
    this.ending = new Ending(root);
  }

  /** Asked at the ending: your best here until now. */
  set judge(judge: Ending['judge']) {
    this.ending.judge = judge;
  }

  /** A new run: the names of the places come again, but what you have learnt you keep. */
  again(): void {
    this.purse.again();
    this.where.again();
  }

  update(world: World, events: readonly GameEvent[], place: Place): void {
    for (const event of events) this.hear(world, event);
    this.purse.update(world, events, place);
    this.tags.update(world, place);
    this.ending.update(world);
    this.where.update(world, events);
    this.danger.update(world);
    const lesson = this.teacher.update(world, events);
    this.hints.classList.toggle('on', lesson !== null);
    if (lesson) {
      const text = lineFor(lesson, world);
      if (this.hints.textContent !== text) this.hints.textContent = text;
    }
    if (world.phase === this.phase) return;
    this.phase = world.phase;
    this.title.classList.toggle('on', this.phase === 'title');
    document.body.classList.toggle('playing', this.phase === 'play');
  }

  /** What is worth a word in big letters, or on the sign. */
  private hear(world: World, event: GameEvent): void {
    const { purse, where } = this;
    const { type, n = 0 } = event;
    if (HERE.calls) {
      const { big, sign, colour = VIOLET } = HERE.calls(world, event) ?? {};
      if (big) purse.title(big, colour);
      if (sign) where.say(sign, world, 2.6, colour);
      return;
    }
    if (type === 'hollow') {
      const { name, colour } = HOLLOWS[n]!;
      purse.title(HERE.sign?.(world)?.won ?? `${name} is yours!`, colour);
      where.hush();
    } else if (type === 'boss-wound') purse.title((HERE.wounded ?? WOUNDS)[n - 1]!, VIOLET);
    else if (type === 'boss-freed') purse.title(`${PLACE.creature} is free!`, VIOLET);
    else if (type === 'duel-ready' || type === 'duel-won') {
      const rival = duelOf(world)?.rival.name;
      if (type === 'duel-won') purse.title(`${rival} is beaten!`, ORANGE);
      else where.say(n === DUEL.lives ? `${rival} wants a duel` : `${rival} · ${n} to go`, world, 2, ORANGE);
    }
  }
}
