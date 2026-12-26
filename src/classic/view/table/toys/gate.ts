import * as THREE from 'three';
import { clamp, smoothstep } from '../../../../math/index.ts';
import { cluster, fuse, spar } from '../../geometry/index.ts';
import type { Pegs } from './pegs.ts';
import type { DrawToy } from './toy.ts';
import { bowing } from './toy.ts';
import type { Workshop } from './workshop.ts';
import { QUARTER_TURN } from './workshop.ts';

const MOST = 48;
/** An open gate has sunk this far into the ground. */
const SUNK = 86;
/** Its pegs are bigger than other pegs by this much. */
const PEG_WIDTH = 1.5;
const PEG_TALLNESS = 1.75;

const thorns = (): THREE.BufferGeometry =>
  cluster(
    [0, 1, 2, 3, 4].map((i) => {
      const lean = new THREE.Euler(i % 2 ? 0.35 : -0.4, 0, (i - 2) * -0.24);
      const place = new THREE.Matrix4()
        .makeRotationFromEuler(lean)
        .setPosition((i - 2) * 24, 0, i % 2 ? 9 : -9);
      return spar(34 + ((i * 29) % 37), 9 + ((i * 5) % 7), 6, i + 3).applyMatrix4(place);
    }),
  );

/** Gate: a membrane with crystal thorns across the way into a closed land. It bows when struck and sinks when opened. */
export function makeGate(workshop: Workshop, pegs: Pegs): DrawToy {
  const membrane = workshop.make(
    (mould) =>
      fuse([
        {
          geometry: mould.strap(60, 16).translate(0, 32, 0),
          color: '#ffffff',
          surface: 'rubber',
          tint: true,
          foot: [0.5, 20],
        },
        { geometry: mould.strap(9, 13).translate(0, 62, 0), color: '#ffffff', tint: true },
      ]),
    { material: workshop.stretched, most: MOST, bend: true, keepsShadow: true },
  );
  const thorn = workshop.make(thorns(), { material: workshop.glass, most: MOST });

  return ({ part, number, motion }, { time, colors }) => {
    const { x, y, x2, y2, lit } = part;
    const open = clamp(part.state, 0, 1);
    if (open >= 0.995) return;
    const height = -SUNK * smoothstep(open);
    const middleX = (x + x2) / 2;
    const middleY = (y + y2) / 2;
    const length = Math.hypot(x2 - x, y2 - y) + 10;
    const turn = part.angle - QUARTER_TURN;
    const bend = bowing(motion, 26, 22, 4) + Math.sin(time * 1.1 + number * 1.7) * 2.5;
    membrane.put(middleX, height, middleY, turn, length, 1, 1, colors.hold, lit * 0.5, 0, 0, bend);
    pegs.put(x, y, colors.ground, height, PEG_WIDTH, PEG_TALLNESS, 1);
    pegs.put(x2, y2, colors.ground, height, PEG_WIDTH, PEG_TALLNESS, 1);
    thorn.put(
      middleX,
      height * 1.2 - 4,
      middleY,
      turn + (number % 2 ? Math.PI : 0),
      1.15,
      1 + 0.25 * Math.sin(number * 2.3),
      1.15,
      colors.crystal,
      0.05 + lit,
    );
  };
}
