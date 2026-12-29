// What stands about in the Loom: spools as tall as houses, balls of wool, buttons, needles stuck in the banks, thimbles, and
// lamps with a pool of warm light under each. And small pompoms that come up wherever the colour has come back.
import * as THREE from 'three';
import { TAU, seededRandom } from '../../../../math/index.ts';
import { patchShader } from '../../../../shaders/index.ts';
import { BOUNDS, HOLLOWS, heightAt, outside, tintAt } from '../../../../engine/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../../../engine/view/index.ts';
import { PAINT_GLSL, glow, joined, turned } from '../../../../engine/view/index.ts';
import { SILKS, fluff, wool } from '../wool.ts';

/** A place on a bank, how far out, and whether the way runs behind it, so that nothing tall may stand there. */
interface Spot {
  x: number;
  y: number;
  out: number;
  isLow: boolean;
}

type Lay = (
  shape: THREE.BufferGeometry,
  material: THREE.Material,
  places: THREE.Matrix4[],
  colors?: THREE.Color[],
  casts?: boolean,
) => void;

/** Whether something tall here would stand before the floor behind it. */
const hides = (x: number, y: number): boolean =>
  [-110, 0, 110].some((aside) => [190, 330, 470].some((back) => outside(x + aside, y - back) < 0));

/** Spots along the banks, never two close together. */
function spots(from: number, to: number, apart: number, seed: number): Spot[] {
  const roll = seededRandom(seed);
  const { x0, x1, y0, y1 } = BOUNDS;
  const found: Spot[] = [];
  for (let i = 0; i < 26000; i++) {
    const [x, y] = [x0 - 200 + roll() * (x1 - x0 + 400), y0 + roll() * (y1 - y0)];
    const out = outside(x, y);
    if (out < from || out > to) continue;
    if (found.some((spot) => Math.hypot(spot.x - x, spot.y - y) < apart)) continue;
    found.push({ x, y, out, isLow: hides(x, y) });
  }
  return found;
}

const tintHere = (x: number, y: number, shift: number): THREE.Color =>
  SILKS[(Math.round(tintAt(x, y)) + shift + 5) % 5]!;

export class Workshop implements Part {
  private readonly pools = poolOfLight();

