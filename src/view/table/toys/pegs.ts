import type * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { InstancePool } from '../../geometry/index.ts';
import { fuse, lathe } from '../../geometry/index.ts';
import type { Workshop } from './workshop.ts';

const FINE_PROFILE = [
  [17, 0],
  [15.5, 6],
  [9.5, 11],
  [9, 30],
  [14, 33],
  [14, 39],
  [11, 42],
  [0, 43],
];
const ROUGH_PROFILE = [
  [17, 0],
  [9.5, 11],
  [9, 30],
  [14, 36],
  [0, 43],
];
const STUD_PROFILE = [
  [0, 40],
  [8, 40],
  [8, 46],
  [5, 48.5],
  [0, 49],
];

/** Ivory pegs with a dyed rubber ring and a steel stud on top. Half the table is held up by them. */
export class Pegs {
  readonly peg: InstancePool;
  readonly stud: InstancePool;

  constructor(workshop: Workshop) {
    this.peg = workshop.make(
      (mould) =>
        fuse([
          {
            geometry: mould.lathe(mould.isFine ? FINE_PROFILE : ROUGH_PROFILE, 0, 16),
            color: ROLE_COLOR.ivory,
            foot: [0.5, 12],
          },
          {
            geometry: mould.tyre(10.5, 5, 20, mould.isFine ? 16 : 9, mould.isFine ? 6 : 4),
            color: '#ffffff',
            tint: true,
          },
        ]),
      { material: workshop.rubber, most: 220, keepsShadow: true },
    );
    this.stud = workshop.make(lathe(STUD_PROFILE, 0, 12), {
      material: workshop.metal,
      most: 220,
      plain: true,
      shadow: false,
      isSmall: true,
    });
  }

  /** Stands a peg and its stud. */
  put(x: number, y: number, color: THREE.Color, height = 0, width = 1, tallness = 1, studRise = 0): void {
    this.peg.put(x, height, y, 0, width, tallness, width, color);
    this.stud.put(x, height + studRise, y, 0, width, tallness, width);
  }
}
