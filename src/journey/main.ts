// The whole journey, land after land: open white.html.
//   ?land=garden  begins in that land
//   ?qa=1         nothing moves by itself; window.__white moves it, for tests and pictures. Nothing is kept.
//   ?qa=live      plays as always, with window.__white beside it.
import './shell.css';
import { Sound } from '../engine/audio/index.ts';
import { NO_INTENT } from '../engine/model/index.ts';
import { Hands, Words } from '../engine/ui/index.ts';
import { Cover } from './cover.ts';
import { CHARMS, furnish } from './furnish.ts';
import { installHook } from './hook.ts';
import { Journey, newLuck } from './journey.ts';
import { Pages } from './pages/pages.ts';
import { frameTime } from './pace.ts';
import { FAIRGROUND, PLACES } from './places.ts';
import { Book, anyStore } from './save.ts';
import { Settings } from './settings.ts';
import { Shell } from './shell.ts';
import { HOME, Stage } from './stage.ts';

const asked = new URLSearchParams(location.search);
const qa = asked.get('qa');
const LANDS = PLACES.map(({ country }) => country.land.id);
const root = document.querySelector<HTMLElement>('#ui')!;
const cover = new Cover();
const sound = new Sound();
// Before the pages listen: they keep their keys to themselves.
addEventListener('keydown', () => sound.unlock(), true);
addEventListener('pointerdown', () => sound.unlock(), true);
const pages = new Pages(root);
const words = new Words(root);
pages.onTap = (isPress, step) => sound.tap(isPress, step);
const hands = new Hands();
const settings = new Settings(root, sound);
root.addEventListener('input', ({ target }) => target instanceof HTMLInputElement && settings.hear(target));
root.addEventListener('change', ({ target }) => target instanceof HTMLInputElement && settings.hear(target));

const store = qa === '1' ? { getItem: () => null, setItem: () => {} } : anyStore();
const journey = new Journey(new Book(store, LANDS, CHARMS), LANDS);
const land = asked.get('land');
if (land && LANDS.includes(land)) journey.visit(land);
else if (land === FAIRGROUND.country.land.id) journey.ride(land, newLuck());
else if (land === 'cup' || land === 'two') journey.ride(land, newLuck(), land);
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
  journey.seed,
  journey.setup(),
  () => furnish(journey),
);
const shell = new Shell(root, stage, journey, pages, cover, settings, (isQuiet) => {
  if (sound.isMuted !== isQuiet) sound.toggle();
});
shell.tells = qa !== '1' || asked.has('story');
// Three rising taps: it rolls in and knocks against the others.
shell.marbles.onRoll = () =>
  [0, 90, 210].forEach((wait, i) => setTimeout(() => sound.tap(true, 3 + i * 2), wait));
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
  sound.rest(document.hidden);
});

/** Asked for while nothing could be paused, in the air for one: it is, as soon as it can be. */
let wantsPause = false;

if (qa !== null) installHook(shell, hands);
if (qa === '1') {
  stage.advance(0, NO_INTENT);
  document.querySelector('#cover')!.classList.replace('on', 'gone');
} else {
  // While the first land is made the card is busy and this is not: most sounds are ready before anything can be pressed.
  const baking = setInterval(() => sound.prepare(8), 16);
  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const dt = frameTime((now - last) / 1000);
    last = now;
    // Where a page is open already there is nothing left to stop, now or later.
    if (wantsPause && (pages.open || shell.pause())) wantsPause = false;
    // The rest a little at a time, sooner while you read a page than while you play.
    sound.prepare(pages.open ? 3 : 1);
    const intent = hands.read();
    // What was pressed for the page is not for the game behind it.
    if (pages.open) hands.taken();
    if (!shell.isPaused && !shell.isBusy) stage.advance(dt, pages.open ? NO_INTENT : intent);
  };
  void shell.open().then(() => {
    clearInterval(baking);
    last = performance.now();
    requestAnimationFrame(frame);
  });
}
if (qa === '1') shell.title();
