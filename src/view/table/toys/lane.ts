import * as THREE from 'three';
import type { InstancePool } from '../../geometry/index.ts';
import { tube } from '../../geometry/index.ts';
import type { DrawToy } from './toy.ts';
import type { Workshop } from './workshop.ts';
import { QUARTER_TURN } from './workshop.ts';

const WHITE = new THREE.Color(1, 1, 1);
const WIRE_PATH = [
  [-22, -3],
  [-17, 8],
  [0, 11],
  [17, 8],
  [22, -3],
] as const;

/** Rollover lane: a bent wire to roll over, and a lens that stays lit once you have. */
export function makeLane(workshop: Workshop, lenses: InstancePool): DrawToy {
  const path = WIRE_PATH.map(([x, y]) => new THREE.Vector3(x, y, 0));
  const wire = workshop.make(tube(path, 2.6, false, 20, 8), {
    material: workshop.metal,
    most: 40,
    plain: true,
    isSmall: true,
  });

  return ({ part }, { colors }) => {
    const { x, y, angle } = part;
    const glow = part.state >= 1 ? 1 : part.lit;
    lenses.put(x, -0.4, y, angle, 1.55, 1, 2.3, glow ? WHITE : colors.crystal, glow * 0.9);
    wire.put(x, -3 * glow, y, angle + QUARTER_TURN, 0.9);
  };
}
