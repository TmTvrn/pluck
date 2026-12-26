// Everything soft: wool, plush, felt. And ropes of any shape, all of them in one mesh, laid anew for every picture.
import * as THREE from 'three';
import { TAU } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';

/** Silk and wool by tint: brighter than the ground they belong to, so that they stand out on it asleep or awake. */
export const SILKS: readonly THREE.Color[] = ['#ff5a5f', '#ffc53a', '#5fe08a', '#4fc3ff', '#d08bff'].map(
  (color) => new THREE.Color(color),
);
export const CREAM = new THREE.Color('#fff0d8');
export const PLUM = new THREE.Color('#3b1f5c');

/** Soft and dull, with light caught in its hairs at the edges. */
export function wool(color: THREE.ColorRepresentation = '#ffffff'): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color,
    vertexColors: true,
    roughness: 0.92,
    sheen: 0.35,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color('#ffb9a0'),
    envMapIntensity: 1.6,
  });
}

const SIDES = 12;
/** Once round, worked out beforehand: a land of wool lays ten thousand corners for every picture. */
const ROUND = Array.from({ length: SIDES + 1 }, (_, k) => (k / SIDES) * TAU);
const COS = Float64Array.from(ROUND, Math.cos);
const SIN = Float64Array.from(ROUND, Math.sin);

export interface Rope {
  /** x, y, z of each point of it. */
  points: ArrayLike<number>;
  count: number;
  /** Its thickness at a share of the way along. */
  thick: (share: number) => number;
  /** Writes its colour at a share of the way, given how far that is in units. */
  color: (share: number, long: number, out: THREE.Color) => void;
  /** 0 twisted like yarn, 1 knitted, 2 plain plush. */
  weave?: number;
  /** How much taller than wide. */
  tall?: number;
  /** Shines by itself a little: silk at dusk. */
  glow?: number;
}