  constructor(scene: THREE.Scene, paint: PaintTexture) {
    const roll = seededRandom(41);
    const glaze = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.28,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    });
    // In stretches of the way, so that only those you can see are drawn.
    const many: Lay = (shape, material, places, colors, casts = true) => {
      const stretches = new Map<number, number[]>();
      places.forEach((place, i) => {
        const stretch = Math.floor(place.elements[14]! / 1500);
        stretches.set(stretch, [...(stretches.get(stretch) ?? []), i]);
      });
      for (const which of stretches.values()) {
        const mesh = new THREE.InstancedMesh(shape, material, which.length);
        which.forEach((from, i) => {
          mesh.setMatrixAt(i, places[from]!);
          if (colors) mesh.setColorAt(i, colors[from]!);
        });
        mesh.castShadow = mesh.receiveShadow = casts;
        mesh.computeBoundingSphere();
        if (!casts) mesh.renderOrder = 1;
        scene.add(mesh);
      }
    };
    const at = (x: number, y: number, up: number, size: number, turn = 0, nod = 0, tip = 0): THREE.Matrix4 =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, heightAt(x, y) + up, y),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(nod, turn, tip, 'YXZ')),
        new THREE.Vector3(size, size, size),
      );

    // Who goes where: tall things only where nothing is hidden behind them.
    const spools: THREE.Matrix4[] = [];
    const spoolTints: THREE.Color[] = [];
    const balls: THREE.Matrix4[] = [];
    const ballTints: THREE.Color[] = [];
    const buttons: THREE.Matrix4[] = [];
    const buttonTints: THREE.Color[] = [];
    const needles: THREE.Matrix4[] = [];
    const thimbles: THREE.Matrix4[] = [];
    spots(95, 290, 235, 5).forEach(({ x, y, isLow }, i) => {
      const pick = roll();
      const turn = roll() * TAU;
      if (!isLow && pick < 0.4) {
        // One in four lies on its side.
        const lies = roll() < 0.25;
        const size = 0.85 + roll() * 0.75;
        spools.push(at(x, y, lies ? 52 * size : -6, size, turn, lies ? Math.PI / 2 : 0, 0.05 - roll() * 0.1));
        spoolTints.push(tintHere(x, y, i % 3 === 0 ? 2 : 0));
      } else if (!isLow && pick < 0.52)
        needles.push(at(x, y, -20, 0.8 + roll() * 0.5, turn, 0.28 * roll(), 0.3));
      else if (pick < 0.62) thimbles.push(at(x, y, -4, 0.8 + roll() * 0.6, turn, 0.06, 0.05));
      else if (pick < 0.84) {
        const size = 0.55 + roll() * (isLow ? 0.25 : 0.75);
        balls.push(at(x, y, 46 * size, size, turn, roll() * 3, roll() * 3));
        ballTints.push(tintHere(x, y, i % 4 === 0 ? 3 : 0));
      } else {
        const size = 0.7 + roll() * 0.7;
        // Flat on the slope, wherever that leans.
        const slope = (dx: number, dy: number): number =>
          Math.atan((heightAt(x + dx, y + dy) - heightAt(x - dx, y - dy)) / 60);
        buttons.push(at(x, y, 6, size, 0, -slope(0, 30), slope(30, 0)));
        buttonTints.push(tintHere(x, y, 1 + (i % 3)));
      }
    });
    // At the mouth of every room a pair of very tall ones, so that you know where you are.
    for (const { x, y } of HOLLOWS)
      for (const [side, back] of [
        [-1, -700],
        [1, -700],
        [-0.35, -960],
        [0.42, -930],
      ] as const) {
        const [px, py] = [x + side * 760, y + back];
        if (outside(px, py) < 70 || hides(px, py) || hides(px, py - 200)) continue;
        spools.push(at(px, py, -10, 2.1 - 0.4 * Math.abs(side), 0, 0, 0.03 * side));
        spoolTints.push(tintHere(px, py, side > 0 ? 1 : 3));
      }

    const wood = '#ffdfb4';
    many(
      joined([
        [
          turned(
            [
              [0, 0],
              [52, 0],
              [56, 6],
              [52, 14],
              [30, 20],
              [0, 21],
            ],
            28,
          ),
          wood,
        ],
        [
          turned(
            [
              [0, 119],
              [30, 120],
              [52, 126],
              [56, 134],
              [52, 140],
              [14, 141],
              [12, 132],
              [0, 132],
            ],
            28,
          ),
          wood,
        ],
      ]),
      glaze,
      spools,
    );
    // The yarn on it: wound in rows, so that its outline shows them.
    const rows: [number, number][] = [[24, 18]];
    for (let i = 0; i <= 11; i++)
      rows.push([46 - 3 * Math.abs(i - 5.5) * 0.35, 22 + i * 8.6], [41.5, 26.3 + i * 8.6]);
    rows.push([24, 122]);
    many(joined([[turned(rows, 28), '#ffffff']]), wool(), spools, spoolTints);
    many(ballOfWool(), wool(), balls, ballTints);
    many(button(), glaze, buttons, buttonTints);
    many(
      joined([
        [new THREE.CylinderGeometry(6.5, 1.2, 250, 12).translate(0, 125, 0), '#e8ecff'],
        [new THREE.TorusGeometry(15, 5.5, 10, 24).scale(0.75, 1.9, 1).translate(0, 272, 0), '#e8ecff'],
      ]),
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.16,
        metalness: 0.75,
        envMapIntensity: 2.2,
      }),
      needles,
    );
    const dents: [number, number][] = [[46, 0]];
    dents.push([48, 5], [45, 11], [41, 15]);
    for (let i = 0; i < 6; i++) dents.push([40 - i * 1.6, 19 + i * 9], [37 - i * 1.6, 23 + i * 9]);
    dents.push([28, 74], [18, 82], [0, 85]);
    many(
      joined([[turned(dents, 28), '#ffd48a']]),
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.22,
        metalness: 0.55,
        envMapIntensity: 2,
      }),
      thimbles,
    );

    // Lamps: a glass drop on a crook, and the light it throws.
    const lamps = spots(24, 62, 520, 17);
    const [stems, drops, lights]: THREE.Matrix4[][] = [[], [], []];
    for (const { x, y } of lamps) {
      // It leans in over the way.
      const nx = outside(x + 4, y) - outside(x - 4, y);
      const ny = outside(x, y + 4) - outside(x, y - 4);
      const long = Math.hypot(nx, ny) || 1;
      const turn = Math.atan2(ny / long, -nx / long);
      stems!.push(at(x, y, -4, 1, turn));
      const [hx, hy] = [x - (nx / long) * 62, y - (ny / long) * 62];
      const h = heightAt(x, y);
      drops!.push(new THREE.Matrix4().makeTranslation(hx, h + 118, hy));
      lights!.push(
        new THREE.Matrix4()
          .makeRotationX(-Math.PI / 2)
          .scale(new THREE.Vector3(1, 1, 1))
          .setPosition(hx - (nx / long) * 90, 13, hy - (ny / long) * 90),
      );
    }
    for (const { x, y } of HOLLOWS)
      lights!.push(
        new THREE.Matrix4()
          .makeRotationX(-Math.PI / 2)
          .scale(new THREE.Vector3(2.4, 2.4, 1))
          .setPosition(x, 13, y),
      );
    const crook = new THREE.CatmullRomCurve3(
      [
        [0, 0, 0],
        [-6, 60, 0],
        [-4, 122, 0],
        [18, 160, 0],
        [48, 166, 0],
        [62, 148, 0],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    );
    many(
      joined([
        [new THREE.TubeGeometry(crook, 34, 5, 8), '#7a4bd0'],
        [
          turned(
            [
              [0, 0],
              [20, 0],
              [18, 7],
              [8, 12],
              [0, 12],
            ],
            16,
          ),
          '#7a4bd0',
        ],
      ]),
      glaze,
      stems!,
    );
    many(
      turned(
        [
          [0, 34],
          [6, 32],
          [10, 22],
          [21, 8],
          [23, -4],
          [17, -16],
          [0, -20],
        ],
        20,
      ),
      glow('#ffb35c', 1.7),
      drops!,
      undefined,
      false,
    );
    many(new THREE.CircleGeometry(270, 40), this.pools, lights!, undefined, false);

    this.sprout(many, paint);
  }

  update({ world }: Frame): void {
    // The last room is brightest when it is free.
    this.pools.uniforms.uGlow!.value = 0.34 + 0.12 * world.paint.share;
  }

  /** Little pompoms on short stems, asleep under the lacquer until the colour comes. */
  private sprout(many: Lay, paint: PaintTexture): void {
    const places = [...spots(-32, 60, 62, 77).slice(0, 700)];
    const shape = fluff(12, 44, 3, '#c8c8d8', '#ffffff', 1.5, 1);
    const material = patchShader(wool(), {
      name: 'loom-pompoms',
      uniforms: paint.uniforms,
      vertex: {
        after: {
          common: PAINT_GLSL,
          begin_vertex: `
  vec2 home = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
  float up = smoothstep(.25, .7, paintAt(home));
  transformed *= up * (1. + .25 * sin(up * 3.1416));
  transformed.y -= 16. * (1. - up);`,
        },
      },
    });
    const roll = seededRandom(3);
    const matrices: THREE.Matrix4[] = [];
    const tints: THREE.Color[] = [];
    places.forEach(({ x, y }, i) => {
      const size = 0.6 + roll() * 0.8;
      matrices.push(
        new THREE.Matrix4()
          .makeRotationY(roll() * TAU)
          .scale(new THREE.Vector3(size, size, size))
          .setPosition(x, heightAt(x, y) + 9 * size, y),
      );
      tints.push(tintHere(x, y, [0, 0, 1, 4][i % 4]!));
    });
    many(shape, material, matrices, tints, false);
  }
}

