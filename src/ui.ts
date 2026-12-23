// OWNER: Cartographer. Everything in the DOM: title, dialogue with portraits, lights, held powers, eye health, map, pause, hints, ending.
import type { GameEvent, World } from './types.ts';
import type { Input } from './input.ts';
export class Ui {
  constructor(_root: HTMLElement, _input: Input) {}
  update(_w: World, _events: readonly GameEvent[], _dt: number): void {}
  title(_hasSave: boolean): void {}
  paused(_on: boolean): void {}
  /** Which title choice X would confirm. */
  get choice(): 'new' | 'continue' { return 'new'; }
  key(_code: string, _w: World): void {}
}
