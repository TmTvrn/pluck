// One land at a time, moving: its game, its picture, its sound and its words. What to play next is decided elsewhere.
import type { Sound } from '../white/audio/index.ts';
import { Rumble } from '../white/index.ts';
import type { GameEvent, Intent } from '../white/model/index.ts';
import { NO_INTENT } from '../white/model/index.ts';
import type { Setup } from '../white/sim/index.ts';
import { Game } from '../white/sim/index.ts';
import type { Hands, Words } from '../white/ui/index.ts';
import { placeFor } from '../white/ui/index.ts';
import { AdaptiveQuality, View, qualityOverride } from '../white/view/index.ts';
import type { Picture } from '../white/view/index.ts';
import { save, saved } from '../white/ui/index.ts';
import { Pace } from './pace.ts';
import { EVERYWHERE, PLACES } from './places.ts';
import type { Settings } from './settings.ts';
import type { Moment } from './story/theatre.ts';
import { Theatre } from './story/theatre.ts';
import { Wave } from './story/wave.ts';

export class Stage {
  game: Game;
  view: View;
  /** What the game here was made from, so that the same is never made twice. */
  madeFrom = '';
  /** What it shows you now and then. */
  readonly theatre = new Theatre();
  /** The colour on its way over the land, when the creature is free. */
  wave!: Wave;
  onEvents: (events: readonly GameEvent[]) => void = () => {};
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
  ) {
    [this.canvas, this.words, this.sound, this.hands, this.settings] = [
      canvas,
      words,
      sound,
      hands,
      settings,
    ];
    this.quality = new AdaptiveQuality(
      qualityOverride() ?? settings.picture,
      Number(saved('step') ?? NaN) || undefined,
      Math.min(2, devicePixelRatio || 1),
    );
    [this.game, this.view] = this.make(land, seed, setup);
  }

  /** Another land, or the same one fresh. It takes a moment. */
  renew(land: string, seed: number, setup: Setup): void {
    this.theatre.stop();
    this.view.dispose();
    [this.game, this.view] = this.make(land, seed, setup);
    this.words.again();
    this.hands.release();
    this.pace.again();
    this.rumble.stop();
  }

  private make(land: string, seed: number, setup: Setup): [Game, View] {
    const place = EVERYWHERE.find(({ country }) => country.land.id === land) ?? PLACES[0]!;
    const game = new Game(seed, place.country, setup);
    this.madeFrom = recipe(land, seed, setup);
    const view = new View(this.canvas, game.world, place.scenery(game), this.quality);
    this.wave = new Wave(view.scene);
    view.add(this.wave);
    return [game, view];
  }

  advance(dt: number, intent: Intent, isDrawn = true): void {
    const { game, view, words, sound, hands, settings, pace, rumble, theatre } = this;
    const scene = theatre.advance(dt);
    const moment: Moment = { t: theatre.t, dt, world: game.world, calm: settings.isCalm };
    const tapped = hands.taken();
    const played = scene?.hands?.(moment);
    if (scene?.holds) pace.wait(dt);
    else pace.advance(game, dt, played ?? intent, played ? undefined : tapped);
    const events = game.takeEvents();
    pace.feel(events);
    pace.show(() => {
      view.rig.shaking = settings.shake / 100;
      const undo = scene?.pose?.(moment, events);
      view.rig.film = scene?.film?.(moment);
      view.greets = scene?.greets?.(moment);
      view.update(game.world, events, dt, settings.isCalm);
      undo?.();
      if (isDrawn) view.draw();
      sound.update(game.world, events);
      words.update(game.world, events, placeFor(view.rig.lens));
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
    if (!qualityOverride()) this.quality.ask(picture);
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

export const recipe = (land: string, seed: number, setup: Setup): string =>
  JSON.stringify([land, seed, setup]);
