// Everything round the playing: the title, the lands you have reached, choosing charms, pause, the ending, and the way from
// one to the other. What is allowed and what is kept is decided in journey.ts.
import type { GameEvent } from '../engine/model/index.ts';
import { charmOf, charms, medalShare, rankFor, tally } from '../engine/sim/index.ts';
import type { Tally } from '../engine/sim/index.ts';
import { COUNTED, amount, clock } from '../engine/ui/index.ts';
import { charmPictures } from '../engine/view/index.ts';
import type { Cover } from './cover.ts';
import { DEEDS, Onlooker, keptDeeds } from './deeds.ts';
import type { Deed } from './deeds.ts';
import type { Journey, Verdict } from './journey.ts';
import { isEndless, sum } from './journey.ts';
import type { Pages } from './pages/pages.ts';
import { CUP, EVERYWHERE, FAIRGROUND, TWO } from './places.ts';
import type { Best, Kind } from './save.ts';
import type { Settings } from './settings.ts';
import { CHARMS, furnish, isNew } from './furnish.ts';
import { SEATS, homeOf } from './home/index.ts';
import { facing } from './home/view/index.ts';
import type { Stage } from './stage.ts';
import { HOME, recipe } from './stage.ts';
import {
  CREDITS,
  arriving,
  dance,
  fling,
  freeing,
  isMeeting,
  meeting,
  opening,
  through,
} from './story/index.ts';

/** What is written down when these happen may be worth a marble. */
const KEEPS: readonly GameEvent['type'][] = ['charm', 'duel-won', 'won', 'cup-won', 'round', 'over'];
/** A glass marble with a swirl in it. */
const marbleOf = ({ glass: [glass, swirl, turn] }: Deed): string =>
  `<i class="glass" style="--glass:${glass};--swirl:${swirl};--turn:${turn}deg"></i>`;

const landOf = (id: string) => EVERYWHERE.find(({ country }) => country.land.id === id)!.country.land;
/** Charms you bring into a restless land, and to the creatures. */
const BRING = { restless: 1, creatures: 3 };
/** A picture page waits this long after the last turn before it makes the land. */
const SETTLES = 320;

export class Shell {
  /** A land is being made. */
  isBusy = false;
  isPaused = false;
  /** Whether there are scenes at all. Tests and pictures can do without. */
  tells = true;
  private readonly stage: Stage;
  private readonly journey: Journey;
  private readonly pages: Pages;
  private readonly cover: Cover;
  private readonly settings: Settings;
  private readonly hush: (isQuiet: boolean) => void;
  private readonly arrival: HTMLElement;
  private verdict?: Verdict;
  private freshLuck = newLuck();
  private turning = 0;
  /** A name stands there that has nothing to do with arriving. */
  private isNaming = false;
  /** On its way up and out of the land. */
  private isLeaving = false;
  /** Home as it was before anything was stolen, for the story of how it began. */
  private isLongAgo = false;
  /** Whose gate you are near at home, and the words of the end. */
  private readonly sign: HTMLElement;
  private readonly credits: HTMLElement;
  /** A marble rolls in when you have earned one. Several take turns, and none comes into a scene. */
  private readonly marble: HTMLElement;
  private readonly rolling: Deed[] = [];
  private marbleFor = 0;
  private readonly onlooker = new Onlooker();
  /** For the sound of it. */
  onMarble = (): void => {};
  private signed = '';
  private saying = '';

  constructor(
    root: HTMLElement,
    stage: Stage,
    journey: Journey,
    pages: Pages,
    cover: Cover,
    settings: Settings,
    hush: (isQuiet: boolean) => void,
  ) {
    [this.stage, this.journey, this.pages, this.cover, this.settings] = [
      stage,
      journey,
      pages,
      cover,
      settings,
    ];
    this.hush = hush;
    if (journey.run.what === 'journey' && !journey.canContinue) this.freshLuck = journey.run.luck;
    this.arrival = document.createElement('div');
    this.arrival.className = 'arrival';
    this.arrival.setAttribute('role', 'status');
    this.sign = document.createElement('div');
    this.sign.className = 'sign';
    this.sign.setAttribute('role', 'status');
    this.credits = document.createElement('div');
    this.credits.className = 'credits';
    this.marble = document.createElement('div');
    this.marble.className = 'marble';
    this.marble.setAttribute('role', 'status');
    root.append(this.arrival, this.sign, this.credits, this.marble);
    // What was done before there were marbles comes without a fuss.
    journey.award(this.keptDeeds().map(({ id }) => id));
    this.isLongAgo = isNew(this.journey);
    stage.home = () => furnish(journey, this.isLongAgo);
  }

