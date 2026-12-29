// The points, in the game's own porcelain: a badge that follows you while a combo runs, the odd word where it happened,
// and a payout that counts up. When nothing happens, nothing shows.
import type { Camera } from 'three';
import type { GameEvent, World } from '../model/index.ts';
import { FIGHT, worth } from '../sim/index.ts';
import { SCREEN, sharp } from './screen.ts';

/** Where a place on the land is on the screen, in pixels. */
export type Place = (x: number, y: number) => { x: number; y: number };

export const placeFor =
  (lens: Camera): Place =>
  (x, y) => {
    const at = lens.position.clone().set(x, 0, y).project(lens);
    return { x: ((at.x + 1) / 2) * SCREEN.width, y: ((1 - at.y) / 2) * SCREEN.height };
  };

const COLOURS = ['#ed3045', '#ed3045', '#f07a12', '#e09a00', '#0ca868', '#0a8f9c', '#1478e0', '#8f4bf0'];
const CHEERS: Partial<Record<GameEvent['type'], string>> = {
  near: 'Close!',
  ram: 'Ram!',
  'boss-counter': 'Stopped!',
  'drops-all': 'Trail!',
  'comet-burst': '',
  'foe-burst': '',
  'ring-gone': 'Ring!',
  'ring-out': 'Ring out!',
  'duel-out': 'Ring out!',
  'duel-lost': 'Out you go!',
  clean: 'Not a scratch!',
  spared: 'One more fall!',
};
/** No pop is wider than twice this. */
const POP_HALF = 160;
const POP_LASTS = 0.9;
const BANNER_LASTS = 2.6;

export const amount = (points: number): string => Math.round(points).toLocaleString('en-US');

interface Pop {
  box: HTMLElement;
  x: number;
  y: number;
  age: number;
  /** Payouts fly to the points; a spilled pot drops. */
  way: 'up' | 'home' | 'down';
}

