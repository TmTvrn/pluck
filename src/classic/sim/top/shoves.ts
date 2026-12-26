// Ways to push the top about without hurting it.
import type { Vec } from '../../../math/index.ts';
import { clamp } from '../../../math/index.ts';
import type { Top, World } from '../../model/index.ts';
import { motionOf } from './motion-notes.ts';

/** Nothing sends the top through the open faster than this, units a second. */
export const TOP_SPEED_LIMIT = 1150;
/** Nothing sends it across a rail's line faster than this. */
export const ACROSS_RAIL_LIMIT = 460;

/** Pushes the top. Along a rail it swings; across one it bobs. */
export function shoveTop(top: Top, vx: number, vy: number): void {
  if (top.mode === 'rail') {
    const alongX = Math.cos(top.angle);
    const alongY = Math.sin(top.angle);
    top.orbit += (vx * alongX + vy * alongY) / 300;
    const { spring } = motionOf(top);
    spring.speed = clamp(spring.speed + vx * alongY - vy * alongX, -ACROSS_RAIL_LIMIT, ACROSS_RAIL_LIMIT);
  } else if (top.mode === 'free') {
    top.vx += vx;
    top.vy += vy;
  }
}

/** The push of a throw, felt through the top. */
export function kickBack(top: Top, heading: number, speed: number): void {
  if (top.mode === 'rail') motionOf(top).spring.speed += speed;
  else if (top.mode === 'free') {
    top.vx -= Math.sin(heading) * speed * 0.3;
    top.vy += Math.cos(heading) * speed * 0.3;
  }
}

/** Throws a free top, or does nothing: for blasts. */
export function launchTop(world: World, vx: number, vy: number): boolean {
  const top = world.top;
  if (top.mode !== 'free') return false;
  top.vx += vx;
  top.vy += vy;
  limitSpeed(top);
  motionOf(top).sinceBounce = 0;
  return true;
}

export function limitSpeed(top: Top): void {
  const speed = Math.hypot(top.vx, top.vy);
  if (speed > TOP_SPEED_LIMIT) {
    top.vx *= TOP_SPEED_LIMIT / speed;
    top.vy *= TOP_SPEED_LIMIT / speed;
  }
}

/** Which way the arrows lean now, or nothing. */
export function leanDirection(top: Top): Vec | undefined {
  const { arrows } = motionOf(top);
  return arrows.x.held || arrows.y.held ? { x: arrows.x.held, y: arrows.y.held } : undefined;
}