  /** Every charm there is. */
  readonly charms = CHARMS;

  get isHome(): boolean {
    return !!this.stage.homely;
  }

  /** The land of the title is made ready behind the cover. Nothing can be pressed until it is there. */
  async open(): Promise<void> {
    this.title();
    this.isBusy = this.pages.isShut = true;
    await this.stage.settle();
    this.isBusy = this.pages.isShut = false;
    void this.cover.lift();
  }

  /** The card had lost the picture and is there again. Behind the cover everything is made anew, and you are where you were. */
  async found(): Promise<void> {
    const { stage, cover, pages } = this;
    // A land that is just being made is made again once it is done.
    while (this.isBusy) await new Promise((done) => setTimeout(done, 100));
    if (stage.isLost) return;
    this.pause();
    this.isBusy = pages.isShut = true;
    await cover.raise('', { big: stage.game.country.land.name });
    stage.repaint();
    await stage.settle();
    this.isBusy = pages.isShut = false;
    void cover.lift();
  }

  /** The seed of the land you are in. */
  static seedOf({ run }: Journey): number {
    return 7 + (((run.luck - 1) * 13 + run.at * 5) % 9973);
  }

  /** What the title stands in front of: the journey you are on, or the one you are about to begin. */
  prepare(): void {
    const { journey } = this;
    if (journey.canContinue) journey.resume();
    else journey.offer(this.freshLuck);
  }

  // Marbles.

  private keptDeeds(): Deed[] {
    const { journey } = this;
    return keptDeeds(journey.book.saved, {
      lands: journey.lands.length,
      charms: CHARMS.length,
      isGold: ({ bests }) =>
        journey.lands.some((land) =>
          (['plain', 'restless'] as const).some((kind) => {
            const best = bests[land]?.[kind];
            return !!best && rankFor(best.points, medalShare(landOf(land), kind)) >= 3;
          }),
        ),
    });
  }

  private lookOn(events: readonly GameEvent[]): void {
    const { journey, stage, marble, rolling } = this;
    const { world } = stage.game;
    const isPlayed = !this.isHome && journey.run.what !== 'two' && world.phase !== 'title';
    if (isPlayed && events.length) {
      const fresh = this.onlooker.look(world, events, journey.book.saved.deeds);
      if (events.some(({ type }) => KEEPS.includes(type))) fresh.push(...this.keptDeeds());
      this.award(fresh);
    }
    if (this.isPaused || stage.theatre.scene || (this.pages.open && this.pages.open.name !== 'won')) return;
    const now = performance.now();
    if (now < this.marbleFor) return;
    marble.classList.remove('on');
    // One is out of the way before the next rolls in.
    if (now < this.marbleFor + 500 || !rolling.length) return;
    marble.classList.toggle('calm', this.settings.isCalm);
    marble.innerHTML = `${marbleOf(rolling[0]!)}<p><b>${rolling[0]!.name}</b><span>${rolling[0]!.line}</span></p>`;
    rolling.shift();
    marble.classList.add('on');
    this.marbleFor = now + 4200;
    this.onMarble();
  }

  private award(deeds: readonly Deed[]): void {
    if (!deeds.length) return;
    this.journey.award(deeds.map(({ id }) => id));
    this.rolling.push(...deeds);
  }

