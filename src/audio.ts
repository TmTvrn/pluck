// OWNER: Spark. Effects and atmosphere, synthesised. No tunes.
import type { GameEvent, World } from './types.ts';
export class Sound { muted = false; unlock(): void {} suspend(): void {} resume(): void {} toggle(): boolean { this.muted = !this.muted; return this.muted; } update(_w: World, _events: readonly GameEvent[], _dt: number): void {} }