/** A ball wound every way at once: a sphere with bands of rows that cross. */
function ballOfWool(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string][] = [[new THREE.SphereGeometry(47, 24, 16), '#b9b2c6']];
  for (let band = 0; band < 4; band++)
    for (let row = -2; row <= 2; row++) {
      const off = row * 10.4;
      const ring = new THREE.TorusGeometry(Math.sqrt(49 * 49 - off * off), 5.8, 4, 20).translate(0, 0, off);
      ring.rotateX(band * 1.23).rotateY(band * 2.1);
      parts.push([ring, row % 2 ? '#ffffff' : '#e6dff0']);
    }
  return joined(parts);
}

/** Four holes, a rim, and thread through them. */
function button(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, string][] = [
    [
      turned(
        [
          [0, 9],
          [36, 9],
          [40, 15],
          [50, 15],
          [54, 9],
          [50, 0],
          [0, 0],
        ],
        28,
      ),
      '#ffffff',
    ],
  ];
  for (const [x, z] of [
    [-11, -11],
    [11, -11],
    [-11, 11],
    [11, 11],
  ] as const)
    parts.push([new THREE.CylinderGeometry(6, 6, 2, 14).translate(x, 9.6, z), '#1b1240']);
  for (const turn of [Math.PI / 4, -Math.PI / 4])
    parts.push([
      new THREE.CapsuleGeometry(3.4, 28, 4, 8)
        .rotateX(Math.PI / 2)
        .rotateY(turn)
        .translate(0, 12, 0),
      '#fff0d8',
    ]);
  return joined(parts);
}

function poolOfLight(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uGlow: { value: 0.35 } },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = uv * 2. - 1.;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
varying vec2 vAt;
uniform float uGlow;
void main() {
  float near = 1. - clamp(length(vAt), 0., 1.);
  gl_FragColor = vec4(vec3(1., .52, .2) * near * near * uGlow, 1.);
}`,
  });
}