  /** The tray: what you have, and what is still to do. */
  private marbles(start = ''): void {
    const { journey, pages } = this;
    const mine = journey.book.saved.deeds;
    pages.show(
      {
        name: 'marbles sheet',
        html: `<section>
          <h2>Marbles</h2><p class="line">${mine.length} of ${DEEDS.length}</p>
          <div class="tray">${DEEDS.map((deed) => {
            const isMine = mine.includes(deed.id);
            return `<button data-do="look" data-id="${deed.id}" aria-label="${deed.name}. ${deed.line}${isMine ? ' Yours.' : ''}">${isMine ? marbleOf(deed) : '<i class="dent"></i>'}</button>`;
          }).join('')}</div>
          <p class="about"></p>
          <nav><button data-do="back" class="main">Back</button></nav>
        </section>`,
        on: { look: () => {}, back: () => this.title() },
        back: () => this.title(),
        onto: ({ dataset }) => {
          const deed = DEEDS.find(({ id }) => id === dataset.id);
          const about = pages.find('.about');
          if (about)
            about.innerHTML = deed
              ? `<b>${deed.name}</b>${deed.line}`
              : mine.length < DEEDS.length
                ? 'Every dent in the tray is something to try.'
                : 'Every single one. Give them a good roll.';
        },
      },
      start || '[data-do=look]',
    );
  }

  // The title.

  async home(): Promise<void> {
    this.prepare();
    this.isLongAgo = isNew(this.journey);
    await this.make({ small: '', big: 'Pluck' }, false, HOME);
    this.title();
  }

  /** Out of the title and about, or home from a land. */
  async visitHome(): Promise<void> {
    const { stage } = this;
    this.isLongAgo = false;
    if (!this.isHome || stage.game.world.phase !== 'title') await this.make({ big: 'Home' }, false, HOME);
    this.pages.close();
    this.isPaused = false;
    this.hush(false);
    stage.release();
    stage.game.start();
    const fresh = this.journey.newcomers();
    if (fresh.length && this.tells)
      stage.theatre.play(
        arriving(
          stage.game.world,
          stage.homely!,
          fresh,
          () => stage.view.rig.film,
          () => {},
        ),
      );
  }

  /** How it all began, and then on to wherever that leads. */
  private async tellOpening(then: () => void): Promise<void> {
    const { stage, pages, journey } = this;
    if (!this.isHome || !this.isLongAgo) {
      this.isLongAgo = true;
      await this.make({ big: '' }, false, HOME);
    }
    pages.close();
    this.isPaused = false;
    this.hush(false);
    stage.release();
    stage.theatre.play(
      opening(stage.game.world, stage.homely!, stage.wave, () => {
        journey.opened();
        this.isLongAgo = false;
        then();
      }),
    );
  }

  title(): void {
    this.isPaused = false;
    const { journey, pages, stage } = this;
    const { opened, reached, freed, trip, deeds } = journey.book.saved;
    const pill = (what: string, words: string, note = '', main = false): string =>
      `<button data-do="${what}"${main ? ' class="main"' : ''}>${words}${note && `<i>${note}</i>`}</button>`;
    if (this.isHome) stage.game.world.phase = 'title';
    const many = trip ? trip.charms.length : 0;
    pages.show({
      name: 'home',
      html: `<nav>
        ${trip ? pill('continue', 'Continue', landOf(trip.land).name + (many ? ` · ${many} charm${many > 1 ? 's' : ''}` : ''), true) : ''}
        ${pill('begin', trip || freed.length ? 'New journey' : 'Begin', '', !trip)}
        ${freed.length ? pill('visit', 'Home') : ''}
        ${freed.length || reached.length > 1 ? pill('lands', 'Lands') : ''}
        ${trip || opened || freed.length ? pill('games', 'Games') : ''}
        ${freed.length || deeds.length ? pill('marbles', 'Marbles', `${deeds.length} of ${DEEDS.length}`) : ''}
        ${pill('settings', 'Settings')}
        ${window.pluckDesktop ? pill('quit', 'Quit') : ''}
      </nav>`,
      on: {
        games: () => this.games(),
        continue: () => {
          journey.resume();
          void this.enter();
        },
        begin: (button) => {
          // What you have is not thrown away by one slip of the finger.
          if (trip && !button.dataset.sure) {
            button.dataset.sure = 'yes';
            button.innerHTML = 'Leave the old one?<i>Press again to begin</i>';
            return;
          }
          const go = (): void => {
            journey.begin(this.freshLuck);
            this.freshLuck = newLuck();
            void this.enter();
          };
          if (this.tells && !opened) void this.tellOpening(go);
          else go();
        },
        visit: () => void this.visitHome(),
        lands: () => this.lands(),
        marbles: () => this.marbles(),
        settings: () => this.openSettings(() => this.title()),
        quit: () => window.pluckDesktop?.quit(),
      },
    });
  }

