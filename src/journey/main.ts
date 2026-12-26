// The whole journey, land after land: open white.html.
//   ?land=garden  begins in that land
//   ?qa=1         nothing moves by itself; window.__white moves it, for tests and pictures.
import { Sound } from '../white/audio/index.ts';
import { SLOWEST, SLOWS, STOPS, pulseRumble } from '../white/index.ts';
import type { Intent, World } from '../white/model/index.ts';
import { NO_INTENT } from '../white/model/index.ts';
import { Game, TICK } from '../white/sim/index.ts';
import { COUNTED, Hands, Words, placeFor, preferences, save, saved } from '../white/ui/index.ts';
import { View } from '../white/view/index.ts';
import { PLACES } from './places.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
const asked = new URLSearchParams(location.search);
const indexOf = (id: string | null): number => PLACES.findIndex(({ country }) => country.land.id === id);
/** Which land you are in, and the furthest you have come. */
let here = Math.max(0, indexOf(asked.get('land') ?? saved('reached')));
let game = new Game(undefined, PLACES[here]!.country);
let view = new View(canvas, game.world, PLACES[here]!.scenery(game));
const words = new Words(document.querySelector('#ui')!);
words.next = PLACES[here + 1]?.country.land.name;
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

/** On to the next land: flung there from the middle of this one. */
function travel(): void {
  const next = PLACES[here + 1];
  if (!next) return again();
  here++;
  save('reached', next.country.land.id);
  renew(new Game(undefined, next.country));
  game.launch();
  hands.release();
}

/** The same land fresh, and straight to the shore: no title, no loading. */
function again(): void {
  renew(new Game(undefined, PLACES[here]!.country));
  game.again();
  hands.release();
}

function renew(next: Game): void {
  view.renderer.dispose();
  game = next;
  view = new View(canvas, game.world, PLACES[here]!.scenery(game));
  words.again();
  words.next = PLACES[here + 1]?.country.land.name;
  unspent = stopped = slowed = 0;
}

hands.onPress = () => {
  sound.unlock();
  if (settings.panel.open) return;
  const { phase, phaseTime } = game.world;
  if (phase === 'title') game.launch();
  else if (phase === 'won' && phaseTime > COUNTED) travel();
};
hands.onPad = (button) => {
  if (settings.panel.open) settings.steer(button);
  else if (button === 9 && game.world.phase === 'play') settings.toggle();
  else if (button < 4 || button === 9) hands.onPress();
};
hands.onKey = (code) => {
  if (code === 'KeyM') settings.mute();
  if (code === 'KeyR' && game.world.phase === 'won') again();
  if (code === 'KeyP' || code === 'Escape') settings.toggle();
};
addEventListener('resize', () => {
  view.resize();
  view.draw();
});

if (asked.get('qa') === '1') installHook();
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
      readonly game: Game;
      readonly view: View;
      start(seed?: number, land?: string): void;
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
      return game.world;
    },
    get game() {
      return game;
    },
    get view() {
      return view;
    },
    travel,
    start(seed, land) {
      if (land) here = indexOf(land);
      renew(new Game(seed, PLACES[here]!.country));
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
