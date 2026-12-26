// window.__white: moves the game by hand, for tests and pictures. Only there with ?qa in the address.
import type { Intent, World } from '../engine/model/index.ts';
import { NO_INTENT } from '../engine/model/index.ts';
import type { Game, Setup } from '../engine/sim/index.ts';
import type { Hands } from '../engine/ui/index.ts';
import type { View } from '../engine/view/index.ts';
import type { Shell } from './shell.ts';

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

export function installHook(shell: Shell, hands: Hands): void {
  const { stage, journey, pages } = shell;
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
      stage.renew(journey.land, journey.seed, journey.setup());
      stage.game.launch();
      shell.greet();
      pages.close();
    },
    start(seed = 7, land = stage.game.country.land.id, setup = {}) {
      journey.offer(1);
      journey.run.at = Math.max(0, journey.lands.indexOf(land));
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
      stage.renew(journey.land, journey.seed, journey.setup());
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
