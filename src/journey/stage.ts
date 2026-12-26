// One land at a time, moving: its game, its picture, its sound and its words. What to play next is decided elsewhere.
import type { Sound } from '../engine/audio/index.ts';
import { Rumble } from '../engine/index.ts';
import type { GameEvent, Intent } from '../engine/model/index.ts';
import { NO_INTENT } from '../engine/model/index.ts';
import type { Setup } from '../engine/sim/index.ts';
import { Game } from '../engine/sim/index.ts';
import type { Hands, Words } from '../engine/ui/index.ts';
import { placeFor } from '../engine/ui/index.ts';
import { AdaptiveQuality, View, qualityOverride } from '../engine/view/index.ts';
import type { Picture, Scenery } from '../engine/view/index.ts';
import { save, saved } from '../engine/ui/index.ts';
import { Pace } from './pace.ts';
import { EVERYWHERE, PLACES } from './places.ts';
import type { HomeSetup } from './furnish.ts';
import { contestOf } from './cup/index.ts';
import { filmCup } from './cup/view.ts';
import { homeCountry } from './home/index.ts';
import type { HomeScenery } from './home/view/index.ts';
import { filmAt, homeScenery } from './home/view/index.ts';
import type { Settings } from './settings.ts';
import type { Moment } from './story/theatre.ts';
import { Theatre } from './story/theatre.ts';
import { Wave } from './story/wave.ts';

/** The place between the lands. */
export const HOME = 'home';

export class Stage {
  game: Game;
  view: View;
  /** What the game here was made from, so that the same is never made twice. */
  madeFrom = '';
  /** What it shows you now and then. */
  readonly theatre = new Theatre();
  /** The colour on its way over the land, when the creature is free. */
  wave!: Wave;
  /** Who and what is at home by now. */
  home: () => HomeSetup;
  /** What it shows there, when you are there. */
  homely?: HomeScenery | undefined;
  /** Dresses the land that stands here, as often as it has to be painted. */
  private scenery!: () => Scenery;
  private time = 0;
  onEvents: (events: readonly GameEvent[]) => void = () => {};
  /** The graphics card has forgotten everything: the machine slept, or its driver began anew. Nothing can be drawn until it
   * is back, and then all of it has to be made again. */
  isLost = false;
  onFound: () => void = () => {};
  /** One for all lands: what it has found out about this machine holds in every one. */
  private readonly quality: AdaptiveQuality;
  private readonly pace = new Pace();
  private readonly rumble = new Rumble();
  private readonly canvas: HTMLCanvasElement;
  private readonly words: Words;
  private readonly sound: Sound;
  private readonly hands: Hands;
  private readonly settings: Settings;

  constructor(
    canvas: HTMLCanvasElement,
    words: Words,
    sound: Sound,
    hands: Hands,
    settings: Settings,
    land: string,
    seed: number,
    setup: Setup,
    home: () => HomeSetup,
  ) {
    this.home = home;
    [this.canvas, this.words, this.sound, this.hands, this.settings] = [
      canvas,
      words,
      sound,
      hands,
      settings,
    ];
    this.quality = new AdaptiveQuality(
      qualityOverride() ?? settings.picture,
      stepOf(saved('step')),
      Math.min(2, devicePixelRatio || 1),
    );
    [this.game, this.view] = this.make(land, seed, setup);
    this.share();
    canvas.addEventListener('webglcontextlost', () => (this.isLost = true));
    canvas.addEventListener('webglcontextrestored', () => {
      this.isLost = false;
      this.onFound();
    });
  }

  /** The same moment of the same game in a new picture. */
  repaint(): void {
    this.theatre.stop();
    this.view.dispose();
    this.view = this.picture(this.game);
  }

  /** Another land, or the same one fresh. It takes a moment. */
  renew(land: string, seed: number, setup: Setup): void {
    this.theatre.stop();
    this.view.dispose();
    [this.game, this.view] = this.make(land, seed, setup);
    this.words.again();
    this.share();
    this.hands.release();
    this.pace.again();
    this.rumble.stop();
  }

  /** Two of you, or one. */
  private share(): void {
    const contest = contestOf(this.game.world);
    this.hands.isShared = !!contest?.second;
    if (contest) contest.line = this.hands.whoHoldsWhat();
  }

