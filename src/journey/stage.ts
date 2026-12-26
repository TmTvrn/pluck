// One land at a time, moving: its game, its picture, its sound and its words. What to play next is decided elsewhere.
import type { Sound } from '../white/audio/index.ts';
import { SLOWEST, SLOWS, STOPS, pulseRumble } from '../white/index.ts';
import type { GameEvent, Intent } from '../white/model/index.ts';
import { NO_INTENT } from '../white/model/index.ts';
import type { Setup } from '../white/sim/index.ts';
import { Game, TICK } from '../white/sim/index.ts';
import type { Hands, Words } from '../white/ui/index.ts';
import { placeFor } from '../white/ui/index.ts';
import { View } from '../white/view/index.ts';
import type { HomeSetup } from './furnish.ts';
import { homeCountry } from './home/index.ts';
import type { HomeScenery } from './home/view/index.ts';
import { filmAt, homeScenery } from './home/view/index.ts';
import { PLACES } from './places.ts';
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
  private time = 0;
  onEvents: (events: readonly GameEvent[]) => void = () => {};
  private unspent = 0;
  /** Seconds left of standing still after a heavy blow. */
  private stopped = 0;
  /** Seconds left of slow motion, and how long it was. */
  private slowed = 0;
  private slowedFor = 1;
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
    [this.game, this.view] = this.make(land, seed, setup);
  }

  /** Another land, or the same one fresh. It takes a moment. */
  renew(land: string, seed: number, setup: Setup): void {
    this.theatre.stop();
    this.view.dispose();
    [this.game, this.view] = this.make(land, seed, setup);
    this.words.again();
    this.hands.release();
    this.unspent = this.stopped = this.slowed = 0;
  }

  private make(land: string, seed: number, setup: Setup): [Game, View] {
    const isHome = land === HOME;
    const at = this.home();
    const place = PLACES.find(({ country }) => country.land.id === land) ?? PLACES[0]!;
    const game = isHome ? new Game(seed, homeCountry(at)) : new Game(seed, place.country, setup);
    this.madeFrom = isHome ? recipe(land, seed, {}) + JSON.stringify(at) : recipe(land, seed, setup);
    this.homely = isHome ? homeScenery(game, at) : undefined;
    const view = new View(this.canvas, game.world, this.homely ?? place.scenery(game));
    this.wave = new Wave(view.scene);
    view.add(this.wave);
    return [game, view];
  }

  advance(dt: number, intent: Intent, isDrawn = true): void {
    const { game, view, words, sound, hands, settings, theatre } = this;
    const scene = theatre.advance(dt);
    const moment: Moment = { t: theatre.t, dt, world: game.world, calm: settings.isCalm };
    this.stopped -= dt;
    this.slowed = Math.max(0, this.slowed - dt);
    const pace = SLOWEST + (1 - SLOWEST) * (1 - this.slowed / this.slowedFor) ** 2;
    if (this.stopped <= 0 && !scene?.holds) this.unspent += dt * pace;
    let next = scene?.hands?.(moment) ?? intent;
    while (this.unspent >= TICK) {
      game.tick(next);
      this.unspent -= TICK;
      hands.spent();
      if (next.dash) next = { ...next, dash: false };
    }
    const events = game.takeEvents();
    for (const { type } of events) {
      this.stopped = Math.max(this.stopped, STOPS[type] ?? 0);
      if ((SLOWS[type] ?? 0) > this.slowed) this.slowed = this.slowedFor = SLOWS[type]!;
    }
    view.rig.shaking = settings.shake / 100;
    const undo = scene?.pose?.(moment, events);
    this.time += dt;
    view.rig.film =
      scene?.film?.(moment) ?? (this.homely ? filmAt(game.world, dt, this.time, settings.isCalm) : undefined);
    view.greets = scene?.greets?.(moment);
    view.renderer.shadowMap.autoUpdate = !scene?.isWide?.(moment);
    view.update(game.world, events, dt, settings.isCalm);
    undo?.();
    if (isDrawn) view.draw();
    sound.update(game.world, events);
    pulseRumble(events);
    // At home there is nothing to learn and nothing to count.
    words.update(game.world, this.homely ? [] : events, placeFor(view.rig.lens));
    this.onEvents(events);
  }

  /** The creature's joy, all at once: straight to the ending. */
  hurry(): void {
    const { world } = this.game;
    const before = world.events.splice(0);
    for (let i = 0; i < 1500 && world.phase === 'play' && world.boss.mood === 'freed'; i++)
      this.game.tick(NO_INTENT);
    world.events = [...before, ...world.events.filter(({ type }) => type === 'won')];
    this.stopped = this.slowed = 0;
  }

  /** Lets go of every key. */
  release(): void {
    this.hands.release();
  }

  /** Draws a new land for the first time, which takes longest, while something is still in front of it. */
  settle(): void {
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

export const recipe = (land: string, seed: number, setup: Setup): string =>
  JSON.stringify([land, seed, setup]);
