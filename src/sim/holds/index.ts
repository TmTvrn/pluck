// OWNER: Anatomist. What all Holds share: waking, pulling, cells, damage, letting go. Each kind lives in its own file here.
import { TAU, mod, rng } from '../../types.ts';
import type { Hold, HoldKind, LandId, Struck, Vec, World } from '../../types.ts';
import { HOLDS } from '../places.ts';
export function makeHold(spec: { id: string; kind: HoldKind; land: LandId } & Vec, seed = 1): Hold {
  const cells = [118, 168].flatMap((r, group) => Array.from({ length: 10 + group * 4 }, (_, index) => ({ kind: 'arc' as const, x: spec.x, y: spec.y, r, thick: 34, angle: index / (10 + group * 4) * TAU, half: Math.PI / (10 + group * 4) - 0.03, group, index, hp: 2, maxHp: 2, ...(index % 3 ? {} : { power: (['push', 'split', 'bore', 'burst', 'mend'] as const)[mod(index + group, 5)]! }), charge: 0, reload: 0, at: -9 })));
  return { ...spec, organ: { r: 62, hp: 8, maxHp: 8, phase: 0, face: 0, open: 1, stun: 0, hurt: 0, mood: 'still', wind: 0, beat: 0 }, cells, joints: [], pull: 0, reach: 700, awake: false, random: rng(seed), mind: {} };
}
export const makeHolds = (): Hold[] => HOLDS.map((h, i) => makeHold(h, i + 1));
export function updateHolds(w: World, dt: number): void { for (const h of w.holds) for (const c of h.cells) c.angle += (c.group % 2 ? -0.14 : 0.2) * dt; }
/** Acceleration on something at p from every awake Hold. */
export function pullAt(_w: World, _p: Vec): Vec { return { x: 0, y: 0 }; }
/** First cell or organ a moving circle meets; t is 0..1 along the move. x,y is the touch point, n the surface normal. */
export function traceHolds(_w: World, _x0: number, _y0: number, _x1: number, _y1: number, _radius: number): Struck | undefined { return undefined; }
export function damageCell(_w: World, _h: Hold, _cell: number, _amount: number): void {}
export function damageOrgan(_w: World, _h: Hold, _amount: number, _x: number, _y: number): void {}
export function stunOrgan(_w: World, _h: Hold, _seconds: number): void {}
