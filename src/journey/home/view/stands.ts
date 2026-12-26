// Everything at home that stands still: a stand for each creature with your medals leaning on it, a gate for each land
// with a crown of its own, and the shelf along the beach with a dent for every charm there is.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import { INK, PORCELAIN } from '../../../engine/view/index.ts';
import { joined } from '../../story/wave.ts';
import type { Seat } from '../land.ts';
import { SEATS, SHELF } from '../land.ts';
import type { Piece } from './shapes.ts';
import { ball, glazed, put, tintOf, turned } from './shapes.ts';

export const STAND_HIGH = 24;
const [CREAM, GOLD] = ['#fff6e6', '#ffb51c'];
/** What a medal is made of, by its rank: as on the pages. */
const MEDALS: readonly (readonly string[])[] = [
  ['#ff8b98'],
  ['#ed3045', '#ffab0f'],
  ['#ed3045', '#ffab0f', '#1fc75a', '#1496f5'],
  ['#ff3b48', '#ff7a1a', '#ffab0f', '#1fc75a', '#1496f5', '#8f4bf0'],
];

export interface Honours {
  /** The rank of your best in this land, both ways of playing it. */
  plain?: number | undefined;
  restless?: number | undefined;
}

/** A gate faces the middle, but never turns its side to you. */
export function facing({ gate }: Seat): number {
  const way = Math.atan2(-gate.x, -gate.y);
  return Math.max(-0.62, Math.min(0.62, way));
}