export class Purse {
  private readonly total: HTMLElement;
  private readonly pot: HTMLElement;
  private readonly badge: HTMLElement;
  private readonly times: HTMLElement;
  private readonly sum: HTMLElement;
  private readonly banner: HTMLElement;
  private readonly name: HTMLElement;
  private readonly prize: HTMLElement;
  private readonly pops: HTMLElement;
  private readonly live: Pop[] = [];
  private at = { x: 0, y: 0 };
  private isPlaced = false;
  private shown = 0;
  private shownPot = 0;
  private quiet = 99;
  private lastTime = 0;
  private won = 0;
  private bannerAge = 99;
  private wasTimes = 1;
  private bump = 0;

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `<div class="points" aria-label="Points"></div>
      <div class="pot" aria-hidden="true"><div><b></b><i></i></div></div>
      <div class="banner" role="status"><span></span><b></b></div>
      <div class="pops on" aria-hidden="true"></div>`,
    );
    const find = (what: string): HTMLElement => root.querySelector<HTMLElement>(what)!;
    this.total = find('.points');
    [this.pot, this.badge] = [find('.pot'), find('.pot div')];
    [this.times, this.sum] = [find('.pot b'), find('.pot i')];
    this.banner = find('.banner');
    [this.name, this.prize] = [find('.banner span'), find('.banner b')];
    this.pops = find('.pops');
  }

  update(world: World, events: readonly GameEvent[], place: Place): void {
    const { score, top, time } = world;
    const dt = Math.min(0.1, Math.max(0, time - this.lastTime));
    this.lastTime = time;
    const isPlaying = world.phase === 'play';

    // Beside you, on whichever side has room.
    const you = place(top.x, top.y);
    const side = you.x > SCREEN.width - 190 ? -1 : 1;
    const goal = {
      x: Math.min(SCREEN.width - 130, Math.max(8, you.x + (side > 0 ? 46 : -160))),
      y: Math.min(SCREEN.height - 150, Math.max(76, you.y - 84)),
    };
    const share = this.isPlaced ? 1 - Math.exp(-14 * dt) : 1;
    this.at.x += (goal.x - this.at.x) * share;
    this.at.y += (goal.y - this.at.y) * share;

    for (const event of events) this.hear(event, place);

    const isRunning = isPlaying && score.pot > 0 && (score.times > 1 || score.pot >= 60) && top.down < 0;
    // While a prize is on show the badge steps aside.
    this.pot.classList.toggle('on', isRunning && this.bannerAge > 1.3);
    this.isPlaced = isRunning;
    if (isRunning) {
      if (score.times > this.wasTimes) this.bump = 1;
      this.bump = Math.max(0, this.bump - dt * 4);
      this.shownPot += (score.pot - this.shownPot) * (1 - Math.exp(-18 * dt));
      if (score.pot < this.shownPot || score.pot - this.shownPot < 1) this.shownPot = score.pot;
      write(this.times, '×' + score.times);
      write(this.sum, amount(this.shownPot));
      this.pot.style.setProperty('--fill', COLOURS[score.times - 1]!);
      this.pot.style.setProperty('--left', (world.chainLeft / FIGHT.chainLasts).toFixed(2));
      const size = 1 + 0.06 * (score.times - 1) + 0.4 * this.bump;
      // Moving it is free. Only its size, which seldom changes, has it painted again.
      this.pot.style.transform = `translate(${sharp(this.at.x)}, ${sharp(this.at.y)})`;
      this.badge.style.transform = `scale(${size.toFixed(3)})`;
    }
    this.wasTimes = score.times;

    if (Math.abs(score.points - this.shown) > 0.5 || score.owed > 0) this.quiet = 0;
    else this.quiet += dt;
    this.shown += (score.points - this.shown) * (1 - Math.exp(-22 * dt));
    if (Math.abs(score.points - this.shown) < 5) this.shown = score.points;
    write(this.total, amount(this.shown));
    this.total.classList.toggle('on', isPlaying && this.shown > 0 && (this.quiet < 3 || isRunning));
    this.total.classList.toggle('counting', score.owed > 0);

    this.bannerAge += dt;
    // It makes way for the charms as they rise.
    const isInTheWay = world.gifts.some(({ age, taken }) => age > 0.15 && age < 3 && taken < 0);
    this.banner.classList.toggle('on', isPlaying && !isInTheWay && this.bannerAge < BANNER_LASTS);
    if (this.won && this.bannerAge < BANNER_LASTS) {
      const counted = Math.min(1, this.bannerAge / 1.1);
      write(this.prize, '+' + amount(Math.ceil((this.won * counted) / 10) * 10));
      this.prize.style.transform = `scale(${(1 + 0.25 * Math.max(0, 1 - Math.abs(counted - 0.95) * 9)).toFixed(3)})`;
    }
    this.movePops(dt);
  }

  /** A new run starts from nothing. */
  again(): void {
    this.shown = this.shownPot = this.lastTime = 0;
    this.quiet = this.bannerAge = 99;
    this.clear();
  }

  /** The small change would only sit on top of a banner. */
  private clear(): void {
    for (const { box } of this.live.splice(0)) box.remove();
  }

  /** The next jackpot is for this. */
  title(name: string, colour: string): void {
    this.name.textContent = name;
    this.banner.style.setProperty('--fill', colour);
  }

  private hear(event: GameEvent, place: Place): void {
    const { type, x, y, n = 0 } = event;
    if (type === 'jackpot') {
      this.banner.classList.remove('fall');
      this.won = n;
      this.bannerAge = 0;
      this.clear();
    } else if (type === 'topple') {
      this.title('No blades left!', '#7c6a90');
      this.banner.classList.add('fall');
      this.won = this.bannerAge = 0;
      this.prize.textContent = '';
      this.clear();
    } else if (type === 'payout') {
      if (n >= 100) this.pop('+' + amount(n), 'paid', this.at.x, this.at.y, 'home');
    } else if (type === 'spill') {
      if (this.bannerAge === 0) this.prize.textContent = '−' + amount(n);
      else this.pop('−' + amount(n), 'lost', this.at.x, this.at.y, 'down');
    } else {
      const isBrave = type === 'catch' && event.size === 1;
      const cheer = isBrave ? 'Brave!' : type === 'land' && n ? 'Splash!' : CHEERS[type];
      if (cheer === undefined) return;
      const at = place(x, y);
      const [points] = worth(event);
      this.pop(`${cheer} ${points ? '+' + points : ''}`.trim(), cheer ? 'cheer' : '', at.x, at.y - 30, 'up');
    }
  }

  private pop(text: string, look: string, x: number, y: number, way: Pop['way']): void {
    // Never a heap of them: the oldest makes room.
    if (this.live.length > 4) this.live.shift()!.box.remove();
    const box = document.createElement('span');
    box.className = look;
    box.textContent = text;
    this.pops.append(box);
    // Measuring it lays out the whole page, so only near an edge.
    const isNearEdge = Math.min(x, SCREEN.width - x) < POP_HALF;
    const half = isNearEdge ? box.offsetWidth / 2 + 8 : 0;
    this.live.push({
      box,
      x: Math.min(SCREEN.width - half, Math.max(half, x)),
      y: Math.max(90, y),
      age: 0,
      way,
    });
  }

  private movePops(dt: number): void {
    for (const pop of [...this.live]) {
      pop.age += dt / POP_LASTS;
      if (pop.age >= 1) {
        pop.box.remove();
        this.live.splice(this.live.indexOf(pop), 1);
        continue;
      }
      const { age, way } = pop;
      const go = way === 'home' ? age * age * age : 0;
      const x = pop.x + (SCREEN.width / 2 - pop.x) * go;
      const lift = way === 'down' ? -30 * age + 190 * age * age : -46 * (1 - (1 - age) ** 3);
      const y = way === 'home' ? pop.y + (36 - pop.y) * go : pop.y + lift;
      const grow = Math.min(1, age * 9) * (1 + 0.35 * Math.max(0, 1 - Math.abs(age - 0.12) * 12));
      pop.box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${(grow * (1 - go * 0.4)).toFixed(3)}) rotate(${way === 'down' ? (age * 14).toFixed(1) : 0}deg)`;
      pop.box.style.opacity = String(Math.min(1, (1 - age) * 4));
    }
  }
}

export function write(box: HTMLElement, text: string): void {
  if (box.textContent !== text) box.textContent = text;
}
