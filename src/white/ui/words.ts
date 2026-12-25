// Words and minimal world-toned cues: title, one-at-a-time contextual hints, porcelain colour ring, ending, and edge rim.
import { keyName, save, saved } from './options.ts';
import { tintAt, type World, type GameEvent, type Intent } from '../model/index.ts';
import { DROP_TRAILS, thievesIn } from '../sim/index.ts';
import { computeDanger } from './danger.ts';

// The entrances span the main path and both side routes.
const HOLLOWS = [
  { name: 'Poppy Cup', entrance: 8205, colour: '#ed3045' },
  { name: 'Honeycomb', entrance: 6228, colour: '#f7a315' },
  { name: 'Fern Lake', entrance: 4364, colour: '#0cb576' },
] as const;

type HintKey = 'move' | 'shoot' | 'hold' | 'dash' | 'ram';

function hintText(hint: HintKey): string {
  if (document.body.classList.contains('touch'))
    return {
      move: 'Drag left side to move',
      hold: 'Hold Catch, release to throw',
      shoot: 'Tap Shoot',
      dash: 'Tap Dash',
      ram: 'Tap Dash to ram',
    }[hint];
  if (document.body.classList.contains('pad'))
    return {
      move: 'Left stick to move',
      hold: 'X  Catch · release to throw',
      shoot: 'B  Shoot',
      dash: 'A  Dash',
      ram: 'A  Ram',
    }[hint];
  return {
    move: ['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight'].map(keyName).join(' ') + '  Move',
    hold: keyName('KeyX') + '  Catch · release to throw',
    shoot: keyName('KeyC') + '  Shoot',
    dash: keyName('KeyZ') + '  Dash',
    ram: keyName('KeyZ') + '  Ram',
  }[hint];
}

