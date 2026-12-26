// Ties the pages, the scenes and the lands together: every way from one to the other goes through here, and nothing can be
// pressed while a land is being made. The pages are in pages/. What is allowed and what is kept is decided in journey.ts.
import type { GameEvent } from '../engine/model/index.ts';
import type { Tally } from '../engine/sim/index.ts';
import { rankFor, tally } from '../engine/sim/index.ts';
import { COUNTED, amount } from '../engine/ui/index.ts';
import type { Cover } from './cover.ts';
import { furnish, isNew } from './furnish.ts';
import { SEATS, homeOf } from './home/index.ts';
import { facing } from './home/view/index.ts';
import type { Journey, Verdict } from './journey.ts';
import { isEndless, newLuck } from './journey.ts';
import { Marbles } from './marbles.ts';
import { showFinale } from './pages/finale.ts';
import { medal } from './pages/html.ts';
import { showLands } from './pages/lands.ts';
import type { Pages } from './pages/pages.ts';
import { showPaused } from './pages/paused.ts';
import { showTitle } from './pages/title.ts';
import { showWon } from './pages/won.ts';
import { CUP, FAIRGROUND, TWO, landOf } from './places.ts';
import type { Best } from './save.ts';
import type { Settings } from './settings.ts';
import { Signs } from './signs.ts';
import type { Stage } from './stage.ts';
import { HOME, recipe } from './stage.ts';
import { arriving, dance, fling, freeing, isMeeting, meeting, opening, through } from './story/index.ts';

const RIDES = { rink: FAIRGROUND, cup: CUP, two: TWO };
/** You have got somewhere: how far is written down. */
const MILESTONES: readonly GameEvent['type'][] = ['charm', 'hollow', 'spring', 'duel-won'];

export class Shell {
  /** A land is being made. */
  isBusy = false;
  isPaused = false;
  /** Whether there are scenes at all. Tests and pictures can do without. */
  tells = true;
  /** Home as it was before anything was stolen, for the story of how it began. */
  isLongAgo = false;
  /** For the next journey. */
  freshLuck = newLuck();
  readonly stage: Stage;
  readonly journey: Journey;
  readonly pages: Pages;
  readonly settings: Settings;
  readonly marbles: Marbles;
  private readonly cover: Cover;
  private readonly signs: Signs;
  private readonly hush: (isQuiet: boolean) => void;
  private verdict: Verdict = {};
  /** On its way up and out of the land. */
  private isLeaving = false;

  constructor(
    root: HTMLElement,
    stage: Stage,
    journey: Journey,
    pages: Pages,
    cover: Cover,
    settings: Settings,
    hush: (isQuiet: boolean) => void,
  ) {
    this.stage = stage;
    this.journey = journey;
    this.pages = pages;
    this.cover = cover;
    this.settings = settings;
    this.hush = hush;
    if (journey.run.what === 'journey' && !journey.canContinue) this.freshLuck = journey.run.luck;
    this.signs = new Signs(root);
    this.marbles = new Marbles(root, journey);
    this.isLongAgo = isNew(journey);
    stage.home = () => furnish(journey, this.isLongAgo);
  }

  get isHome(): boolean {
    return !!this.stage.homely;
  }

  // Behind the cover.

  /** The land of the title is made ready. Nothing can be pressed until it is there. */
  async open(): Promise<void> {
    this.title();
    this.isBusy = this.pages.isShut = true;
    await this.stage.settle();
    this.reveal();
  }