  private openSettings(back: () => void): void {
    const { pages } = this;
    pages.show(
      this.settings.page(back, (page, start) => pages.show(page, start)),
      '[name=volume]',
    );
  }

  private ride(what: 'rink' | 'cup' | 'two' = 'rink'): void {
    const { country } = { rink: FAIRGROUND, cup: CUP, two: TWO }[what];
    this.journey.ride(country.land.id, newLuck(), what);
    void this.enter();
  }

  // What you can play besides the journey.

  private games(): void {
    const { journey, pages } = this;
    const { freed, rink, cup } = journey.book.saved;
    const pill = (
      what: string,
      words: string,
      note: string,
      isOpen = true,
      without = 'Free a creature first',
    ): string =>
      `<button data-do="${what}"${isOpen ? '' : ' disabled'}>${words}<i>${isOpen ? note : without}</i></button>`;
    // One finger steers one top. Two of you need keys, or gamepads.
    const canShare = !matchMedia('(hover: none)').matches || navigator.getGamepads().some(Boolean);
    pages.show({
      name: 'home games',
      html: `<nav>
        ${pill('cup', 'The Cup', cup ? `Best: ${cup.round} beaten` : 'Six rivals, three falls')}
        ${pill('two', 'Two Tops', 'You and somebody beside you', canShare, 'Needs keys or gamepads')}
        ${pill('rink', 'Carousel', rink ? `Best: round ${rink.round}` : 'Round and round, for ever', !!freed.length)}
        ${pill('creatures', 'Creatures', 'One after another', !!freed.length)}
        <button data-do="back">Back</button>
      </nav>`,
      on: {
        cup: () => this.ride('cup'),
        two: () => this.ride('two'),
        rink: () => this.ride(),
        creatures: () =>
          this.choose('Creatures', 'One after another. Bring three charms.', BRING.creatures, (chosen) => {
            journey.meetCreatures(chosen, newLuck());
            void this.enter();
          }),
        back: () => this.title(),
      },
      back: () => this.title(),
    });
  }

  // The lands you have reached.

  private lands(start = this.journey.land): void {
    const { journey, pages, stage } = this;
    const { reached, freed, bests } = journey.book.saved;
    let at = Math.max(0, reached.indexOf(start));
    const show = (focus?: string): void => {
      const id = reached[at]!;
      const { name, creature } = landOf(id);
      const isFreed = freed.includes(id);
      const line = (kind: Kind, best?: Best): string =>
        best
          ? `<p><i class="medal" data-rank="${rankFor(best.points, medalShare(landOf(id), kind))}" data-way="${kind}"></i><b>${amount(best.points)}</b><span>${best.time ? clock(best.time) : ''}${kind === 'restless' ? ' · Restless' : ''}</span></p>`
          : '';
      const own = line('plain', bests[id]?.plain) + line('restless', bests[id]?.restless);
      pages.show(
        {
          name: 'lands',
          html: `<header>
            <button data-do="left" class="turn" aria-label="The land before" ${reached.length < 2 ? 'hidden' : ''}>‹</button>
            <h2>${name}</h2>
            <button data-do="right" class="turn" aria-label="The next land" ${reached.length < 2 ? 'hidden' : ''}>›</button>
          </header>
          <div class="bests">${own || `<p><span>${isFreed ? '' : creature + ' is still asleep'}</span></p>`}</div>
          <nav>
            <button data-do="play" class="main">Play</button>
            ${isFreed ? '<button data-do="restless">Restless<i>Faster, and harder</i></button>' : ''}
            <button data-do="back">Back</button>
          </nav>`,
          on: {
            left: () => turn(-1),
            right: () => turn(1),
            play: () => {
              journey.visit(id, 'plain', [], this.freshLuck);
              void this.enter();
            },
            restless: () =>
              this.choose('Restless', 'Bring one charm.', BRING.restless, (chosen) => {
                journey.visit(id, 'restless', chosen, newLuck());
                void this.enter();
              }),
            back: () => pages.back(),
          },
          back: () => {
            clearTimeout(this.turning);
            void this.home();
          },
          ...(reached.length > 1 && { turn }),
          key: ({ code }) => along(code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0),
          pad: (button) => along(button === 12 ? -1 : button === 13 ? 1 : 0),
        },
        focus,
      );
    };
    // Up and down go along the row of buttons, because left and right turn the page.
    const along = (step: number): boolean => {
      if (!step) return false;
      const all = [...document.querySelectorAll<HTMLElement>('.page nav button')];
      const now = all.findIndex((each) => each.classList.contains('at'));
      all[(now + step + all.length) % all.length]!.focus();
      return true;
    };
    const turn = (step: number): void => {
      at = (at + step + reached.length) % reached.length;
      show();
      raise();
    };
    const raise = (): void => {
      clearTimeout(this.turning);
      this.turning = window.setTimeout(() => {
        const id = reached[at]!;
        if (stage.game.country.land.id === id || this.isBusy) return;
        journey.visit(id, 'plain', [], this.freshLuck);
        void this.make({ big: '' }, true);
      }, SETTLES);
    };
    show();
    raise();
  }

