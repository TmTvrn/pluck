// Spin is life, strength and score multiplier in one.
import { clamp } from '../../../math/index.ts';
import type { Top, World } from '../../model/index.ts';
import { privateNotes } from '../../model/index.ts';
import { motionOf } from './motion-notes.ts';
import { makeNoise } from './noise.ts';

export const SPIN = {
  start: 0.6,
  /** Above this it sings; below `hush` it stops. */
  sing: 0.8,
  hush: 0.75,
  /** It never falls by itself below this. */
  rest: 0.35,
  /** Lost per second at full spin. */
  drain: 0.034,
} as const;
/** Below this it begins to wobble. */
const UNSTEADY = 0.45;

/** Whether it was singing last tick: it begins higher than it stops. */
const songOf = privateNotes((top: Top) => ({ isOn: top.spin >= SPIN.sing }));

/** Is it high enough to sing? Throws are stronger then. */
export const isSinging = (world: World): boolean => world.top.spin >= SPIN.sing;

/** Adds spin. Easy to win back when low, hard to hold when high. */
export function addSpin(world: World, amount: number): void {
  const top = world.top;
  if (top.mode === 'down') return;
  top.spin = amount < 0 ? Math.max(0, top.spin + amount) : Math.min(1, top.spin + amount * (1.55 - top.spin));
  if (top.spin <= 0) topple(world);
}

export function topple(world: World): void {
  const top = world.top;
  if (top.mode === 'down') return;
  top.spin = 0;
  top.mode = 'down';
  top.railId = undefined;
  top.fieldUp = false;
  top.held = [];
  top.worn = undefined;
  world.combo = 0;
  makeNoise(world, top.x, top.y, 1);
  world.events.push({ type: 'topple', x: top.x, y: top.y });
}

/** Each tick: spin eases down to a safe low hum, sings when high, wobbles when low or struck. */
export function updateSpin(world: World, dt: number): void {
  const top = world.top;
  top.totalTurn += dt * (0.4 + top.spin * 7.6);
  if (top.mode !== 'down' && world.phase === 'play' && top.spin > SPIN.rest)
    top.spin = Math.max(SPIN.rest, top.spin - SPIN.drain * ((top.spin - SPIN.rest) / (1 - SPIN.rest)) * dt);

  const song = songOf(top);
  if (!song.isOn && top.spin >= SPIN.sing) {
    song.isOn = true;
    world.events.push({ type: 'singing' });
  } else if (song.isOn && top.spin < SPIN.hush) song.isOn = false;

  const unsteady = clamp((UNSTEADY - top.spin) / UNSTEADY, 0, 1);
  const wobble = top.mode === 'down' ? 1 : unsteady ** 1.4 * 0.85 + motionOf(top).jolt * 0.5;
  top.wobble += (clamp(wobble, 0, 1) - top.wobble) * Math.min(1, dt * 6);
}
