import type { Camera, Intent, World } from '../model/index.ts';
import { NO_INTENT } from '../sim/game.ts';
import type { Progress } from '../sim/world/index.ts';
import type { GameUi } from '../ui/index.ts';
import type { View } from '../view/view.ts';
import type { App } from './app.ts';

const STEP = 1 / 60;
const FRESH_START: Progress = { freed: [], score: 0 };

type Hands = Partial<Intent> | ((world: World) => Partial<Intent>);

/** Deterministic control for tests and captures: nothing moves unless it is told to. */
export interface TestHook {
  readonly world: World;
  readonly camera: Camera;
  readonly view: View;
  readonly ui: GameUi;
  load(progress?: Progress): void;
  /** Plays on for some seconds. Without drawing it is much faster in software. */
  step(seconds: number, hands?: Hands, isDrawn?: boolean): void;
  draw(): void;
}

declare global {
  interface Window {
    __pluck?: TestHook;
  }
}

export function installTestHook(app: App): void {
  window.__pluck = {
    get world() {
      return app.game.world;
    },
    get camera() {
      return app.camera;
    },
    view: app.view,
    ui: app.ui,
    load(progress = FRESH_START) {
      app.load(progress);
      app.game.start();
    },
    step(seconds, hands = {}, isDrawn = true) {
      for (let elapsed = 0; elapsed < seconds; elapsed += STEP) {
        const intent = typeof hands === 'function' ? hands(app.game.world) : hands;
        app.advance(STEP, { ...NO_INTENT, ...intent }, isDrawn);
      }
    },
    draw: () => app.draw(),
  };
}