  // Which charms to bring.

  private choose(title: string, line: string, most: number, go: (chosen: string[]) => void): void {
    const { found } = this.journey.book.saved;
    if (!found.length) return go([]);
    const pictures = charmPictures();
    const chosen = found.length <= most ? [...found] : [];
    const { pages } = this;
    const mark = (): void => {
      for (const { id } of charms()) {
        const tile = pages.find<HTMLElement>(`[data-id=${id}]`);
        tile?.classList.toggle('chosen', chosen.includes(id));
        tile?.setAttribute('aria-pressed', String(chosen.includes(id)));
      }
      const left = Math.min(most, found.length) - chosen.length;
      pages.find('[data-do=go]')!.innerHTML = left ? `Go<i>${left} more to choose</i>` : 'Go';
    };
    pages.show(
      {
        name: 'choose sheet',
        html: `<section>
          <h2>${title}</h2><p class="line">${line}</p>
          <div class="tiles">${charms()
            .map(({ id, name }) =>
              found.includes(id)
                ? `<button data-do="take" data-id="${id}" aria-label="${name}">${picture(pictures[id], name)}</button>`
                : '<button disabled aria-label="Not found yet">?</button>',
            )
            .join('')}</div>
          <p class="about"></p>
          <nav><button data-do="go" class="main"></button><button data-do="back">Back</button></nav>
        </section>`,
        on: {
          take: ({ dataset }) => {
            const id = dataset.id!;
            const now = chosen.indexOf(id);
            if (now >= 0) chosen.splice(now, 1);
            else {
              chosen.push(id);
              if (chosen.length > most) chosen.shift();
            }
            mark();
          },
          go: () => go(chosen),
          back: () => pages.back(),
        },
        back: () => (title === 'Restless' ? this.lands() : this.games()),
        onto: ({ dataset }) => {
          const charm = charmOf(dataset.id ?? '');
          const about = pages.find('.about');
          if (about)
            about.innerHTML = charm
              ? `<b>${charm.name}</b> ${charm.line}`
              : `${found.length} of ${charms().length} charms found`;
        },
      },
      chosen.length ? '[data-do=go]' : '[data-do=take]',
    );
    mark();
  }

  // Into a land, and on to the next.

  /** Into the land the journey names. If it stands there already you fly at once. */
  async enter(): Promise<void> {
    const { journey, stage } = this;
    const { name } = landOf(journey.land);
    const isThere =
      stage.game.world.phase === 'title' &&
      stage.madeFrom === recipe(journey.land, Shell.seedOf(journey), journey.setup());
    if (!isThere) await this.make({ small: this.where(), big: name });
    this.begin();
  }

  private begin(): void {
    this.pages.close();
    this.isPaused = false;
    this.hush(false);
    this.stage.release();
    this.stage.game.launch();
    this.greet();
  }

  /** The name of the land, large, while you fly over it. */
  greet(): void {
    const { name } = landOf(this.journey.land);
    this.arrival.classList.remove('meets');
    this.arrival.innerHTML = `<i>${this.where()}</i><b>${name}</b>`;
  }

  private where(): string {
    const { what, kind, at, order } = this.journey.run;
    if (what === 'creatures') return `Creature ${at + 1} of ${order.length}`;
    if (isEndless(what)) return 'As long as you can';
    if (what === 'two') return 'Side by side';
    if (what === 'journey') return `Land ${at + 1}`;
    return kind === 'restless' ? 'Restless' : '';
  }