  /** The card had lost the picture and is there again. Everything is made anew, and you are where you were. */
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
    this.reveal();
  }

  /** `isQuiet`: only the picture behind a page changes, and the page can be used all the while. */
  async make(
    words: { small?: string; big: string },
    { isQuiet = false, land = this.journey.land }: { isQuiet?: boolean; land?: string } = {},
  ): Promise<void> {
    const { stage, cover, journey, pages } = this;
    if (this.isBusy) return;
    this.isBusy = true;
    pages.isShut = !isQuiet;
    document.body.classList.toggle('turning', isQuiet);
    if (!isQuiet) this.signs.clear();
    await cover.raise(stage.photograph(), words);
    if (land === HOME) stage.renew(HOME, 7, {});
    else stage.renew(land, journey.seed, journey.setup());
    document.body.classList.toggle('home', land === HOME);
    await stage.settle();
    stage.remember();
    this.reveal();
  }

  private reveal(): void {
    this.isBusy = this.pages.isShut = false;
    void this.cover.lift();
  }

  // The title, and home.

  title(): void {
    this.isPaused = false;
    if (this.isHome) this.stage.game.world.phase = 'title';
    showTitle(this);
  }

  /** The title with home behind it, made anew. */
  async home(): Promise<void> {
    this.prepare();
    this.isLongAgo = isNew(this.journey);
    await this.make({ big: 'Pluck' }, { land: HOME });
    this.title();
  }

  /** Back to the title. When home is behind it already, nothing has to be made. */
  toTitle(): void {
    this.hush(false);
    if (!this.isHome) return void this.home();
    this.prepare();
    this.stage.release();
    this.title();
  }

  /** What the title offers: the journey you are on, or the one you are about to begin. */
  private prepare(): void {
    const { journey } = this;
    if (journey.canContinue) journey.resume();
    else journey.offer(this.freshLuck);
  }

  /** Out of the title and about, or home from a land. */
  async visitHome(): Promise<void> {
    const { stage } = this;
    this.isLongAgo = false;
    if (!this.isHome || stage.game.world.phase !== 'title') await this.make({ big: 'Home' }, { land: HOME });
    this.play();
    stage.game.start();
    const fresh = this.journey.newcomers();
    if (!fresh.length || !this.tells) return;
    const film = (): typeof stage.view.rig.film => stage.view.rig.film;
    stage.theatre.play(arriving(stage.game.world, stage.homely!, fresh, film, () => {}));
  }

  // Into a land, and on to the next.

  /** From the first land. Whoever has never seen how it all began sees it first. */
  beginJourney(): void {
    const go = (): void => {
      this.journey.begin(this.freshLuck);
      this.freshLuck = newLuck();
      void this.enter();
    };
    if (this.tells && !this.journey.book.saved.opened) void this.tellOpening(go);
    else go();
  }

  ride(what: keyof typeof RIDES): void {
    this.journey.ride(RIDES[what].country.land.id, newLuck(), what);
    void this.enter();
  }

  /** Into the land the journey names. If it stands there already you fly at once. */
  async enter(): Promise<void> {
    const { journey, stage } = this;
    const isThere =
      stage.game.world.phase === 'title' &&
      stage.madeFrom === recipe(journey.land, journey.seed, journey.setup());
    if (!isThere) await this.make({ small: this.where(), big: landOf(journey.land).name });
    this.play();
    stage.game.launch();
    this.greet();
  }

  /** The same land over, just as you came into it. */
  async again(): Promise<void> {
    this.journey.again();
    await this.make({ small: 'Once more', big: landOf(this.journey.land).name });
    this.play();
    this.stage.game.again();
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

  /** The page away, the sound back, and the land moves. */
  play(): void {
    this.pages.close();
    this.isPaused = false;
    this.hush(false);
    this.stage.release();
  }

  greet(): void {
    this.signs.arrive(this.where(), landOf(this.journey.land).name);
  }

  private where(): string {
    const { what, kind, at, order } = this.journey.run;
    if (what === 'creatures') return `Creature ${at + 1} of ${order.length}`;
    if (isEndless(what)) return 'As long as you can';
    if (what === 'two') return 'Side by side';
    if (what === 'journey') return `Land ${at + 1}`;
    return kind === 'restless' ? 'Restless' : '';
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

  /** The end of everything: for a whole journey they all dance first. */
  async close(whole: NonNullable<Verdict['whole']>): Promise<void> {
    if (!this.tells || this.journey.run.what !== 'journey') return showFinale(this, whole);
    this.isLongAgo = false;
    await this.make({ big: 'Home' }, { land: HOME });
    // They have all come at once.
    this.journey.newcomers();
    this.tellDance(() => showFinale(this, whole));
  }

  /** From the points of one land to the page with all of them. */
  async toLands(): Promise<void> {
    const { journey } = this;
    journey.visit(journey.land, 'plain', [], this.freshLuck);
    await this.make({ big: landOf(journey.land).name });
    showLands(this);
  }

  // Standing still.

  /** False while it cannot be. */
  pause(): boolean {
    const { world } = this.stage.game;
    if (this.isBusy || this.pages.open || world.phase !== 'play' || world.thrown >= 0) return false;
    this.keep();
    this.isPaused = true;
    this.hush(true);
    this.stage.release();
    showPaused(this);
    return true;
  }

  private keep(): void {
    const { game } = this.stage;
    if (this.isHome) return;
    if (game.world.phase === 'play' && game.world.boss.mood !== 'freed')
      this.journey.keep(game.world.charms, game.memento());
  }

  /** The page goes away for good. A creature freed a moment ago stays free, even if nobody waited for the points. */
  leave(): void {
    const { world } = this.stage.game;
    if (world.phase === 'play' && world.boss.mood === 'freed') this.judge(tally(world));
    else this.keep();
  }

  // The scenes.

  /** Any button at all. True when it only ended a scene. */
  pressed(): boolean {
    return !this.isPaused && !this.isBusy && this.stage.theatre.skip();
  }

  /** How it all began, and then on to wherever that leads. */
  async tellOpening(then: () => void): Promise<void> {
    const { stage, journey } = this;
    if (!this.isHome || !this.isLongAgo) {
      this.isLongAgo = true;
      await this.make({ big: '' }, { land: HOME });
    }
    this.play();
    stage.theatre.play(
      opening(stage.game.world, stage.homely!, stage.wave, () => {
        journey.opened();
        this.isLongAgo = false;
        then();
      }),
    );
  }

  tellDance(then: () => void): void {
    const { stage } = this;
    this.play();
    stage.game.world.phase = 'play';
    stage.theatre.play(
      dance(stage.game.world, stage.homely!, () => {
        this.signs.showCredits(undefined);
        then();
      }),
    );
  }

  /** The two scenes a land has: you meet its creature, and it is free. */
  private tell(events: readonly GameEvent[]): void {
    const { stage, journey, signs } = this;
    const { game, theatre } = stage;
    if (events.some(({ type }) => type === 'boss-freed')) {
      const scene = freeing(game, stage.wave);
      theatre.play({
        ...scene,
        ends: (isSkipped) => {
          scene.ends?.(isSkipped);
          if (isSkipped) stage.hurry();
        },
      });
    } else if (!theatre.scene && isMeeting(game.world) && journey.meets()) {
      const { creature, name } = landOf(journey.land);
      signs.meet(name, creature);
      stage.release();
      theatre.play(meeting(game, () => signs.met()));
    }
  }

  // All along.

  /** After every step of the game. */
  watch(events: readonly GameEvent[]): void {
    const { pages, stage, marbles, signs } = this;
    const { world } = stage.game;
    if (events.some(({ type }) => MILESTONES.includes(type))) this.keep();
    if (world.phase === 'won' && world.phaseTime > COUNTED && !pages.open && !this.isBusy && !this.isLeaving)
      showWon(this, this.verdict);
    document.body.classList.toggle('home', this.isHome);
    const scene = stage.theatre.scene?.name ?? '';
    if (document.body.dataset.scene !== scene) document.body.dataset.scene = scene;
    if (this.isHome) this.watchHome();
    else marbles.watch(world, events);
    if (!this.isPaused && !stage.theatre.scene && (!pages.open || pages.open.name === 'won'))
      marbles.roll(this.settings.isCalm);
    if (this.tells && !this.isHome) this.tell(events);
    // Whoever starts a land without the pages, tests for one, has them out of the way.
    if (world.phase === 'play' && pages.open?.name === 'menu') pages.close();
    signs.update(world);
  }

  /** At home: whose gate this is, and whether you have gone through; and the words of the very end. */
  private watchHome(): void {
    const { stage, signs, journey, pages } = this;
    const { world } = stage.game;
    const { scene, t } = stage.theatre;
    const home = homeOf(world);
    const isAbout = world.phase === 'play' && !scene && !pages.open;
    const near = isAbout ? home.gates.find((gate) => gate.near > 0.12) : undefined;
    signs.showGate(near?.seat.land ?? '', () => this.gateWords(near!.seat.land, near!.isOpen, near!.isNext));
    signs.showCredits(scene?.name === 'dance' ? t : undefined);
    const { entered } = home;
    if (!entered || !isAbout || this.isBusy) return;
    const seat = SEATS.find((each) => each.land === entered)!;
    stage.release();
    stage.theatre.play(
      through(
        seat.gate,
        facing(seat),
        () => stage.view.rig.film,
        () => {
          home.entered = undefined;
          journey.through(entered, this.freshLuck);
          this.freshLuck = newLuck();
          void this.enter();
        },
      ),
    );
  }

  private gateWords(id: string, isOpen: boolean, isNext: boolean): string {
    if (!isOpen) return '<b>Still shut</b>';
    const { name, creature } = landOf(id);
    const { bests, trip, freed } = this.journey.book.saved;
    const best = bests[id]?.plain;
    const line = best
      ? `${medal(rankFor(best.points))}${amount(best.points)}`
      : isNext && trip
        ? 'Your journey goes on'
        : freed.includes(id)
          ? ''
          : `${creature} is still asleep`;
    return `<b>${name}</b><span>${line}</span>`;
  }
}
