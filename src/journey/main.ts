// The whole journey, land after land: open white.html.
//   ?land=garden  begins in that land
//   ?qa=1         nothing moves by itself; window.__white moves it, for tests and pictures. Nothing is kept.
//   ?qa=live      plays as always, with window.__white beside it.
import './pages/pages.css';
import { Sound } from '../engine/audio/index.ts';
import type { Intent, World } from '../engine/model/index.ts';
import { NO_INTENT } from '../engine/model/index.ts';
import type { Game, Setup } from '../engine/sim/index.ts';
import { charms } from '../engine/sim/index.ts';
import { Hands, Words } from '../engine/ui/index.ts';
import type { View } from '../engine/view/index.ts';
import { Cover } from './cover.ts';
import { furnish } from './furnish.ts';
import { Journey } from './journey.ts';
import { Pages } from './pages/pages.ts';
import { frameTime } from './pace.ts';
import { FAIRGROUND, PLACES } from './places.ts';
import { Book, anyStore } from './save.ts';
import { Settings } from './settings.ts';
import { Shell, newLuck } from './shell.ts';
import { HOME, Stage } from './stage.ts';

const asked = new URLSearchParams(location.search);
const qa = asked.get('qa');
const LANDS = PLACES.map(({ country }) => country.land.id);
const root = document.querySelector<HTMLElement>('#ui')!;
const cover = new Cover();
const pages = new Pages(root);
const words = new Words(root);
const sound = new Sound();
pages.onTap = (isPress, step) => sound.tap(isPress, step);
const hands = new Hands();
const settings = new Settings(root, sound);
root.addEventListener('input', ({ target }) => target instanceof HTMLInputElement && settings.hear(target));
root.addEventListener('change', ({ target }) => target instanceof HTMLInputElement && settings.hear(target));

const store = qa === '1' ? { getItem: () => null, setItem: () => {} } : anyStore();
const journey = new Journey(
  new Book(
    store,
    LANDS,
    charms().map(({ id }) => id),
  ),
  LANDS,
);
const land = asked.get('land');
if (land && LANDS.includes(land)) journey.visit(land);
else if (land === FAIRGROUND.country.land.id) journey.ride(land, 1 + (Date.now() % 9973));
else if (land === 'cup' || land === 'two') journey.ride(land, 1 + (Date.now() % 9973), land);
else if (journey.canContinue) journey.resume();
// The land behind the first title is the one you begin in, so that nobody waits for it twice.
else journey.offer(newLuck());

const stage = new Stage(
  document.querySelector<HTMLCanvasElement>('#stage')!,
  words,
  sound,
  hands,
  settings,
  // The title stands before home, unless somebody asks for a land.
  qa === '1' || land ? journey.land : HOME,
  Shell.seedOf(journey),
  journey.setup(),
  () => furnish(journey),
);
const shell = new Shell(root, stage, journey, pages, cover, settings, (isQuiet) => {
  if (sound.isMuted !== isQuiet) sound.toggle();
});
shell.tells = qa !== '1' || asked.has('story');
// Three rising taps: it rolls in and knocks against the others.
shell.onMarble = () => [0, 90, 210].forEach((wait, i) => setTimeout(() => sound.tap(true, 3 + i * 2), wait));
stage.onFound = () => void shell.found();
words.judge = (result) => shell.judge(result);
stage.onEvents = (events) => shell.watch(events);

const pause = document.createElement('button');
pause.className = 'pause';
pause.ariaLabel = 'Pause';
pause.onclick = () => shell.pause();
root.append(pause);

hands.onPress = () => {
  sound.unlock();
  if (shell.pressed()) return;
  // Anywhere on the picture will do for what you most likely want.
  if (pages.open && !pages.open.name.includes('sheet')) pages.press(pages.find('.main') ?? undefined);
};
hands.onPad = (button) => {
  sound.unlock();
  pages.legend();
  if (shell.pressed()) return;
  if (pages.open) pages.pad(button);
  else if (button === 9) shell.pause();
};
hands.onKey = (code) => {
  if (code === 'KeyM') return settings.mute();
  // The arrows are held down all the time: they end nothing.
  if (!code.startsWith('Arrow') && !'WASD'.includes(code.at(-1)!) && shell.pressed()) return;
  if (code === 'KeyP' || code === 'Escape') shell.pause();
};
addEventListener('keydown', () => sound.unlock(), true);
addEventListener('pointerdown', () => sound.unlock(), true);
addEventListener('resize', () => stage.resize());
addEventListener('pagehide', () => {
  shell.leave();
  stage.remember();
});
settings.onPicture = (picture) => stage.ask(picture);
settings.onRumble = () => stage.shiver();
addEventListener('gamepaddisconnected', () => {
  if (document.body.classList.contains('pad')) wantsPause = true;
});
addEventListener('gamepadconnected', () => (wantsPause = false));
addEventListener('blur', () => (wantsPause = true));
addEventListener('focus', () => (wantsPause = false));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) wantsPause = true;
});

/** Asked for while nothing could be paused, in the air for one: it is, as soon as it can be. */
let wantsPause = false;

if (qa !== null) installHook();
if (qa === '1') {
  stage.advance(0, NO_INTENT);
  document.querySelector('#cover')!.classList.replace('on', 'gone');
} else {
  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const dt = frameTime((now - last) / 1000);
    last = now;
    // Where a page is open already there is nothing left to stop, now or later.
    if (wantsPause && (pages.open || shell.pause())) wantsPause = false;
    const intent = hands.read();
    // What was pressed for the page is not for the game behind it.
    if (pages.open) hands.taken();
    if (!shell.isPaused && !shell.isBusy) stage.advance(dt, pages.open ? NO_INTENT : intent);
  };
  void shell.open().then(() => {
    last = performance.now();
    requestAnimationFrame(frame);
  });
}
if (qa === '1') shell.title();

type Player = Partial<Intent> | ((world: World) => Partial<Intent>);
declare global {
  interface Window {
    __white?: {
      readonly world: World;
      readonly game: Game;
      readonly view: View;
      readonly shell: Shell;
      start(seed?: number, land?: string, setup?: Setup): void;
      travel(): void;
      launch(): void;
      again(): void;
      step(seconds: number, player?: Player, isDrawn?: boolean): void;
      read(): Intent;
      draw(): void;
    };
  }
}

function installHook(): void {
  window.__white = {
    get world() {
      return stage.game.world;
    },
    get game() {
      return stage.game;
    },
    get view() {
      return stage.view;
    },
    shell,
    travel() {
      journey.goOn();
      stage.renew(journey.land, Shell.seedOf(journey), journey.setup());
      stage.game.launch();
      shell.greet();
      pages.close();
    },
    start(seed = 7, land = stage.game.country.land.id, setup = {}) {
      journey.offer(1);
      journey.run.at = Math.max(0, LANDS.indexOf(land));
      stage.renew(land, seed, setup);
      stage.game.start();
      pages.close();
    },
    launch() {
      stage.game.launch();
      shell.greet();
      pages.close();
    },
    again() {
      journey.again();
      stage.renew(journey.land, Shell.seedOf(journey), journey.setup());
      stage.game.again();
      pages.close();
    },
    step(seconds, player = {}, isDrawn = false) {
      for (let t = 0; t < seconds; t += 1 / 60) {
        const intent = typeof player === 'function' ? player(stage.game.world) : player;
        stage.advance(1 / 60, { ...NO_INTENT, ...intent }, isDrawn);
      }
    },
    read: () => hands.read(),
    draw: () => stage.view.draw(),
  };
}