  private make(land: string, seed: number, setup: Setup): [Game, View] {
    const isHome = land === HOME;
    const at = this.home();
    const place = EVERYWHERE.find(({ country }) => country.land.id === land) ?? PLACES[0]!;
    const game = isHome ? new Game(seed, homeCountry(at)) : new Game(seed, place.country, setup);
    this.madeFrom = isHome ? recipe(land, seed, {}) + JSON.stringify(at) : recipe(land, seed, setup);
    this.scenery = () => (isHome ? (this.homely = homeScenery(game, at)) : place.scenery(game));
    return [game, this.picture(game)];
  }

  private picture(game: Game): View {
    this.homely = undefined;
    const view = new View(this.canvas, game.world, this.scenery(), this.quality);
    this.wave = new Wave(view.scene);
    view.add(this.wave);
    return view;
  }

  advance(dt: number, intent: Intent, isDrawn = true): void {
    if (this.isLost) return;
    const { game, view, words, sound, hands, settings, pace, rumble, theatre } = this;
    const scene = theatre.advance(dt);
    const moment: Moment = { t: theatre.t, dt, world: game.world, calm: settings.isCalm };
    const tapped = hands.taken();
    const played = scene?.hands?.(moment);
    const contest = contestOf(game.world);
    const second = contest?.second;
    // In a duel between two nobody shoots.
    const mine = second ? { ...intent, shoot: false, hold: false } : intent;
    if (second) {
      const theirs = hands.second();
      second.intent = { ...theirs, dash: theirs.dash || second.intent.dash };
    }
    if (scene?.holds) pace.wait(dt);
    else pace.advance(game, dt, played ?? mine, played || second ? undefined : tapped);
    const events = game.takeEvents();
    pace.feel(events);
    this.time += dt;
    pace.show(() => {
      view.rig.shaking = settings.shake / 100;
      const undo = scene?.pose?.(moment, events);
      view.rig.film =
        scene?.film?.(moment) ??
        (this.homely
          ? filmAt(game.world, dt, this.time, settings.isCalm)
          : contest
            ? filmCup(game.world, dt, this.time, settings.isCalm)
            : undefined);
      view.greets = scene?.greets?.(moment);
      view.renderer.shadowMap.autoUpdate = !scene?.isWide?.(moment);
      view.update(game.world, events, dt, settings.isCalm);
      undo?.();
      if (isDrawn) view.draw();
      sound.update(game.world, events);
      // At home there is nothing to learn and nothing to count.
      words.update(game.world, this.homely ? [] : events, placeFor(view.rig.lens));
    });
    rumble.strength = settings.rumble / 100;
    rumble.update(game.world, events, dt);
    this.onEvents(events);
  }

  /** The creature's joy, all at once: straight to the ending. */
  hurry(): void {
    const { world } = this.game;
    const before = world.events.splice(0);
    for (let i = 0; i < 1500 && world.phase === 'play' && world.boss.mood === 'freed'; i++)
      this.game.tick(NO_INTENT);
    world.events = [...before, ...world.events.filter(({ type }) => type === 'won')];
    this.pace.again();
  }

  /** Auto, Low or High. */
  ask(picture: Picture): void {
    if (qualityOverride() || !this.quality.ask(picture)) return;
    // Standing still, the game draws nothing by itself, and you want to see what you chose.
    this.view.draw();
  }

  /** One shake as strong as Settings says. */
  shiver(): void {
    this.rumble.strength = this.settings.rumble / 100;
    this.rumble.sample();
  }

  /** What the machine can do, for the next time. */
  remember(): void {
    if (this.settings.picture === 'auto') save('step', String(this.quality.step));
  }

  /** Lets go of every key. */
  release(): void {
    this.hands.release();
    this.rumble.stop();
  }

  /** Draws a new land for the first time, which takes longest, while something is still in front of it. */
  async settle(): Promise<void> {
    await this.view.warm();
    this.advance(0, NO_INTENT);
    this.advance(1 / 60, NO_INTENT);
  }

  /** The picture as it is now, small enough to hold on to. */
  photograph(): string {
    try {
      this.view.draw();
      return this.canvas.toDataURL('image/jpeg', 0.82);
    } catch {
      return '';
    }
  }

  resize(): void {
    this.view.resize();
    this.view.draw();
  }
}

/** The least there is, 0, counts as well. */
const stepOf = (kept: string | null): number | undefined =>
  kept !== null && Number.isInteger(Number(kept)) ? Number(kept) : undefined;

export const recipe = (land: string, seed: number, setup: Setup): string =>
  JSON.stringify([land, seed, setup]);
