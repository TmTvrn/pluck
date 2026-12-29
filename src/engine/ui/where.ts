// Where you are: the name of a place as you come into it, how many thieves it still has, and the porcelain drop that fills
// with the colour of the land.
import type { GameEvent, Hollow, World } from '../model/index.ts';
import { HOLLOWS, PLACE, tintAt } from '../model/index.ts';
import { HERE, chiefIn, thievesIn } from '../sim/index.ts';

/** The colours of the land, in the order of `tintAt`. */
const TINTS = ['#ff3b48', '#ffab0f', '#1fc75a', '#1496f5', '#8f4bf0'];

export class Where {
  private readonly sign: HTMLElement;
  private readonly drop: HTMLElement;
  private here?: Hollow | undefined;
  private readonly named = new Set<string>();
  private readonly tints = new Set<number>();
  private until = 0;
  private last = '';

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="place" role="status"></div><div class="drop" aria-label="Land colour"></div>`,
    );
    this.sign = root.querySelector<HTMLElement>('.place')!;
    this.drop = root.querySelector<HTMLElement>('.drop')!;
  }

  /** The names come again. */
  again(): void {
    this.named.clear();
    this.tints.clear();
    this.here = undefined;
    this.until = 0;
  }

  /** For so many seconds. Without a colour it keeps the last one. */
  say(text: string, { phaseTime }: World, lasts: number, colour?: string): void {
    this.sign.textContent = text;
    if (colour) this.sign.style.setProperty('--fill', colour);
    this.until = phaseTime + lasts;
  }

  hush(): void {
    this.until = 0;
  }

  update(world: World, events: readonly GameEvent[]): void {
    const { phase, thrown, boss, top, phaseTime, paint } = world;
    const isPlaying = phase === 'play';
    const isAbout = isPlaying && thrown < 0;
    const isFreed = boss.mood === 'freed';
    if (isAbout && !isFreed && top.down < 0) this.look(world);
    if (isAbout)
      for (const { type, x, y } of events) {
        if (type === 'foe-burst' || type === 'peak') this.count(world);
        if (type === 'bloom' && !isFreed) this.wake(Math.round(tintAt(x, y)));
      }
    this.sign.classList.toggle('on', isAbout && !isFreed && phaseTime < this.until);
    const now = `${isPlaying} ${Math.floor(paint.share * 100)}`;
    if (now === this.last) return;
    this.last = now;
    this.drop.classList.toggle('on', isPlaying);
    this.drop.style.setProperty('--share', String(Math.round(paint.share * 360)));
  }

  /** Whose place this is, and its name the first time. */
  private look(world: World): void {
    const { top } = world;
    const sign = HERE.sign?.(world);
    let here: Hollow | undefined;
    if (sign) here = { ...HOLLOWS[sign.which]!, name: sign.name };
    else if (top.y >= PLACE.wilds) here = HOLLOWS.filter(({ entrance }) => top.y <= entrance).at(-1);
    if (this.here?.name === here?.name) return;
    this.here = here;
    this.drop.style.setProperty('--fill', here?.colour ?? 'transparent');
    if (!here || this.named.has(here.name)) return;
    this.named.add(here.name);
    this.say(here.name, world, 2, here.colour);
  }

  private count(world: World): void {
    const { here } = this;
    if (!here) return;
    const which = HOLLOWS.findIndex(({ x, y }) => x === here.x && y === here.y);
    const left = thievesIn(world, which);
    if (left) this.say(`${chiefIn(world, which) ?? here.name} · ${left} to go`, world, 2.5);
  }

  /** The first of a colour makes the drop jump. */
  private wake(tint: number): void {
    if (this.tints.has(tint)) return;
    this.tints.add(tint);
    this.drop.style.setProperty('--country', TINTS[tint]!);
    this.drop.classList.remove('pulse');
    void this.drop.offsetWidth;
    this.drop.classList.add('pulse');
  }
}
