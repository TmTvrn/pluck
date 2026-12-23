import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import { facet, fuse, join } from '../../geometry/index.ts';
import type { DrawToy } from './toy.ts';
import { ringing } from './toy.ts';
import type { Workshop } from './workshop.ts';

/** The shapes below are drawn for a bumper of this radius. */
const RADIUS = 54;
const MOST = 48;

/** Pop bumper: a skirt that stays, a rubber head that squashes, a steel band and a crystal knob. */
export function makeBumper(workshop: Workshop): DrawToy {
  const skirt = workshop.make(
    (mould) =>
      fuse([
        {
          geometry: mould.lathe(
            [
              [50, 0],
              [47, 9],
              [35, 16],
              [33, 24],
            ],
            4,
            40,
          ),
          color: ROLE_COLOR.ivory,
          surface: 'rubber',
          foot: [0.45, 12],
        },
      ]),
    { material: workshop.rubber, most: MOST, plain: true },
  );
  const head = workshop.make(
    (mould) =>
      fuse([
        { geometry: mould.tyre(44, 10.5, 0), color: '#ffffff', surface: 'rubber', tint: true },
        {
          geometry: mould.lathe(
            [
              [38, 2],
              [30, 16],
              [15, 22],
              [0, 23],
            ],
            8,
            40,
          ),
          color: '#d6d6d6',
          surface: 'pores',
          tint: true,
        },
      ]),
    { material: workshop.rubber, most: MOST, keepsShadow: true },
  );
  const band = workshop.make(
    (mould) =>
      join([
        mould.tyre(36.5, 2.6, 8, mould.isFine ? 40 : 20, mould.isFine ? 6 : 4),
        mould.lathe(
          [
            [17, 18],
            [17, 24],
            [13, 26],
            [12, 22],
          ],
          0,
          28,
        ),
      ]),
    { material: workshop.metal, most: MOST, plain: true, isSmall: true },
  );
  const knob = workshop.make(facet(new THREE.IcosahedronGeometry(13, 0).scale(1, 1.15, 1)), {
    material: workshop.glass,
    most: MOST,
  });

  return ({ part, number, motion }, { time, calm, alive, dye, colors }) => {
    const { x, y, lit } = part;
    const scale = part.r / RADIUS;
    const squash = ringing(motion.sinceHit) * (calm ? 0.5 : 1);
    const breath = alive * Math.sin(time * 2.2 + number) * 0.045;
    const headHeight = 1 - squash * 0.4 + breath;
    const headWidth = scale * (1 + squash * 0.16 - breath * 0.3);
    const bandWidth = scale * (1 + squash * 0.05);
    const knobTurn = time * (0.25 + 0.6 * alive) + number;
    const knobSize = scale * (1 + lit * 0.35);
    skirt.put(x, 0, y, 0, scale);
    head.put(x, 24 * scale, y, 0, headWidth, scale * headHeight, headWidth, dye, lit * 0.6);
    band.put(x, 24 * scale, y, 0, bandWidth, scale * headHeight, bandWidth);
    knob.put(
      x,
      (24 + 33 * headHeight - squash * 4) * scale,
      y,
      knobTurn,
      knobSize,
      knobSize,
      knobSize,
      colors.crystal,
      0.1 + lit,
    );
  };
}
