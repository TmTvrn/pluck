// How long the world stands still after a heavy blow, slow-motion curves, and subtle gamepad rumble.
import type { GameEvent } from './model/index.ts';

export const STOPS: Partial<Record<GameEvent['type'], number>> = {
  'arc-burst': 0.032,
  'foe-burst': 0.055,
  'comet-burst': 0.05,
  'ring-gone': 0.07,
  'boss-counter': 0.12,
  'thread-snap': 0.035,
  ram: 0.12,
  hollow: 0.14,
  charm: 0.06,
  seventh: 0.05,
  hurt: 0.085,
  land: 0.03,
  'boss-wound': 0.16,
  'boss-freed': 0.28,
};

/** After the greatest moments time crawls, then eases back: for how long, in seconds. */
export const SLOWS: Partial<Record<GameEvent['type'], number>> = {
  'ring-gone': 0.22,
  'boss-counter': 0.35,
  ram: 0.3,
  hollow: 0.6,
  'boss-wound': 0.68,
  'boss-freed': 1.2,
};
/** How slow it goes. */
export const SLOWEST = 0.25;

/** Brief, non-intrusive gamepad haptic bursts: [durationMs, weak, strong]. */
export const RUMBLE: Partial<Record<GameEvent['type'], readonly [number, number, number]>> = {
  'groove-in': [35, 0.12, 0.05],
  hollow: [220, 0.6, 0.6],
  spring: [150, 0.6, 0.6],
  charged: [40, 0.3, 0],
  charm: [120, 0.6, 0.2],
  seventh: [90, 0.5, 0.3],
  freeze: [50, 0.4, 0],
  near: [30, 0.25, 0],
  jackpot: [240, 0.7, 0.5],
  topple: [220, 0.6, 0.8],
  ram: [160, 0.7, 0.8],
  'thread-snap': [70, 0.45, 0.2],
  unravel: [22, 0.18, 0],
  slingshot: [90, 0.45, 0.3],
  stalk: [75, 0.35, 0.2],
  toss: [90, 0.5, 0.25],
  land: [90, 0.45, 0.45],
  sneeze: [110, 0.55, 0.35],
  throw: [65, 0.3, 0.18],
  'arc-burst': [55, 0.28, 0.15],
  'foe-burst': [80, 0.4, 0.28],
  'boss-counter': [120, 0.6, 0.5],
  hurt: [140, 0.5, 0.65],
  'boss-blast': [180, 0.55, 0.7],
  'boss-wound': [200, 0.7, 0.85],
  'boss-freed': [260, 0.6, 0.8],
};

/** Triggers the strongest matching haptic pulse on a connected gamepad, if supported. */
export function pulseRumble(events: readonly GameEvent[]): void {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
  let best: readonly [number, number, number] | undefined;
  for (const { type } of events) {
    const spec = RUMBLE[type];
    if (spec && (!best || spec[2] > best[2])) best = spec;
  }
  if (!best) return;
  const pad = navigator.getGamepads().find((each) => each?.connected);
  const actuator = pad?.vibrationActuator as
    { playEffect?: (type: string, opts: Record<string, number>) => Promise<unknown> } | undefined;
  if (actuator?.playEffect) {
    void actuator
      .playEffect('dual-rumble', {
        startDelay: 0,
        duration: best[0],
        weakMagnitude: best[1],
        strongMagnitude: best[2],
      })
      .catch(() => {});
  }
}
