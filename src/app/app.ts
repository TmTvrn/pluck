// Wires the game together: the clock, pausing, and the way from the title to the ending and back.
import { Sound } from '../audio/index.ts';
import { makeCamera, updateCamera } from '../camera/index.ts';
import { Input } from '../input/index.ts';
import type { Camera, GameEvent, Intent } from '../model/index.ts';
import { Game, TICK } from '../sim/game.ts';
import type { Progress } from '../sim/world/index.ts';
import { progressOf } from '../sim/world/index.ts';
import { ENDING_CARD_AFTER, GameUi } from '../ui/index.ts';
import { View } from '../view/view.ts';
import { readSave, writeSave } from './save-file.ts';

/** The longest frame the game tries to keep up with, in seconds. Beyond this it slows down instead. */
const LONGEST_FRAME = 0.1;

/** Moments worth coming back to. */
const SAVED_AFTER: ReadonlySet<GameEvent['type']> = new Set(['freed', 'latch', 'bank-cleared']);

export class App {
  // Both belong to the current game, and are replaced together by load().
  game!: Game;
  camera!: Camera;
  readonly view: View;
  readonly ui: GameUi;
  private readonly input: Input;
  private readonly sound = new Sound();
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private isRunning = false;
  private isPaused = false;
  private lastFrameAt = 0;
  /** Seconds that have passed but are not yet simulated: always less than a tick. */
  private unspentTime = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.input = new Input(canvas);
    this.view = new View(canvas);
    this.ui = new GameUi(uiRoot, this.input);
    this.listen();
    this.view.resize();
    this.openTitle();
  }

  /** Lets the game run by itself. Without this it stands still until advance() is called. */
  run(): void {
    this.isRunning = true;
    this.lastFrameAt = performance.now();
    requestAnimationFrame(this.frame);
  }

  /** Sets up a world, from saved progress if there is any. */
  load(progress?: Progress): void {
    this.game = new Game(progress);
    this.camera = makeCamera(this.game.world);
    this.view.reset(this.game.world);
  }

  /** Moves everything on by `dt` seconds. */
  advance(dt: number, intent: Intent, isDrawn = true): void {
    const { game, camera, view } = this;
    view.calm = this.calm.matches;
    this.simulate(dt * view.effects.pace(dt, view.calm), intent);
    const events = game.takeEvents();
    if (events.some((event) => SAVED_AFTER.has(event.type))) writeSave(progressOf(game.world));
    updateCamera(camera, game.world, events, dt, view.stage.aspect, view.calm);
    if (isDrawn) view.draw(game.world, camera, events, dt);
    this.sound.update(game.world, events, dt);
    this.ui.update(game.world, events, dt, view.project);
  }

  /** Draws the world as it stands. */
  draw(): void {
    this.view.draw(this.game.world, this.camera, [], 0);
  }

  private listen(): void {
    this.input.onPress = () => this.press();
    this.input.onKey = (code) => this.pressOther(code);
    addEventListener('blur', () => this.setPaused(true));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.setPaused(true);
    });
    addEventListener('resize', () => {
      this.view.resize();
      this.draw();
    });
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const elapsed = Math.max(0, (now - this.lastFrameAt) / 1000);
    this.lastFrameAt = now;
    // Read even while paused: a gamepad is only heard when it is asked.
    const intent = this.input.read();
    if (this.isPaused) {
      this.input.spent();
      return;
    }
    this.view.stage.adaptQuality(elapsed);
    this.advance(Math.min(LONGEST_FRAME, elapsed), intent);
  };

  private simulate(seconds: number, intent: Intent): void {
    this.unspentTime += seconds;
    // A hit stop runs no ticks, and must not swallow a press.
    if (this.unspentTime < TICK) return;
    while (this.unspentTime >= TICK) {
      this.game.tick(intent);
      this.unspentTime -= TICK;
      if (intent.surge || intent.wear) intent = { ...intent, surge: false, wear: false };
    }
    this.input.spent();
  }

  /** Any key, button or touch that acts: it goes on from wherever the player is. */
  private press(): void {
    this.sound.unlock();
    const { phase, phaseTime } = this.game.world;
    if (this.isPaused) this.setPaused(false);
    else if (phase === 'title') this.startGame();
    else if (phase === 'ending' && phaseTime > ENDING_CARD_AFTER) this.openTitle();
  }

  private pressOther(code: string): void {
    this.sound.unlock();
    if (code === 'KeyM') this.sound.toggle();
    else if (code === 'KeyP' || code === 'Escape') this.setPaused(!this.isPaused);
    else this.ui.key(code, this.game.world);
  }

  private openTitle(): void {
    const save = readSave();
    this.load(save);
    this.ui.title(save !== undefined);
  }

  private startGame(): void {
    this.load(this.ui.choice === 'continue' ? readSave() : undefined);
    this.game.start();
    this.input.spent();
  }

  private setPaused(isPaused: boolean): void {
    if (!this.isRunning || isPaused === this.isPaused) return;
    if (isPaused && this.game.world.phase === 'title') return;
    this.isPaused = isPaused;
    this.input.clear();
    this.ui.paused(isPaused);
    if (isPaused) this.sound.suspend();
    else this.sound.resume();
  }
}
