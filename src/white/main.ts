// The first land, by itself: open white.html.
//   ?qa=1  nothing moves by itself; window.__white moves it, for tests and pictures.
import { Sound } from './audio/index.ts';
import { SLOWEST, SLOWS, STOPS, pulseRumble } from './feel.ts';
import type { Intent, World } from './model/index.ts';
import { NO_INTENT } from './model/index.ts';
import { Game, TICK } from './sim/index.ts';
import { COUNTED, Hands, Words, placeFor, preferences } from './ui/index.ts';
import { View } from './view/index.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
let game = new Game();
let view = new View(canvas, game.world);
const words = new Words(document.querySelector('#ui')!);
const sound = new Sound();
const hands = new Hands();
let unspent = 0;
/** Seconds left of standing still after a heavy blow. */
let stopped = 0;
/** Seconds left of slow motion, and how long it was. */
let slowed = 0;
let slowedFor = 1;
const settings = preferences(document.querySelector('#ui')!, sound, () => hands.release(), again);

function advance(dt: number, intent: Intent, isDrawn = true): void {
  stopped -= dt;
  slowed = Math.max(0, slowed - dt);
  const pace = SLOWEST + (1 - SLOWEST) * (1 - slowed / slowedFor) ** 2;
  if (stopped <= 0) unspent += dt * pace;
  let next = intent;
  while (unspent >= TICK) {
    game.tick(next);
    unspent -= TICK;
    hands.spent();
    if (next.dash) next = { ...next, dash: false };
  }
  const events = game.takeEvents();
  for (const { type } of events) {
    stopped = Math.max(stopped, STOPS[type] ?? 0);
    if ((SLOWS[type] ?? 0) > slowed) slowed = slowedFor = SLOWS[type]!;
  }
  view.update(game.world, events, dt, settings.calm.checked);
  if (isDrawn) view.draw();
  sound.update(game.world, events);
  pulseRumble(events);
  words.update(game.world, events, placeFor(view.rig.lens));
}

/** A fresh land, and straight to the shore: no title, no loading. */
function again(): void {
  renew(new Game());
  game.again();
  hands.release();
}

function renew(next: Game): void {
  view.renderer.dispose();
  game = next;
  view = new View(canvas, game.world);
  words.again();
  unspent = stopped = slowed = 0;
}

hands.onPress = () => {
  sound.unlock();
  if (settings.panel.open) return;
  const { phase, phaseTime } = game.world;
  if (phase === 'title') game.launch();
  else if (phase === 'won' && phaseTime > COUNTED) again();
};
hands.onPad = (button) => {
  if (settings.panel.open) settings.steer(button);
  else if (button === 9 && game.world.phase === 'play') settings.toggle();
  else if (button < 4 || button === 9) hands.onPress();
};
hands.onKey = (code) => {
  if (code === 'KeyM') settings.mute();
  if (code === 'KeyR' && game.world.phase === 'won') hands.onPress();
  if (code === 'KeyP' || code === 'Escape') settings.toggle();
};
addEventListener('resize', () => {
  view.resize();
  view.draw();
});

if (new URLSearchParams(location.search).get('qa') === '1') installHook();
else {
  let last = performance.now();
  const frame = (now: number): void => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const intent = hands.read();
    if (!settings.panel.open) advance(dt, intent);
  };
  requestAnimationFrame(frame);
}

type Player = Partial<Intent> | ((world: World) => Partial<Intent>);
declare global {
  interface Window {
    __white?: {
      readonly world: World;
      readonly view: View;
      start(seed?: number): void;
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
      return game.world;
    },
    get view() {
      return view;
    },
    start(seed) {
      renew(new Game(seed));
      game.start();
    },
    launch: () => game.launch(),
    again,
    step(seconds, player = {}, isDrawn = false) {
      for (let t = 0; t < seconds; t += 1 / 60) {
        const intent = typeof player === 'function' ? player(game.world) : player;
        advance(1 / 60, { ...NO_INTENT, ...intent }, isDrawn);
      }
    },
    read: () => hands.read(),
    draw: () => view.draw(),
  };
  advance(0, NO_INTENT);
}