  private async make(
    words: { small?: string; big: string },
    isQuiet = false,
    land = this.journey.land,
  ): Promise<void> {
    const { stage, cover, journey, pages } = this;
    if (this.isBusy) return;
    this.isBusy = true;
    pages.isShut = !isQuiet;
    document.body.classList.toggle('turning', isQuiet);
    if (!isQuiet) this.arrival.innerHTML = '';
    await cover.raise(stage.photograph(), words);
    if (land === HOME) stage.renew(HOME, 7, {});
    else stage.renew(land, Shell.seedOf(journey), journey.setup());
    document.body.classList.toggle('home', land === HOME);
    await stage.settle();
    stage.remember();
    this.isBusy = false;
    pages.isShut = false;
    void cover.lift();
  }

  // The ending.

  /** The creature is free: writes it down. The words ask for this once, when they count. */
  judge(result: Tally): Best | undefined {
    this.verdict = this.journey.won(
      { points: result.total, time: result.time },
      this.stage.game.world.charms,
      result.round,
    );
    return this.verdict.before;
  }

  /** The page goes away for good. A creature freed a moment ago stays free, even if nobody waited for the points. */
  leave(): void {
    const { world } = this.stage.game;
    if (world.phase === 'play' && world.boss.mood === 'freed') this.judge(tally(world));
    else this.keep();
  }

  private ending(): void {
    const { verdict = {}, pages, journey } = this;
    const { next, whole } = verdict;
    const isVisit = journey.run.what === 'visit';
    const { what } = journey.run;
    const isRide = isEndless(what);
    const on = next ? `On to ${landOf(next).name}` : whole ? 'On' : 'Again';
    pages.show({
      name: 'won',
      html: `<nav><button data-do="on" class="main">${on}</button>
        ${isVisit || isRide ? '' : '<button data-do="again">Again</button>'}
        <button data-do="visit">Home</button>
        ${isVisit ? '<button data-do="lands">Lands</button>' : ''}</nav>`,
      on: {
        on: () => {
          if (next) void this.travel();
          else if (whole) void this.close(whole);
          else if (isEndless(what)) this.ride(what);
          else void this.again();
        },
        again: () => void this.again(),
        visit: () => void this.visitHome(),
        lands: () => void this.toLands(),
      },
      key: ({ code, repeat }) => {
        if (code === 'KeyR' && !repeat) void this.again();
        return code === 'KeyR';
      },
    });
  }

  private async toLands(): Promise<void> {
    const { journey } = this;
    journey.visit(journey.land, 'plain', [], this.freshLuck);
    await this.make({ big: landOf(journey.land).name });
    this.lands();
  }

  /** It throws you on to the next land. */
  async travel(): Promise<void> {
    const { stage, journey, pages } = this;
    if (this.tells) {
      pages.close();
      this.isLeaving = true;
      await new Promise<void>((done) => stage.theatre.play(fling(stage.game.world, false, done)));
      this.isLeaving = false;
    }
    journey.goOn();
    await this.enter();
  }

  /** The end of everything: for a whole journey they all dance first. */
  private async close(whole: Best & { before?: Best }): Promise<void> {
    if (!this.tells || this.journey.run.what !== 'journey') return this.finale(whole);
    this.isLongAgo = false;
    await this.make({ big: 'Home' }, false, HOME);
    // They have all come at once.
    this.journey.newcomers();
    this.dance(() => this.finale(whole));
  }

  private dance(then: () => void): void {
    const { stage, pages, credits } = this;
    pages.close();
    this.hush(false);
    stage.game.world.phase = 'play';
    stage.theatre.play(
      dance(stage.game.world, stage.homely!, () => {
        this.saying = '';
        credits.className = 'credits';
        then();
      }),
    );
  }

  /** The same land over, just as you came into it. */
  async again(): Promise<void> {
    this.journey.again();
    await this.make({ small: 'Once more', big: landOf(this.journey.land).name });
    this.pages.close();
    this.isPaused = false;
    this.hush(false);
    this.stage.game.again();
  }

