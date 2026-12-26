// The charms as small glazed toys, all built from round shapes. Each is one mesh whose parts carry their own colour, so
// that however many you collect, each costs a single draw.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { INK, awake } from '../materials.ts';

const [CREAM, GOLD, RED, PINK, BLUE, GREEN, VIOLET, MINT, WOOD] = [
  '#fff3dc',
  '#ffb51c',
  '#f0263c',
  '#ff6fae',
  '#1f86ee',
  '#1db658',
  '#8a3df0',
  '#1fd0a0',
  '#d98a45',
];

interface Put {
  at?: readonly [number, number, number];
  turn?: readonly [number, number, number];
  size?: readonly [number, number, number] | number;
}
type Paint = string | ((x: number, y: number, z: number) => string);

/** One part, painted. A painter sees the point before the part is put in its place. */
function part(shape: THREE.BufferGeometry, paint: Paint, { at, turn, size }: Put = {}): THREE.BufferGeometry {
  const made = shape.index ? shape.toNonIndexed() : shape;
  const { position } = made.attributes as { position: THREE.BufferAttribute };
  const colours = new Float32Array(position.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < position.count; i += 3) {
    // By whole faces, so that the edges between two colours are clean.
    const mean = (get: 'getX' | 'getY' | 'getZ'): number =>
      (position[get](i) + position[get](i + 1) + position[get](i + 2)) / 3;
    colour.set(typeof paint === 'string' ? paint : paint(mean('getX'), mean('getY'), mean('getZ')));
    for (let k = 0; k < 3; k++) colour.toArray(colours, (i + k) * 3);
  }
  made.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const scale = typeof size === 'number' ? [size, size, size] : (size ?? [1, 1, 1]);
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(...(at ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...(turn ?? [0, 0, 0]))),
    new THREE.Vector3(...(scale as [number, number, number])),
  );
  return made.applyMatrix4(matrix);
}

const ball = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 26, 18);
const rod = (r: number, high: number, top = r): THREE.BufferGeometry =>
  new THREE.CapsuleGeometry(r, high, 6, 14).scale(top / r, 1, top / r);
const hoop = (r: number, thick: number): THREE.BufferGeometry =>
  new THREE.TorusGeometry(r, thick, 12, 36).rotateX(Math.PI / 2);
/** Turned on a lathe. The outline may run up or down. */
function turned(outline: readonly (readonly [number, number])[]): THREE.BufferGeometry {
  const points = outline.map(([x, y]) => new THREE.Vector2(x, y));
  if (points[0]!.y > points.at(-1)!.y) points.reverse();
  return new THREE.LatheGeometry(new THREE.SplineCurve(points).getPoints(points.length * 6), 36);
}
const string = (points: readonly (readonly [number, number, number])[], r: number): THREE.BufferGeometry =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(points.map((each) => new THREE.Vector3(...each))),
    48,
    r,
    10,
  );
/** A flat outline made thick and soft. */
function cut(shape: THREE.Shape, deep: number, soft: number): THREE.BufferGeometry {
  const made = new THREE.ExtrudeGeometry(shape, {
    depth: deep,
    bevelEnabled: true,
    bevelSize: soft,
    bevelThickness: soft,
    bevelSegments: 5,
    curveSegments: 16,
  });
  return made.translate(0, 0, -deep / 2);
}
const starShape = (points: number, out: number, inner: number): THREE.Shape => {
  const at = Array.from({ length: points * 2 }, (_, i) => {
    const angle = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? inner : out;
    return new THREE.Vector2(Math.cos(angle) * r, Math.sin(angle) * r);
  });
  return new THREE.Shape(at);
};
/** Two eyes and a cheek or two: some of them are glad to see you. */
const face = (y: number, z: number, apart = 5, size = 2.3): THREE.BufferGeometry[] => [
  part(ball(size), INK, { at: [-apart, y, z], size: [0.85, 1.25, 0.6] }),
  part(ball(size), INK, { at: [apart, y, z], size: [0.85, 1.25, 0.6] }),
  part(ball(size * 0.36), '#ffffff', { at: [-apart + 0.7, y + 1.1, z + 1.3] }),
  part(ball(size * 0.36), '#ffffff', { at: [apart + 0.7, y + 1.1, z + 1.3] }),
  part(ball(size * 0.9), PINK, { at: [-apart - 3.6, y - 3.2, z - 0.4], size: [1.1, 0.7, 0.4] }),
  part(ball(size * 0.9), PINK, { at: [apart + 3.6, y - 3.2, z - 0.4], size: [1.1, 0.7, 0.4] }),
];
const slice = (x: number, z: number, count: number): number =>
  Math.floor(((Math.atan2(z, x) / (Math.PI * 2) + 1) * count) % count);

