// OWNER: Guide. The few words and numbers that sit over the picture.
import type { GameEvent, World } from './types.ts';
import type { Input } from './input.ts';
export class Ui { constructor(_root: HTMLElement, _input: Input) {} update(_w: World, _e: readonly GameEvent[], _dt: number, _project: (x: number, y: number, h: number) => { x: number; y: number }): void {} title(_hasSave: boolean): void {} paused(_on: boolean): void {} get choice(): 'new' | 'continue' { return 'new'; } key(_code: string, _w: World): void {} }