  /** The very end of a journey, or of all the creatures. */
  private finale(whole: Best & { before?: Best }): void {
    const { run } = this.journey;
    const isJourney = run.what === 'journey';
    const pictures = run.charms.length ? charmPictures() : {};
    const { points, time } = sum(run.done);
    const isBest = !whole.before || points > whole.before.points;
    this.pages.show({
      name: 'finale',
      html: `<section>
        <h2>${isJourney ? 'All awake!' : 'All of them!'}</h2>
        <ol>${run.done
          .map(
            (stage, i) =>
              `<li style="--i:${i}"><i class="medal" data-rank="${rankFor(stage.points, medalShare(landOf(stage.land), isJourney ? 'plain' : 'creature'))}"></i><span>${isJourney ? landOf(stage.land).name : landOf(stage.land).creature}</span><b>${amount(stage.points)}</b><u>${clock(stage.time)}</u></li>`,
          )
          .join('')}</ol>
        <p class="total" style="--i:${run.done.length}"><b>${amount(points)}</b><span>${clock(time)} · ${isBest ? 'your best yet' : `best ${amount(whole.before!.points)}`}</span></p>
        <p class="row">${run.charms.map((id) => picture(pictures[id], charmOf(id)?.name ?? '')).join('')}</p>
        ${isJourney ? '<p class="thanks">Every colour is back where it belongs, and you put it there. Thank you for playing.</p>' : ''}
        <nav><button data-do="title" class="main">${isJourney ? 'The end' : 'Title'}</button></nav>
      </section>`,
      on: { title: () => this.toTitle() },
      back: () => this.toTitle(),
    });
  }

  /** Back to the title. When home is behind it already, nothing has to be made. */
  private toTitle(): void {
    if (!this.isHome) return void this.home();
    this.prepare();
    this.stage.release();
    this.title();
  }

  // Pause.

  /** False while it cannot be. */
  pause(): boolean {
    const { world } = this.stage.game;
    if (this.isBusy || this.pages.open || world.phase !== 'play' || world.thrown >= 0) return false;
    this.keep();
    this.isPaused = true;
    this.hush(true);
    this.stage.release();
    this.pausePage();
    return true;
  }

  private pausePage(start = '.main'): void {
    const { stage, pages, isHome } = this;
    const mine = stage.game.world.charms;
    const pictures = mine.length ? charmPictures() : {};
    pages.show(
      {
        name: 'paused sheet',
        html: `<section>
          <h2>${isHome ? 'Home' : landOf(this.journey.land).name}</h2>
          <nav>
            <button data-do="continue" class="main">Continue</button>
            ${isHome ? '<button data-do="opening">How it began</button>' : `<button data-do="again">${isEndless(this.journey.run.what) || this.journey.run.what === 'two' ? 'Start again' : 'Start this land over'}</button>`}
            <button data-do="settings">Settings</button>
            <button data-do="title">Back to the title</button>
          </nav>
          ${
            mine.length
              ? `<ul>${mine
                  .map((id) => {
                    const { name = '', line = '' } = charmOf(id) ?? {};
                    return `<li>${picture(pictures[id], '')}<b>${name}</b><span>${line}</span></li>`;
                  })
                  .join('')}</ul>`
              : ''
          }
        </section>`,
        on: {
          continue: () => this.unpause(),
          again: () => void this.again(),
          opening: () => {
            this.isPaused = false;
            void this.tellOpening(() => void this.home());
          },
          settings: () => this.openSettings(() => this.pausePage('[data-do=settings]')),
          title: () => {
            this.hush(false);
            this.toTitle();
          },
        },
        back: () => this.unpause(),
        key: ({ code, repeat }) => {
          if (code === 'KeyR' && !repeat && !isHome) void this.again();
          return code === 'KeyR';
        },
      },
      start,
    );
  }

  private unpause(): void {
    this.pages.close();
    this.isPaused = false;
    this.hush(false);
    this.stage.release();
  }

  // All along.