export function stands(
  freed: readonly string[],
  open: readonly string[],
  honours: Record<string, Honours>,
  found: number,
): THREE.Mesh {
  const pieces: Piece[] = [];
  for (const seat of SEATS) {
    const colour = freed.includes(seat.land) ? tintOf(seat.tint) : new THREE.Color(PORCELAIN);
    const low = heightAt(seat.x, seat.y);
    pieces.push(...put(stand(colour, freed.includes(seat.land)), { x: seat.x, y: low, z: seat.y }));
    const { plain, restless } = honours[seat.land] ?? {};
    const own = [
      ...(plain === undefined ? [] : [medal(plain, false)]),
      ...(restless === undefined ? [] : [medal(restless, true)]),
    ];
    own.forEach((each, i) =>
      pieces.push(
        ...put(each, {
          // Beside the big hand, and before the petals.
          x: seat.x + (own.length > 1 ? (i ? 28 : -28) : 0) + (seat.land === 'white' ? 58 : 0),
          y: low + 25,
          z: seat.y + (seat.land === 'garden' ? 106 : 84),
          tip: -0.3,
        }),
      ),
    );
    const { x, y } = seat.gate;
    const isOpen = open.includes(seat.land);
    pieces.push(
      ...put(gate(seat, isOpen), { x, y: heightAt(x, y) - 2, z: y, turn: facing(seat), size: 1.12 }),
    );
  }
  SHELF.forEach((spot, i) => {
    const shade = i < found ? CREAM : PORCELAIN;
    pieces.push(
      ...put(
        [
          [
            turned([
              [36, -14],
              [37, 2],
              [33, 9],
              [27, 11],
              [24, 9],
              [14, 6],
              [0, 5],
            ]),
            shade,
          ],
          [
            new THREE.TorusGeometry(31, 2.6, 8, 40).rotateX(Math.PI / 2).translate(0, 10, 0),
            i < found ? GOLD : '#e6dcec',
          ],
        ],
        { x: spot.x, y: heightAt(spot.x, spot.y), z: spot.y },
      ),
    );
  });
  const mesh = new THREE.Mesh(joined(pieces), glazed());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Two rounds like a little cake, with a row of pearls between them. */
function stand(colour: THREE.Color, isAwake: boolean): Piece[] {
  const pearls = Array.from({ length: 22 }, (_, i): Piece => {
    const angle = (i / 22) * TAU;
    return [
      ball(4.6, 10).translate(Math.cos(angle) * 77, 12, Math.sin(angle) * 77),
      isAwake ? GOLD : '#ebe1ef',
    ];
  });
  return [
    [
      turned([
        [84, -14],
        [84, 3],
        [81, 9],
        [74, 11],
        [70, 11],
      ]),
      isAwake ? CREAM : PORCELAIN,
    ],
    [
      turned([
        [73, 8],
        [74, 17],
        [71, 22],
        [65, STAND_HIGH],
        [0, STAND_HIGH],
      ]),
      colour,
    ],
    ...pearls,
  ];
}

/** A glazed badge the size of a dish, standing on its edge. */
function medal(rank: number, isRestless: boolean): Piece[] {
  const slices = MEDALS[Math.min(3, Math.max(0, rank))]!;
  const pieces: Piece[] = [
    [
      turned([
        [0, -5],
        [24, -5],
        [28, 0],
        [24, 5.5],
        [20, 5],
        [0, 3],
      ]).rotateX(Math.PI / 2),
      isRestless ? INK : '#fffaf2',
    ],
    [ball(5.4, 14).scale(1, 1, 0.7).translate(0, 0, 9), isRestless ? GOLD : '#fffaf2'],
  ];
  if (isRestless) pieces.push([new THREE.TorusGeometry(25.5, 2.2, 8, 40).translate(0, 0, 5), GOLD]);
  slices.forEach((colour, i) => {
    const wide = TAU / slices.length;
    // Puffed up like a drop of enamel.
    const enamel = new THREE.SphereGeometry(21, 24, 10, 0, wide, 0, Math.PI / 2);
    enamel.scale(1, 0.38, 1).rotateX(Math.PI / 2);
    enamel.rotateZ(i * wide).translate(0, 0, 2.5);
    pieces.push([enamel, colour]);
  });
  return pieces;
}

/** A fat round doorway with something on its top that says whose it is. */
function gate(seat: Seat, isOpen: boolean): Piece[] {
  const colour = isOpen ? tintOf(seat.tint) : new THREE.Color(PORCELAIN);
  const pale = isOpen ? CREAM : PORCELAIN;
  const gold = isOpen ? GOLD : '#ebe1ef';
  const pieces: Piece[] = [
    [new THREE.TorusGeometry(48, 13, 20, 60).translate(0, 50, 0), colour],
    [new THREE.TorusGeometry(48, 5, 12, 60).translate(0, 50, 10), pale],
    [
      turned([
        [62, -14],
        [62, 0],
        [56, 6],
        [40, 7],
        [0, 7],
      ]).scale(1, 1, 0.55),
      pale,
    ],
  ];
  for (const side of [-1, 1]) pieces.push([ball(13).translate(side * 52, 12, 6), gold]);
  if (!isOpen) {
    // Shut with a lid like a jar's, and a knob to pull at.
    const lid = turned([
      [0, 9],
      [16, 8],
      [38, 3],
      [42, -3],
      [0, -4],
    ])
      .rotateX(Math.PI / 2)
      .translate(0, 50, 0);
    pieces.push([lid, '#fbf7f0'], [ball(10).scale(1, 1, 0.8).translate(0, 50, 12), '#d9cdea']);
    // A flower pressed into it, fast asleep.
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * TAU;
      const petal = ball(11, 16)
        .scale(1.15, 0.72, 0.42)
        .translate(19, 0, 0)
        .rotateZ(angle)
        .translate(0, 50, 7);
      pieces.push([petal, i % 2 ? '#e4daf0' : '#efe6f3']);
    }
  }
  return [...pieces, ...put(crown(seat.land, isOpen), { y: 112 })];
}

