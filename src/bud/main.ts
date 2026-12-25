// The second creature, by itself: open bud.html.
//   ?qa=1  nothing moves by itself; window.__bud moves it, for tests and pictures.
import { Sound } from '../white/audio/index.ts';
import { SLOWEST, SLOWS, STOPS, pulseRumble } from '../white/index.ts';
import type { Intent, World } from '../white/model/index.ts';
import { NO_INTENT } from '../white/model/index.ts';
import { TICK } from '../white/sim/index.ts';
import { BudGame } from './sim/index.ts';
import { Hands, Words, placeFor, preferences } from '../white/ui/index.ts';
import { View } from '../white/view/index.ts';
import { budParts } from './view/index.ts';

const canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
let game = new BudGame();
let view = new View(canvas, game.world, budParts(game.flower));
const words = new Words(document.querySelector('#ui')!);
const sound = new Sound();
const hands = new Hands();
let unspent = 0;
/** Seconds left of standing still after a heavy blow. */
let stopped = 0;
/** Seconds left of slow motion, and how long it was. */
let slowed = 0;
let slowedFor = 1;
const settings = preferences(
  document.querySelector('#ui')!,
  sound,
  () => hands.release(),
  () => location.reload(),
);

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

hands.onPress = () => {
  sound.unlock();
  if (settings.panel.open) return;
  const { phase, phaseTime } = game.world;
  if (phase === 'title') game.start();
  else if (phase === 'won' && phaseTime > 3) location.reload();
};
hands.onKey = (code) => {
  if (code === 'KeyM') settings.mute();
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
    __bud?: {
      readonly world: World;
      readonly game: BudGame;
      readonly view: View;
      start(seed?: number): void;
      step(seconds: number, player?: Player, isDrawn?: boolean): void;
      read(): Intent;
      draw(): void;
    };
  }
}

function installHook(): void {
  window.__bud = {
    get world() {
      return game.world;
    },
    get game() {
      return game;
    },
    get view() {
      return view;
    },
    start(seed) {
      view.renderer.dispose();
      game = new BudGame(seed);
      view = new View(canvas, game.world, budParts(game.flower));
      game.start();
    },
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