  /** After every step of the game. */
  watch(events: readonly GameEvent[]): void {
    const { pages, stage } = this;
    const { phase, phaseTime, thrown } = stage.game.world;
    if (events.some(({ type }) => ['charm', 'hollow', 'spring', 'duel-won'].includes(type))) this.keep();
    if (phase === 'won' && phaseTime > COUNTED && !pages.open && !this.isBusy && !this.isLeaving)
      this.ending();
    document.body.classList.toggle('home', this.isHome);
    const scene = stage.theatre.scene?.name ?? '';
    if (document.body.dataset.scene !== scene) document.body.dataset.scene = scene;
    if (this.isHome) this.watchHome();
    this.lookOn(events);
    if (this.tells) this.tell(events);
    // Whoever starts a land without the pages, tests for one, has them out of the way.
    if (phase === 'play' && pages.open?.name === 'home') pages.close();
    this.arrival.classList.toggle(
      'on',
      this.isNaming || (phase === 'play' && thrown >= 0.15 && thrown < 2.45 && !!this.arrival.innerHTML),
    );
    if (!this.isNaming && phase === 'play' && thrown < 0 && this.arrival.innerHTML && phaseTime > 1)
      this.arrival.innerHTML = '';
  }

  /** At home: whose gate this is, and whether you have gone through; and the words of the very end. */
  private watchHome(): void {
    const { stage, sign, credits, journey, pages } = this;
    const { world } = stage.game;
    const { scene, t } = stage.theatre;
    const { gates, entered } = homeOf(world);
    const isAbout = world.phase === 'play' && !scene && !pages.open;
    const near = isAbout ? gates.find((gate) => gate.near > 0.12) : undefined;
    const land = near?.seat.land ?? '';
    if (land !== this.signed) {
      this.signed = land;
      if (near) sign.innerHTML = this.signFor(land, near.isOpen, near.isNext);
      sign.classList.toggle('on', !!near);
    }
    const now = scene?.name === 'dance' ? CREDITS.find(([from, to]) => t > from && t < to) : undefined;
    const says = now?.[3] ?? '';
    if (says !== this.saying) {
      this.saying = says;
      if (now) credits.innerHTML = `<i>${now[2]}</i><b>${now[3]}</b>`;
      credits.classList.toggle('on', !!now);
    }
    if (!entered || !isAbout || this.isBusy) return;
    const seat = SEATS.find((each) => each.land === entered)!;
    stage.release();
    stage.theatre.play(
      through(
        seat.gate,
        facing(seat),
        () => stage.view.rig.film,
        () => {
          homeOf(world).entered = undefined;
          journey.through(entered, this.freshLuck);
          this.freshLuck = newLuck();
          void this.enter();
        },
      ),
    );
  }

  private signFor(id: string, isOpen: boolean, isNext: boolean): string {
    const { name, creature } = landOf(id);
    if (!isOpen) return '<b>Still shut</b>';
    const { bests, trip, freed } = this.journey.book.saved;
    const best = bests[id]?.plain;
    const line = best
      ? `<i class="medal" data-rank="${rankFor(best.points)}"></i>${amount(best.points)}`
      : isNext && trip
        ? 'Your journey goes on'
        : freed.includes(id)
          ? ''
          : `${creature} is still asleep`;
    return `<b>${name}</b><span>${line}</span>`;
  }

  /** The scenes a land has: you meet its creature, and it is free. */
  private tell(events: readonly GameEvent[]): void {
    const { stage, journey, arrival } = this;
    const { game, theatre } = stage;
    if (this.isHome) return;
    if (events.some(({ type }) => type === 'boss-freed')) {
      const scene = freeing(game, stage.wave);
      const { ends } = scene;
      theatre.play({
        ...scene,
        ends: (isSkipped) => {
          ends?.(isSkipped);
          if (isSkipped) stage.hurry();
        },
      });
    } else if (!theatre.scene && isMeeting(game.world) && journey.meets()) {
      const { creature, name } = landOf(journey.land);
      arrival.innerHTML = `<i>${name}</i><b>${creature}</b>`;
      arrival.classList.add('meets');
      this.isNaming = true;
      stage.release();
      theatre.play(meeting(game, () => (this.isNaming = false)));
    }
  }

  /** Any button at all. True when it only ended a scene. */
  pressed(): boolean {
    return !this.isPaused && !this.isBusy && this.stage.theatre.skip();
  }

  keep(): void {
    const { game } = this.stage;
    if (this.isHome) return;
    if (game.world.phase === 'play' && game.world.boss.mood !== 'freed')
      this.journey.keep(game.world.charms, game.memento());
  }
}

const picture = (src: string | undefined, name: string): string =>
  src ? `<img src="${src}" alt="${name}" title="${name}">` : `<em>${name}</em>`;
/** Luck is the one thing that is new every time. */
export const newLuck = (): number => 1 + (Date.now() % 99991);
