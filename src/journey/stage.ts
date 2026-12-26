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
import { PLACES } from './places.ts';
import type { Settings } from './settings.ts';

export class Stage {
  game: Game;
  view: View;
  /** What the game here was made from, so that the same is never made twice. */
  madeFrom = '';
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
      stepOf(saved('step')),
      Math.min(2, devicePixelRatio || 1),
    );
    [this.game, this.view] = this.make(land, seed, setup);
    canvas.addEventListener('webglcontextlost', () => (this.isLost = true));
    canvas.addEventListener('webglcontextrestored', () => {
      this.isLost = false;
      this.onFound();
    });
  }

  /** The same moment of the same game in a new picture. */
  repaint(): void {
    this.view.dispose();
    this.view = this.picture(this.game);
  }

  /** Another land, or the same one fresh. It takes a moment. */
  renew(land: string, seed: number, setup: Setup): void {
    this.view.dispose();
    [this.game, this.view] = this.make(land, seed, setup);
    this.words.again();
    this.hands.release();
    this.pace.again();
    this.rumble.stop();
  }

  private make(land: string, seed: number, setup: Setup): [Game, View] {
    const place = PLACES.find(({ country }) => country.land.id === land) ?? PLACES[0]!;
    const game = new Game(seed, place.country, setup);
    this.madeFrom = recipe(land, seed, setup);
    return [game, this.picture(game)];
  }

  private picture(game: Game): View {
    const place = PLACES.find(({ country }) => country === game.country)!;
    return new View(this.canvas, game.world, place.scenery(game), this.quality);
  }

  advance(dt: number, intent: Intent, isDrawn = true): void {
    if (this.isLost) return;
    const { game, view, words, sound, hands, settings, pace, rumble } = this;
    pace.advance(game, dt, intent, hands.taken());
    const events = game.takeEvents();
    pace.feel(events);
    pace.show(() => {
      view.rig.shaking = settings.shake / 100;
      view.update(game.world, events, dt, settings.isCalm);
      if (isDrawn) view.draw();
      sound.update(game.world, events);
      words.update(game.world, events, placeFor(view.rig.lens));
    });
    rumble.strength = settings.rumble / 100;
    rumble.update(game.world, events, dt);
    this.onEvents(events);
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
