import * as THREE from 'three';
import { TAU } from '../../../../math/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { fuse } from '../../geometry/index.ts';
import type { Pegs } from './pegs.ts';
import type { DrawToy } from './toy.ts';
import type { Workshop } from './workshop.ts';
import { QUARTER_TURN } from './workshop.ts';

const MOST = 32;
const AXLE_HEIGHT = 33;

/** Spinner: a plate on an axle between two pegs, one face ivory, one dyed. */
export function makeSpinner(workshop: Workshop, pegs: Pegs): DrawToy {
  const vane = workshop.make(
    (mould) =>
      fuse([
        { geometry: mould.slab(1, 34, 6, 2.5).translate(0, -17, 0), color: ROLE_COLOR.ivory },
        { geometry: mould.slab(0.86, 8, 9, 3).translate(0, 5, 0), color: '#ffffff', tint: true },
        { geometry: mould.slab(0.86, 8, 9, 3).translate(0, -13, 0), color: '#ffffff', tint: true },
      ]),
    { material: workshop.rubber, most: MOST },
  );
  const axle = workshop.make(new THREE.CylinderGeometry(2.6, 2.6, 1, 10).rotateZ(QUARTER_TURN), {
    material: workshop.metal,
    most: MOST,
    plain: true,
    isSmall: true,
  });

  return ({ part, motion }, { dt, dye, colors }) => {
    const { x, y, r, angle, lit } = part;
    motion.spin = (motion.spin + part.state * dt) % TAU;
    const isAlmostStill = Math.abs(part.state) < 0.4;
    if (isAlmostStill) motion.spin *= Math.exp(-dt * 4);
    const toPegX = Math.cos(angle) * r;
    const toPegY = Math.sin(angle) * r;
    pegs.put(x - toPegX, y - toPegY, colors.ground, 0, 1, 1.15);
    pegs.put(x + toPegX, y + toPegY, colors.ground, 0, 1, 1.15);
    axle.put(x, AXLE_HEIGHT, y, angle, r * 2, 1, 1);
    vane.put(x, AXLE_HEIGHT, y, angle, r * 1.62, 1, 1, dye, lit * 0.5, motion.spin);
  };
}
