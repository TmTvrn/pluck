// Where each Hold sits, and the rails that run round it.
import type { Vec } from '../../../math/index.ts';
import type { HoldKind, LandId, Rail } from '../../model/index.ts';

export interface HoldSpec extends Vec {
  id: string;
  kind: HoldKind;
  land: LandId;
  /** Radius of each circle, innermost first. */
  rails: readonly number[];
  /** A rail that winds inward from `r`; it is lane 0 and the circles follow. */
  spiral?: { r: number } & NonNullable<Rail['spiral']>;
}

export const HOLD_SPECS: readonly HoldSpec[] = [
  { id: 'looker', kind: 'looker', land: 'suede', x: 0, y: 0, rails: [250, 322] },
  {
    id: 'listener',
    kind: 'listener',
    land: 'gill',
    x: -2300,
    y: -700,
    rails: [400],
    spiral: { r: 330, inner: 118, turns: 1.5, from: Math.PI },
  },
  { id: 'gulper', kind: 'gulper', land: 'pith', x: 2250, y: -1000, rails: [260, 335] },
  { id: 'throb', kind: 'throb', land: 'marrow', x: -1550, y: 1800, rails: [310, 385] },
  { id: 'clutch', kind: 'clutch', land: 'tendon', x: 1700, y: 1680, rails: [350] },
  { id: 'still', kind: 'still', land: 'plaster', x: 0, y: -2750, rails: [360, 440, 520] },
];

/** Nothing solid stands closer to a Hold than its outer rail plus this. */
export const RAIL_CLEARANCE = 60;

export const outerRailRadius = (spec: HoldSpec): number => Math.max(...spec.rails, spec.spiral?.r ?? 0);
