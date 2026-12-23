import './ui/style.css';
import { Sound } from './audio/index.ts';
import { makeCamera, updateCamera } from './camera/index.ts';
import { Input } from './input/index.ts';
import type { Intent } from './model/index.ts';
import { Game, NO_INTENT, TICK } from './sim/game.ts';
import type { Progress } from './sim/world/index.ts';
import { progressOf } from './sim/world/index.ts';
import { GameUi } from './ui/index.ts';
import { View } from './view/view.ts';
const $ = <T extends HTMLElement>(q: string): T => {
  const e = document.querySelector<T>(q);
  if (!e) throw new Error(`Missing ${q}`);
  return e;
};
const qa = new URLSearchParams(location.search).get('qa') === '1';
const stage = $<HTMLCanvasElement>('#stage');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const KEY = 'unstill';
const load = (): Progress | undefined => {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Progress | null;
    return p && Array.isArray(p.freed) ? p : undefined;
  } catch {
    return undefined;
  }
};
const store = (): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(progressOf(game.world)));
  } catch {
    /* private mode */
  }
};
let game: Game;
let cam: ReturnType<typeof makeCamera>;
let paused = false;
let bank = 0;
let last = performance.now();
const input = new Input(stage);
const sound = new Sound();
const view = new View(stage);
const ui = new GameUi($('#ui'), input);
function fresh(p?: Progress): void {
  game = new Game(p);
  cam = makeCamera(game.world);
  view.reset(game.world);
}
function pause(on: boolean): void {
  if (qa || on === paused || (on && game.world.phase === 'title')) return;
  paused = on;
  input.clear();
  ui.paused(on);
  if (on) sound.suspend();
  else sound.resume();
}
input.onPress = () => {
  sound.unlock();
  if (paused) pause(false);
  else if (game.world.phase === 'title') {
    fresh(ui.choice === 'continue' ? load() : undefined);
    game.start();
    input.spent();
  } else if (game.world.phase === 'ending' && game.world.phaseTime > 12) {
    fresh(load());
    ui.title(Boolean(load()));
  }
};
input.onKey = (code) => {
  sound.unlock();
  if (code === 'KeyM') sound.toggle();
  else if (code === 'KeyP' || code === 'Escape') pause(!paused);
  else ui.key(code, game.world);
};
addEventListener('blur', () => pause(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause(true);
});
function advance(dt: number, intent: Intent, show = true): void {
  view.calm = calm.matches;
  bank += dt * view.effects.pace(dt, view.calm);
  let ran = false; // a hit stop runs no ticks and must not swallow a press
  while (bank >= TICK) {
    game.tick(intent);
    bank -= TICK;
    ran = true;
    if (intent.surge || intent.wear) intent = { ...intent, surge: false, wear: false };
  }
  if (ran && !qa) input.spent();
  const e = game.takeEvents();
  if (e.some((event) => event.type === 'freed' || event.type === 'latch' || event.type === 'bank-cleared'))
    store();
  updateCamera(cam, game.world, e, dt, view.stage.aspect, view.calm);
  if (show) view.draw(game.world, cam, e, dt);
  sound.update(game.world, e, dt);
  ui.update(game.world, e, dt, view.project);
}
function frame(now: number): void {
  requestAnimationFrame(frame);
  const real = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.1, real);
  last = now;
  if (qa) return;
  const intent = input.read();
  if (paused) {
    input.spent();
    return;
  }
  view.stage.adaptQuality(real);
  advance(dt, intent);
}
addEventListener('resize', () => {
  view.resize();
  view.draw(game.world, cam, [], 0);
});
view.resize();
fresh(load());
ui.title(Boolean(load()));
requestAnimationFrame(frame);
// Deterministic control for tests and captures. show=false steps without drawing, which is much faster in software.
if (qa)
  Object.assign(window, {
    __un: {
      get world() {
        return game.world;
      },
      get camera() {
        return cam;
      },
      view,
      ui,
      load(p: Progress = { freed: [], score: 0 }): void {
        fresh(p);
        game.start();
      },
      step(
        seconds: number,
        i: Partial<Intent> | ((w: Game['world']) => Partial<Intent>) = {},
        show = true,
      ): void {
        for (let t = 0; t < seconds; t += 1 / 60)
          advance(1 / 60, { ...NO_INTENT, ...(typeof i === 'function' ? i(game.world) : i) }, show);
      },
      draw(): void {
        view.draw(game.world, cam, [], 0);
      },
    },
  });
