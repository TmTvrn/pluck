// OWNER: Spark. Rubber, glass, steel and air. No tunes.
import type { GameEvent, World } from './types.ts';
export class Sound { muted = false; unlock(): void {} suspend(): void {} resume(): void {} toggle(): boolean { this.muted = !this.muted; return this.muted; } update(_w: World, _e: readonly GameEvent[], _dt: number): void {} }
