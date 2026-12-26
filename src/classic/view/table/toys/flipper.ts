import * as THREE from 'three';
import { TAU } from '../../../../math/index.ts';
import { FLIPPER_SHAPE } from '../../../sim/layout/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { fuse, join } from '../../geometry/index.ts';
import type { DrawToy } from './toy.ts';
import type { ToyMould, Workshop } from './workshop.ts';
import { QUARTER_TURN } from './workshop.ts';

const MOST = 24;
const { length: LENGTH, swing: SWING } = FLIPPER_SHAPE;

/** The outline round two circles, one at the pivot and one at the tip along +x, with soft edges. */
function paddle(
  pivotRadius: number,
  tipRadius: number,
  height: number,
  bevel: number,
  isFine: boolean,
): THREE.BufferGeometry {
  const tangent = Math.acos((pivotRadius - tipRadius) / LENGTH);
  const outline = new THREE.Shape();
  outline.absarc(0, 0, pivotRadius - bevel, tangent, TAU - tangent, false);
  outline.absarc(LENGTH, 0, tipRadius - bevel, -tangent, tangent, false);
  return new THREE.ExtrudeGeometry(outline, {
    depth: height - 2 * bevel,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: isFine ? 3 : 1,
    curveSegments: isFine ? 9 : 5,
  })
    .rotateX(-QUARTER_TURN)
    .translate(0, bevel, 0);
}

const pins = (mould: ToyMould): THREE.BufferGeometry =>
  join([
    mould.lathe(
      [
        [0, 28],
        [13, 28],
        [13, 36],
        [9, 40],
        [0, 40],
      ],
      2.5,
      20,
    ),
    mould
      .lathe(
        [
          [0, 30],
          [8, 30],
          [8, 34],
          [0, 35],
        ],
        0,
        14,
      )
      .translate(LENGTH, 0, 0),
  ]);

/** Flipper: a thick boot in a rubber nothing else here is made of, with an ivory sole on top. It glows when it is yours to press. */
export function makeFlipper(workshop: Workshop): DrawToy {
  const boot = workshop.make(
    ({ isFine }) =>
      fuse([
        { geometry: paddle(27, 18, 27, 6, isFine), color: '#ffffff', tint: true, foot: [0.35, 9] },
        { geometry: paddle(17, 8.5, 9, 3, isFine).translate(0, 23, 0), color: ROLE_COLOR.ivory },
      ]),
    { material: workshop.rubber, most: MOST, keepsShadow: true },
  );
  const pin = workshop.make(pins, {
    material: workshop.metal,
    most: MOST,
    plain: true,
    shadow: false,
    isSmall: true,
  });

  return ({ part, motion }, { time, dt, colors, readyFlipper }) => {
    const { x, y } = part;
    motion.easedState += (part.state - motion.easedState) * Math.min(1, dt * 40);
    const turn = part.angle + (part.side ?? 1) * SWING * motion.easedState - QUARTER_TURN;
    const stretch = Math.hypot(part.x2 - x, part.y2 - y) / LENGTH;
    const invitation = part === readyFlipper ? 0.16 + 0.12 * Math.sin(time * 9) : 0;
    boot.put(x, 0, y, turn, stretch, 1, 1, colors.flipper, part.lit * 0.5 + invitation);
    pin.put(x, 0, y, turn, stretch, 1, 1);
  };
}