function crown(land: string, isOpen: boolean): Piece[] {
  const as = (colour: string): string => (isOpen ? colour : '#f1eaf0');
  switch (land) {
    case 'white':
      // One wide eye.
      return [
        [ball(20, 28), as('#fffaf2')],
        [ball(11.5, 22).scale(1, 1, 0.55).translate(0, 1, 15), as('#1ec492')],
        [ball(6.4, 18).scale(1, 1, 0.6).translate(0, 1, 20.5), as(INK)],
        [ball(2.4, 10).translate(3.4, 5, 24), as('#ffffff')],
        [new THREE.SphereGeometry(21.6, 28, 12, 0, TAU, 0, Math.PI * 0.4).rotateX(-0.5), as('#ffd98a')],
      ];
    case 'garden':
      return [
        ...Array.from({ length: 6 }, (_, i): Piece => {
          const angle = (i / 6) * TAU;
          return [
            ball(12)
              .scale(1, 1, 0.5)
              .translate(Math.cos(angle) * 16, Math.sin(angle) * 16 + 2, 0),
            as(i % 2 ? '#ff5d8f' : '#ff86a8'),
          ];
        }),
        [ball(10.5).scale(1, 1, 0.8).translate(0, 2, 5), as('#ffd23a')],
      ];
    case 'loom':
      // A ball of wool with its needles through it.
      return [
        [ball(18, 26), as('#a96bff')],
        ...[0, 1, 2, 3, 4].map((i): Piece => [
          new THREE.TorusGeometry(18 - Math.abs(i - 2) * 1.6, 2.4, 8, 36)
            .rotateY(Math.PI / 2 + (i - 2) * 0.18)
            .translate((i - 2) * 5, 0, 0)
            .rotateZ(0.5),
          as('#7b35e0'),
        ]),
        ...[-1, 1].flatMap((side): Piece[] => [
          [new THREE.CapsuleGeometry(2.1, 50, 4, 10).rotateZ(side * 0.75).translate(0, 4, -6), as('#ffb51c')],
          [ball(4.6, 12).translate(side * -19, 23, -6), as('#ff4f6d')],
        ]),
      ];
    case 'wheel':
      // A pot, a little crooked.
      return [
        [
          turned([
            [10, -16],
            [19, -8],
            [21, 2],
            [15, 12],
            [10, 15],
            [14, 22],
            [11, 22],
            [7, 14],
            [0, 10],
          ]).rotateZ(-0.16),
          as('#ff7a1a'),
        ],
        [new THREE.TorusGeometry(20.6, 2.4, 8, 36).rotateX(Math.PI / 2).rotateZ(-0.16), as('#16b8b0')],
        [
          new THREE.TorusGeometry(18, 2, 8, 36)
            .rotateX(Math.PI / 2)
            .rotateZ(-0.16)
            .translate(-1, -8, 0),
          as('#fff6e6'),
        ],
      ];
    case 'pool': {
      // The moon on its back, with a drop of itself hanging in it.
      const pieces: Piece[] = [];
      for (let i = 0; i <= 12; i++) {
        const share = i / 12;
        const angle = -0.55 - share * (Math.PI - 1.1) - 0.0;
        const r = 4 + 9.5 * Math.sin(Math.PI * share);
        pieces.push([
          ball(r, 16).translate(Math.cos(angle) * 21, Math.sin(angle) * 21 + 12, 0),
          as('#fff0a8'),
        ]);
      }
      return [...pieces, [ball(6.5, 16).translate(0, 14, 2), as('#38b6ff')]];
    }
    default:
      // Whiskers, and very good ones.
      return [
        [ball(8, 16).scale(1.1, 0.8, 1).translate(0, 4, 4), as('#e8485f')],
        ...[-1, 1].flatMap((side) => {
          const curl = new THREE.CatmullRomCurve3(
            [
              [2, 0, 4],
              [14, -7, 5],
              [27, -3, 4],
              [33, 8, 2],
              [26, 15, 1],
              [21, 9, 2],
            ].map(([x, y, z]) => new THREE.Vector3(x! * side, y!, z!)),
          );
          return [
            [new THREE.TubeGeometry(curl, 26, 5.2, 10), as('#ffb51c')],
            [ball(6.4, 14).translate(21 * side, 9, 2), as('#ffb51c')],
          ] as Piece[];
        }),
        [new THREE.CylinderGeometry(12, 13, 20, 28).translate(0, 22, -2), as(INK)],
        [new THREE.CylinderGeometry(21, 21, 3.4, 32).translate(0, 12, -2), as(INK)],
        [new THREE.CylinderGeometry(13.2, 13.4, 5, 28).translate(0, 16.5, -2), as('#e8485f')],
      ];
  }
}
