// OWNER: Papermaker. Shared drawing tools: the frame every painter receives, and how paper is drawn.
import type { Ground } from '../color.ts';
import type { Camera, GameEvent, World } from '../types.ts';
/** Handed to every painter. World-space unless it says otherwise. */
export interface Frame { c: CanvasRenderingContext2D; w: World; cam: Camera; /** Ground colours blended for where the camera is. */ g: Ground; t: number; dt: number; /** Visible world rectangle. */ view: { x0: number; y0: number; x1: number; y1: number }; calm: boolean; px: number; }
export type Painter = { update(f: Frame, events: readonly GameEvent[]): void };
