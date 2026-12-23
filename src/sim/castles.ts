// OWNER: Warden. Walls, cells, the Eye.
import { rng } from '../types.ts';
import type { Castle, Struck, World } from '../types.ts';
import { WARDENS } from './wardens.ts';
import type { WardenSpec } from './wardens.ts';
export function makeCastle(spec: WardenSpec): Castle {
  const random = rng(spec.seed);
  return { id: spec.id, region: spec.region, name: spec.name, x: spec.x, y: spec.y, grooves: spec.grooves, awake: false, random, eye: { r: spec.eye, hp: spec.hp, maxHp: spec.hp, phase: 0, gaze: 0, lid: 0.7, stun: 0, hurt: 0, mood: 'asleep' }, rings: spec.rings.map((q) => ({ r: q.r, thick: 24, angle: 0, speed: q.speed, warn: 0, cells: Array.from({ length: q.n }, (_, i) => ({ hp: 2, maxHp: 2, ...(q.powers[i % q.powers.length] ? { power: q.powers[i % q.powers.length]! } : {}), charge: 0, reload: 0, at: -9 })) })) };
}
export const makeCastles = (): Castle[] => WARDENS.map(makeCastle);
export function updateCastles(w: World, dt: number): void { for (const c of w.castles) for (const r of c.rings) r.angle += r.speed * dt; }
/** First cell or eye that a moving circle meets, or undefined. t is 0..1 along the move. */
export function traceCastles(_w: World, _x0: number, _y0: number, _x1: number, _y1: number, _radius: number): Struck | undefined { return undefined; }
export function damageCell(_w: World, _c: Castle, _ring: number, _cell: number, _amount: number): void {}
export function damageEye(_w: World, _c: Castle, _amount: number, _x: number, _y: number): void {}