function clock(seconds: number): string {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

export class Words {
  private readonly title: HTMLElement;
  private readonly hints: HTMLElement;
  private readonly drop: HTMLElement;
  private readonly ending: HTMLElement;
  private readonly danger: HTMLElement;
  private readonly used = new Set<HintKey>();
  private readonly hintedAt = new Map<HintKey, number>();
  private time = 0;
  private blades = 6;
  private last = '';
  private readonly place: HTMLElement;
  private readonly entered = new Set<string>();
  private placeUntil = 0;
  private hollow: (typeof HOLLOWS)[number] | undefined;
  private readonly countries = new Set<number>();
  private lastMove = 0;

  constructor(root: HTMLElement) {
    root.insertAdjacentHTML(
      'beforeend',
      `
      <div class="danger" aria-hidden="true"></div>
      <div class="hints" aria-hidden="true"></div>
      <div class="place" role="status"></div>
      <div class="drop" aria-label="Land colour"></div>
      <div class="ending"><h2>Awake!</h2><p></p><small></small></div>`,
    );
    this.danger = root.querySelector<HTMLElement>('.danger')!;
    this.title = root.querySelector<HTMLElement>('.title')!;
    this.title.querySelector('p')!.textContent = 'Tap or press Enter';
    this.hints = root.querySelector<HTMLElement>('.hints')!;
    this.place = root.querySelector<HTMLElement>('.place')!;
    this.drop = root.querySelector<HTMLElement>('.drop')!;
    this.ending = root.querySelector<HTMLElement>('.ending')!;
  }

  update(world: World, events: readonly GameEvent[], intent: Intent): void {
    const { phase, paint, top } = world;
    if (phase === 'play' && world.thrown < 0) {
      if (world.boss.mood !== 'freed') {
        this.time = world.phaseTime;
        this.blades = top.blades.filter(Boolean).length;
      }
      if (intent.x || intent.y || Math.hypot(top.vx, top.vy) > 120) {
        this.used.add('move');
        this.lastMove = world.phaseTime;
      }
      if (intent.shoot || top.shootRest > 0) this.used.add('shoot');
      if (intent.hold || top.isOpen) this.used.add('hold');
      if (intent.dash || top.dashing > 0) this.used.add('dash');
      if (top.ram > 0) this.used.add('ram');
      if (top.down < 0 && world.boss.mood !== 'freed') {
        let here: typeof this.hollow;
        if (top.y >= 2680) for (const area of HOLLOWS) if (top.y <= area.entrance) here = area;
        if (this.hollow !== here) {
          this.hollow = here;
          this.drop.style.setProperty('--fill', here?.colour ?? 'transparent');
          if (here && !this.entered.has(here.name)) {
            this.entered.add(here.name);
            this.place.textContent = here.name;
            this.place.style.setProperty('--fill', here.colour);
            this.placeUntil = world.phaseTime + 2;
          }
        }
      }
      for (const event of events) {
        if (event.type === 'foe-burst' && this.hollow) {
          const left = thievesIn(world, HOLLOWS.indexOf(this.hollow));
          if (left) {
            this.place.textContent = `${this.hollow.name} · ${left} to go`;
            this.placeUntil = world.phaseTime + 2.5;
          }
        }
        if (event.type === 'hollow') {
          const { name, colour } = HOLLOWS[event.n!]!;
          this.place.textContent = name + ' is awake!';
          this.place.style.setProperty('--fill', colour);
          this.placeUntil = world.phaseTime + 3.5;
        }
        if (event.type !== 'bloom' || world.boss.mood === 'freed') continue;
        const country = Math.round(tintAt(event.x, event.y));
        if (this.countries.has(country)) continue;
        this.countries.add(country);
        this.drop.style.setProperty(
          '--country',
          ['#ff3b48', '#ffab0f', '#1fc75a', '#1496f5', '#8f4bf0'][country]!,
        );
        this.drop.classList.remove('pulse');
        void this.drop.offsetWidth;
        this.drop.classList.add('pulse');
      }
    }

    this.place.classList.toggle(
      'on',
      phase === 'play' &&
        world.thrown < 0 &&
        world.boss.mood !== 'freed' &&
        world.phaseTime < this.placeUntil,
    );
    const hint =
      phase === 'play' && world.thrown < 0 && world.boss.mood !== 'freed' && top.down < 0
        ? this.pickHint(world)
        : null;
    if (hint) {
      const text = hintText(hint);
      if (this.hints.textContent !== text) this.hints.textContent = text;
    }
    const replay = phase === 'won' && world.phaseTime > 3;
    const edge = computeDanger(world);
    const dangerKey = `${edge.color}:${edge.left.toFixed(2)}:${edge.right.toFixed(2)}:${edge.top.toFixed(2)}:${edge.bottom.toFixed(2)}`;
    const now = `${replay} ${phase} ${Math.floor(paint.share * 100)} ${hint ?? ''} ${dangerKey}`;
    if (now === this.last) return;
    this.last = now;

    this.title.classList.toggle('on', phase === 'title');
    this.drop.classList.toggle('on', phase === 'play');
    document.body.classList.toggle('playing', phase === 'play');
    if (phase === 'won' && !this.ending.classList.contains('on')) {
      const best = Number(saved('fastest'));
      const record = this.time > 0 && (!best || this.time < best);
      if (record) save('fastest', String(this.time));
      this.ending.querySelector('p')!.textContent =
        clock(this.time) + '  ·  ' + this.blades + '/6 blades  ·  ' + this.trails(world) + ' trails';
      this.ending.querySelector('small')!.textContent = record ? 'New best!' : 'Best ' + clock(best);
    }
    if (replay) this.ending.querySelector('small')!.textContent = 'Tap or press Enter to replay';
    this.ending.classList.toggle('on', phase === 'won');
    this.drop.style.setProperty('--share', String(Math.round(paint.share * 360)));

    this.hints.classList.toggle('on', hint !== null);

    const hasDanger = Math.max(edge.left, edge.right, edge.top, edge.bottom) > 0.05;
    this.danger.classList.toggle('on', hasDanger);
    this.danger.style.setProperty('--danger-color', edge.color);
    this.danger.style.setProperty('--d-left', edge.left.toFixed(3));
    this.danger.style.setProperty('--d-right', edge.right.toFixed(3));
    this.danger.style.setProperty('--d-top', edge.top.toFixed(3));
    this.danger.style.setProperty('--d-bottom', edge.bottom.toFixed(3));
  }

  /** Trails of spilled colour followed to the end, of all there are. */
  private trails({ drops }: World): string {
    const seen = new Set(drops.map(({ trail }) => trail));
    const open = new Set(drops.filter(({ takenAt }) => takenAt < 0).map(({ trail }) => trail));
    // With the lap of honour in each hollow, also those you never saw.
    return `${seen.size - open.size}/${DROP_TRAILS + HOLLOWS.length}`;
  }

  /** Give each hint a six-second window followed by thirty quiet seconds. */
  private canShow(hint: HintKey, now: number): boolean {
    const first = this.hintedAt.get(hint);
    if (first === undefined || now < first || now - first >= 36) {
      this.hintedAt.set(hint, now);
      return true;
    }
    return now - first < 6;
  }

  /** Show one hint at a time, only when it is useful. */
  private pickHint({ top, boss, foes, shots, phaseTime }: World): HintKey | null {
    const needsMove = !this.used.has('move') || (phaseTime - this.lastMove > 10 && boss.mood === 'asleep');
    if (needsMove) return this.canShow('move', phaseTime) ? 'move' : null;
    if (!this.used.has('ram') && top.charge > 1) return 'ram';
    const incoming = shots.some(
      (shot) =>
        (shot.kind === 'pellet' || shot.kind === 'mote' || shot.kind === 'comet') &&
        Math.hypot(shot.x - top.x, shot.y - top.y) < 360,
    );
    if (!this.used.has('hold') && incoming && this.canShow('hold', phaseTime)) return 'hold';
    const targetNear =
      (boss.mood !== 'asleep' && boss.mood !== 'freed' && Math.hypot(boss.x - top.x, boss.y - top.y) < 760) ||
      foes.some((foe) => Math.hypot(foe.x - top.x, foe.y - top.y) < 620);
    if (!this.used.has('shoot') && targetNear && this.canShow('shoot', phaseTime)) return 'shoot';
    if (!this.used.has('dash') && (top.groove >= 0 || phaseTime > 6) && this.canShow('dash', phaseTime))
      return 'dash';
    return null;
  }
}