/** All the ropes of one picture. */
export class Ropes {
  readonly mesh: THREE.Mesh;
  private readonly at: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;
  /** How far along, how far round, which weave, how much it shines. */
  private readonly weaves: Float32Array;
  private readonly index: Uint32Array;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly most: number;
  private vertex = 0;
  private corner = 0;
  private readonly color = new THREE.Color();
  private readonly along = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor(scene: THREE.Scene, most = 1500) {
    this.most = most * (SIDES + 1);
    this.at = new Float32Array(this.most * 3);
    this.normals = new Float32Array(this.most * 3);
    this.colors = new Float32Array(this.most * 3);
    this.weaves = new Float32Array(this.most * 4);
    this.index = new Uint32Array(most * SIDES * 6);
    const { geometry } = this;
    const put = (name: string, array: Float32Array, size: number): void => {
      geometry.setAttribute(name, new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
    };
    put('position', this.at, 3);
    put('normal', this.normals, 3);
    put('color', this.colors, 3);
    put('aWeave', this.weaves, 4);
    geometry.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(geometry, yarn());
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  begin(): void {
    this.vertex = this.corner = 0;
  }

  lay({ points, count, thick, color, weave = 0, tall = 1, glow = 0 }: Rope): void {
    if (count < 2 || this.vertex + count * (SIDES + 1) > this.most) return;
    const { along, side, up, at, normals, colors, weaves, index } = this;
    const first = this.vertex;
    let long = 0;
    for (let i = 0; i < count; i++) {
      const share = i / (count - 1);
      const [before, after] = [Math.max(0, i - 1) * 3, Math.min(count - 1, i + 1) * 3];
      along.set(
        points[after]! - points[before]!,
        points[after + 1]! - points[before + 1]!,
        points[after + 2]! - points[before + 2]!,
      );
      if (along.lengthSq() < 1e-6) along.set(1, 0, 0);
      along.normalize();
      // Straight down it has no side of its own: any will do, but always the same.
      side.set(-along.z, 0, along.x);
      if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(along, side).normalize();
      if (up.y < 0) up.negate();
      const [x, y, z] = [points[i * 3]!, points[i * 3 + 1]!, points[i * 3 + 2]!];
      if (i) long += Math.hypot(x - points[i * 3 - 3]!, y - points[i * 3 - 2]!, z - points[i * 3 - 1]!);
      const r = thick(share);
      color(share, long, this.color);
      const { r: red, g: green, b: blue } = this.color;
      const { x: sx, y: sy, z: sz } = side;
      const { x: ux, y: uy, z: uz } = up;
      for (let k = 0; k <= SIDES; k++) {
        const cos = COS[k]!;
        const sin = SIN[k]!;
        const v = this.vertex++;
        const p = v * 3;
        const q = v * 4;
        at[p] = x + sx * cos * r + ux * sin * r * tall;
        at[p + 1] = y + sy * cos * r + uy * sin * r * tall;
        at[p + 2] = z + sz * cos * r + uz * sin * r * tall;
        normals[p] = sx * cos + ux * sin;
        normals[p + 1] = sy * cos + uy * sin;
        normals[p + 2] = sz * cos + uz * sin;
        colors[p] = red;
        colors[p + 1] = green;
        colors[p + 2] = blue;
        weaves[q] = long;
        weaves[q + 1] = k / SIDES;
        weaves[q + 2] = weave;
        weaves[q + 3] = glow;
      }
    }
    for (let i = 0; i < count - 1; i++)
      for (let k = 0; k < SIDES; k++) {
        const a = first + i * (SIDES + 1) + k;
        const b = a + SIDES + 1;
        const c = this.corner;
        index[c] = a;
        index[c + 1] = index[c + 3] = a + 1;
        index[c + 2] = index[c + 5] = b;
        index[c + 4] = b + 1;
        this.corner += 6;
      }
  }

  end(): void {
    const { geometry } = this;
    geometry.setDrawRange(0, this.corner);
    this.mesh.visible = this.corner > 0;
    for (const name of ['position', 'normal', 'color', 'aWeave']) {
      const attribute = geometry.getAttribute(name) as THREE.BufferAttribute;
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.vertex * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    const index = geometry.index!;
    index.clearUpdateRanges();
    index.addUpdateRange(0, this.corner);
    index.needsUpdate = true;
  }
}

/** Twisted yarn, or a row of knitted stitches: painted light and shade, so that it is seen from far off. */
function yarn(): THREE.Material {
  const material = wool();
  material.side = THREE.DoubleSide;
  return patchShader(material, {
    name: 'loom-yarn',
    vertex: {
      after: {
        common: 'attribute vec4 aWeave;\nvarying vec4 vWeave;',
        begin_vertex: 'vWeave = aWeave;',
      },
    },
    fragment: {
      after: {
        common: 'varying vec4 vWeave;',
        color_fragment: `
  // Three strands, wound round one another.
  float strand = abs(fract(vWeave.x / 17. + vWeave.y * 2.) - .5) * 2.;
  float wound = mix(1.12, .42, pow(strand, 3.));
  // Stitches: little hearts in columns.
  float column = fract(vWeave.y * 10.) - .5;
  float row = abs(fract(vWeave.x / 13. + abs(column) * 1.1) - .5) * 2.;
  float knit = mix(1.12, .5, max(pow(row, 4.), pow(abs(column) * 2., 7.) * .75));
  float weave = vWeave.z < .5 ? wound : vWeave.z < 1.5 ? knit : 1.;
  diffuseColor.rgb *= weave;`,
        emissivemap_fragment: `
  totalEmissiveRadiance += diffuseColor.rgb * vWeave.w;`,
      },
    },
  });
}

/** Puts painted shapes together into one, so that they are drawn at once. */
export function together(
  parts: readonly (readonly [THREE.BufferGeometry, THREE.ColorRepresentation | undefined])[],
): THREE.BufferGeometry {
  const [at, normals, colors]: number[][] = [[], [], []];
  for (const [part, paint] of parts) {
    const flat = part.index ? part.toNonIndexed() : part;
    const place = flat.getAttribute('position');
    const color = paint === undefined ? undefined : new THREE.Color(paint).toArray();
    const own = flat.getAttribute('color');
    const normal = flat.getAttribute('normal');
    for (let i = 0; i < place.count; i++) {
      at!.push(place.getX(i), place.getY(i), place.getZ(i));
      normals!.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colors!.push(...(color ?? [own.getX(i), own.getY(i), own.getZ(i)]));
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(at!, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normals!, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(colors!, 3));
}

export const lathe = (profile: readonly (readonly [number, number])[], round = 28): THREE.BufferGeometry =>
  new THREE.LatheGeometry(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
    round,
  );

/** A ball of tufts: `many` soft points standing out of it, from one colour at the root to another at the tip. */
export function fluff(
  r: number,
  many: number,
  long: number,
  root: THREE.ColorRepresentation,
  tip: THREE.ColorRepresentation,
  wide = 1,
  round = 3,
): THREE.BufferGeometry {
  const [deep, light] = [new THREE.Color(root), new THREE.Color(tip)];
  const [at, normals, colors]: number[][] = [[], [], []];
  const push = (point: THREE.Vector3, normal: THREE.Vector3, color: THREE.Color): void => {
    at!.push(point.x, point.y, point.z);
    normals!.push(normal.x, normal.y, normal.z);
    colors!.push(color.r, color.g, color.b);
  };
  const ball = new THREE.IcosahedronGeometry(r, round).toNonIndexed();
  const place = ball.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const point = new THREE.Vector3().fromBufferAttribute(place, i);
    push(point, point.clone().normalize(), deep);
  }
  const half = r * Math.sqrt(12 / many) * 0.5 * wide;
  for (let i = 0; i < many; i++) {
    // Evenly all over it, each leaning its own way.
    const y = 1 - (2 * (i + 0.5)) / many;
    const angle = i * 2.39996;
    const flat = Math.sqrt(1 - y * y);
    const way = new THREE.Vector3(Math.cos(angle) * flat, y, Math.sin(angle) * flat);
    const lean = new THREE.Vector3(
      Math.sin(i * 12.9),
      Math.sin(i * 7.3) * 0.4,
      Math.cos(i * 4.1),
    ).multiplyScalar(0.3);
    const side = new THREE.Vector3().crossVectors(way, new THREE.Vector3(0.3, 1, 0.2)).normalize();
    const over = new THREE.Vector3().crossVectors(way, side);
    const end = way
      .clone()
      .add(lean)
      .normalize()
      .multiplyScalar(r + long * (0.75 + 0.5 * Math.abs(Math.sin(i * 3.7))));
    const foot = way.clone().multiplyScalar(r * 0.93);
    const corners = [0, 1, 2, 3].map((k) =>
      foot
        .clone()
        .addScaledVector(side, Math.cos((k * TAU) / 4) * half)
        .addScaledVector(over, Math.sin((k * TAU) / 4) * half),
    );
    for (let k = 0; k < 4; k++) {
      push(corners[k]!, way, deep);
      push(corners[(k + 1) % 4]!, way, deep);
      push(end, way, light);
    }
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(at!, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normals!, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(colors!, 3));
}

/** Many of one shape, placed anew for every picture. */
export class Many {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly spot = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly size = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    material: THREE.Material,
    most: number,
    casts = true,
  ) {
    this.mesh = new THREE.InstancedMesh(shape, material, most);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = casts;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  begin(): void {
    this.mesh.count = 0;
  }

  /** Turned round y first, then nodded and rolled. */
  put(
    [x, y, z]: readonly [number, number, number],
    [turn, nod, tip]: readonly [number, number, number],
    [sx, sy, sz]: readonly [number, number, number],
    color?: THREE.Color,
  ): void {
    const { mesh } = this;
    if (mesh.count >= mesh.instanceMatrix.count) return;
    this.quat.setFromEuler(this.euler.set(nod, turn, tip));
    this.matrix.compose(this.spot.set(x, y, z), this.quat, this.size.set(sx, sy, sz));
    if (color) mesh.setColorAt(mesh.count, color);
    mesh.setMatrixAt(mesh.count++, this.matrix);
  }

  end(): void {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