/** All of them stand about 40 high, centred on their middle, and face you. */
const MADE: Record<string, () => THREE.BufferGeometry[]> = {
  carousel: () => [
    part(new THREE.ConeGeometry(23, 15, 48, 1), (x, _, z) => (slice(x, z, 12) % 2 ? CREAM : '#ff7a1f'), {
      at: [0, 14, 0],
    }),
    part(hoop(22.4, 2.2), GOLD, { at: [0, 7, 0] }),
    part(ball(3.6), RED, { at: [0, 23, 0] }),
    part(rod(2.6, 24), GOLD, { at: [0, -4, 0] }),
    part(turned([[0, 3], [18, 3], [22, 0], [20, -4], [0, -4]]), '#e2392f', { at: [0, -17, 0] }), // prettier-ignore
    ...[0, 1, 2, 3].flatMap((i) => {
      const angle = (i / 4) * Math.PI * 2 + 0.4;
      const [x, z] = [Math.cos(angle) * 15, Math.sin(angle) * 15];
      return [
        part(rod(0.9, 20), CREAM, { at: [x, -4, z] }),
        part(ball(4.6), [GOLD, MINT, PINK, BLUE][i]!, {
          at: [x, -5 + (i % 2) * 5, z],
          size: [1.15, 1, 1.15],
        }),
      ];
    }),
  ],
  cherries: () => [
    part(ball(11.5), RED, { at: [-10, -9, 1], size: [1, 0.94, 1] }),
    part(ball(11.5), '#ff3d6a', { at: [12, -12, 2], size: [1, 0.94, 1] }),
    part(ball(2.6), '#ffffff', { at: [-14, -4, 10], size: [1, 1.4, 0.5] }),
    part(ball(2.6), '#ffffff', { at: [8, -7, 11], size: [1, 1.4, 0.5] }),
    part(string([[-10, 0, 1], [-9, 10, 0], [2, 21, 0]], 1.5), '#2f8f3f'), // prettier-ignore
    part(string([[12, -3, 2], [10, 9, 1], [2, 21, 0]], 1.5), '#2f8f3f'), // prettier-ignore
    part(ball(8), GREEN, { at: [11, 20, 0], turn: [0.4, 0.2, -0.35], size: [1.25, 0.28, 0.72] }),
  ],
  ribbon: () => [
    ...[-1, 1].flatMap((side) => [
      part(new THREE.TorusGeometry(9, 5, 14, 34), PINK, {
        at: [side * 12.5, 5, 0],
        turn: [0, side * 0.5, side * 0.32],
        size: [1.12, 0.9, 1.1],
      }),
      part(string([[side * 2, 0, 1], [side * 8, -10, 4], [side * 7, -16, 0], [side * 14, -24, 2]], 3.4), '#e2468e', { size: [1, 1, 1.4] }), // prettier-ignore
    ]),
    part(ball(6.4), '#ff9bc8', { at: [0, 4, 4], size: [1, 1.15, 0.9] }),
  ],
  house: () => {
    const gable = new THREE.Shape();
    gable.moveTo(-20, 0).lineTo(20, 0).lineTo(0, 17).closePath();
    return [
      part(new RoundedBoxGeometry(27, 21, 22, 4, 3.4), CREAM, { at: [0, -10, 0] }),
      part(cut(gable, 22, 2.6), BLUE, { at: [0, 3, 0] }),
      part(new RoundedBoxGeometry(6, 13, 6, 3, 1.6), RED, { at: [10, 15, -3] }),
      part(ball(3.2), '#ffffff', { at: [11, 25, -3], size: [1.2, 0.9, 1] }),
      part(ball(4.6), RED, { at: [0, -14, 10.4], size: [1, 1.5, 0.3] }),
      part(ball(0.9), GOLD, { at: [2.4, -14, 12.2] }),
      ...[-9, 9].map((x) => part(ball(2.8), INK, { at: [x, -7, 10.8], size: [0.9, 1.15, 0.35] })),
    ];
  },
  drum: () => [
    part(turned([[17, 11], [18.5, 0], [17, -11]]), (x, y, z) => (Math.abs(((Math.atan2(z, x) / Math.PI + 1) * 8) % 2 - 1) < 0.5 + y / 26 ? RED : '#ff5a3c'), { at: [0, -4, 0] }), // prettier-ignore
    part(new THREE.CylinderGeometry(17, 17, 2, 40), CREAM, { at: [0, 7.4, 0] }),
    part(hoop(17.6, 2.3), GOLD, { at: [0, 7, 0] }),
    part(hoop(17.6, 2.3), GOLD, { at: [0, -15, 0] }),
    ...[-1, 1].flatMap((side) => [
      part(rod(1.5, 24), WOOD, { at: [side * 8, 15, 4], turn: [0.35, 0, side * 0.95] }),
      part(ball(3.8), CREAM, { at: [side * -3.6, 8.6 + 2.5, 1 + 6], size: 1 }),
    ]),
  ],
  hourglass: () => [
    ...[1, -1].map((side) =>
      part(new THREE.CylinderGeometry(15, 15, 4.4, 36), GOLD, { at: [0, side * 20, 0], size: [1, 1, 1] }),
    ),
    ...[1, -1].map((side) => part(hoop(14.6, 2), '#ffcf5c', { at: [0, side * 17.4, 0] })),
    part(
      turned([[11.5, 17], [12.5, 10], [7, 3.4], [2.6, 0], [7, -3.4], [12.5, -10], [11.5, -17]]), // prettier-ignore
      (_, y) => (y > 0 ? (y < 9 ? '#ff9a2e' : '#d8f0ff') : y < -8 ? '#ff9a2e' : '#d8f0ff'),
    ),
    ...[0, 1, 2].map((i) => {
      const angle = (i / 3) * Math.PI * 2 + 0.5;
      return part(rod(1.5, 34), WOOD, { at: [Math.cos(angle) * 13.4, 0, Math.sin(angle) * 13.4] });
    }),
  ],
  pinwheel: () => {
    const vane = new THREE.Shape();
    vane.moveTo(0, 0).quadraticCurveTo(3, 13, 17, 15).quadraticCurveTo(15, 3, 0, 0);
    return [
      part(rod(1.7, 30), CREAM, { at: [0, -14, -4] }),
      ...[RED, GOLD, MINT, BLUE].map((paint, i) =>
        part(cut(vane, 2, 1.6), paint, { at: [0, 6, 0], turn: [0.18, -0.18, (i * Math.PI) / 2] }),
      ),
      part(ball(4), '#ffffff', { at: [0, 6, 3] }),
      part(ball(2), VIOLET, { at: [0, 6, 6.4] }),
    ];
  },
  star: () => [part(cut(starShape(7, 21, 12.5), 6, 4), '#ffc21f'), ...face(1, 7, 5.2, 2.5)],
  pebbles: () => [
    part(ball(17), '#7d90b5', { at: [0, -14, 0], size: [1.12, 0.42, 1] }),
    part(ball(13), CREAM, { at: [2, -2, 0], size: [1.1, 0.46, 1] }),
    part(hoop(13.3, 0.9), RED, { at: [2, -2, 0], size: [1.08, 1, 0.98] }),
    part(ball(10), MINT, { at: [-1, 8.6, 0], size: [1.1, 0.5, 1] }),
    part(ball(6), '#ff9fb0', { at: [1, 16, 0], size: [1.1, 0.6, 1] }),
  ],
  globe: () => [
    part(turned([[0, 4], [13, 4], [16, 0], [18, -6], [0, -6]]), BLUE, { at: [0, -15, 0] }), // prettier-ignore
    part(ball(14), '#ffffff', { at: [0, -9, 0], size: [1, 0.36, 1] }),
    ...[0, 1, 2].map((i) =>
      part(new THREE.ConeGeometry(8 - i * 1.9, 9, 24), i % 2 ? '#25c267' : GREEN, { at: [2, -2 + i * 5, 0] }),
    ),
    part(ball(1.8), GOLD, { at: [2, 14, 0] }),
    part(ball(4), '#ffffff', { at: [-8, -3, 5] }),
    part(ball(2.7), '#ffffff', { at: [-8, 2.6, 5] }),
    part(ball(0.7), INK, { at: [-8.9, 3.2, 7.4] }),
    part(ball(0.7), INK, { at: [-7, 3.2, 7.5] }),
  ],
  needle: () => [
    part(new THREE.CylinderGeometry(16, 16, 4, 40), VIOLET, { at: [-3, -3, 0], turn: [1.25, 0, 0.2] }),
    part(new THREE.TorusGeometry(15.4, 2.8, 12, 40), '#a565ff', { at: [-3, -3, 0], turn: [-0.32, 0, 0.2] }),
    ...[0, 1, 2, 3].map((i) => {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      return part(ball(2.4), INK, { at: [-3 + Math.cos(angle) * 5.4, -3 + Math.sin(angle) * 5.4, 2.6] });
    }),
    part(new THREE.CylinderGeometry(2.1, 0.5, 46, 14), '#e8eefc', { at: [6, 1, 7], turn: [0, 0, -0.62] }),
    part(new THREE.TorusGeometry(3.2, 1.3, 10, 20), '#e8eefc', { at: [20.6, 21, 7], turn: [0, 0, -0.62], size: [0.8, 1.5, 1] }), // prettier-ignore
    part(string([[20, 21, 8], [6, 25, 9], [-10, 17, 8], [-22, 20, 5]], 1.3), PINK), // prettier-ignore
  ],
  domino: () => [
    part(new RoundedBoxGeometry(24, 42, 10, 5, 4), '#fffaf0', { turn: [0, 0, -0.14] }),
    part(new RoundedBoxGeometry(24.6, 42.6, 5, 4, 2.4), INK, { at: [0, 0, -3.4], turn: [0, 0, -0.14] }),
    part(new RoundedBoxGeometry(18, 1.8, 2, 2, 0.8), INK, { at: [0, 0, 4.8], turn: [0, 0, -0.14] }),
    ...(
      [
        [-5, 15, RED],
        [5, 6, BLUE],
        [-5, -6, GREEN],
        [5, -6, GOLD],
        [-5, -15, VIOLET],
        [5, -15, RED],
      ] as const
    ).map(([x, y, paint]) => {
      const [c, s] = [Math.cos(-0.14), Math.sin(-0.14)];
      return part(ball(3), paint, { at: [x * c - y * s, x * s + y * c, 4.8], size: [1, 1, 0.45] });
    }),
  ],
  ladle: () => [
    part(turned([[0, -11], [8, -9.4], [13, -3], [14, 2], [12.4, 2.4], [11, -2], [6.5, -6.6], [0, -8]]), '#19b877', { at: [-7, -8, 0], size: 1.12 }), // prettier-ignore
    part(ball(6.4), '#ff8a1f', { at: [-9, -7, 2] }),
    part(ball(4.6), GOLD, { at: [-1.5, -8, 5] }),
    part(string([[7, -6, 0], [13, 3, 0], [15, 16, 0], [12, 23, 0], [7, 20, 0]], 2.2), '#19b877'), // prettier-ignore
  ],
  brush: () => {
    const lean = (y: number): [number, number, number] => [y * 0.5, y * 0.86, 0];
    const turn: [number, number, number] = [0, 0, -0.527];
    return [
      part(rod(3.4, 26, 3.4), WOOD, { at: lean(13), turn }),
      part(ball(4), RED, { at: lean(29), turn, size: [0.9, 1.3, 0.9] }),
      part(new THREE.CylinderGeometry(4.8, 5.4, 8, 24), GOLD, { at: lean(-6), turn }),
      part(turned([[0, -13], [3.4, -9], [6.8, -2], [5.8, 5], [0, 6]]), (_, y) => (y < -3 ? VIOLET : y < 0 ? '#c18bff' : '#f6dfb8'), { at: lean(-14), turn }), // prettier-ignore
      part(ball(4.6), VIOLET, { at: [-17, -21, 3], size: [1.3, 0.6, 1.1] }),
    ];
  },
  yoyo: () => [
    ...[-1, 1].flatMap((side) => [
      part(turned([[0, 5.4], [10, 5], [16.5, 1.4], [16.5, -1.6], [6, -3.4], [0, -3.4]]), GREEN, { at: [-3, -5, side * 4.4], turn: [side * Math.PI / 2, 0, 0] }), // prettier-ignore
      part(cut(starShape(5, 8.4, 4), 1, 1), CREAM, { at: [-3, -5, side * 9.6] }),
    ]),
    part(string([[-3, 9, 0], [8, 17, 0], [16, 12, 0], [19, 20, 0]], 1.2), CREAM), // prettier-ignore
    part(new THREE.TorusGeometry(4, 1.3, 10, 24), CREAM, { at: [20, 24.5, 0] }),
  ],
};

let glaze: THREE.Material | undefined;
const shapes = new Map<string, THREE.BufferGeometry>();
/** The toy itself. Shape and glaze are shared by all of its kind. */
export function charmToy(id: string): THREE.Mesh {
  if (!glaze) {
    const made = awake('#ffffff');
    made.vertexColors = true;
    glaze = made;
  }
  let shape = shapes.get(id);
  if (!shape) {
    shape = mergeGeometries((MADE[id] ?? MADE.star)!());
    shapes.set(id, shape);
  }
  const toy = new THREE.Mesh(shape, glaze);
  if (id !== 'globe') return toy;
  const glass = new THREE.Mesh(
    (ball_ ??= new THREE.SphereGeometry(18, 28, 20)),
    (glass_ ??= new THREE.MeshPhysicalMaterial({
      color: '#d4efff',
      transparent: true,
      opacity: 0.3,
      roughness: 0.04,
      clearcoat: 1,
      depthWrite: false,
    })),
  );
  glass.position.y = 2;
  toy.add(glass);
  return toy;
}
let ball_: THREE.BufferGeometry | undefined;
let glass_: THREE.Material | undefined;
