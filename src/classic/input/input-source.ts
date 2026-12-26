import type { Vec } from '../../math/index.ts';

export type Device = 'keys' | 'touch' | 'pad';

/** What a tap asks for. It is kept until the simulation has acted on it, so a tap shorter than a frame still counts. */
export type Action = 'field' | 'surge' | 'wear';

/** What a source reports the moment it happens. Where it points, it is asked for. */
export interface InputListener {
  used(device: Device): void;
  tapped(action: Action): void;
  /** Any of the buttons that play the game: they also start it and continue it. */
  pressed(): void;
  /** Any other key, by its KeyboardEvent code. */
  keyed(code: string): void;
}

/** Four arrows, each axis -1, 0 or 1, as a direction no longer than 1. */
export function directionOfArrows(x: number, y: number): Vec {
  const scale = x && y ? Math.SQRT1_2 : 1;
  return { x: x * scale, y: y * scale };
}

export const isPointing = (direction: Vec): boolean => direction.x !== 0 || direction.y !== 0;
