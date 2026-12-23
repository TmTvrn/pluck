// The few shapes and materials every effect is made of.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import type { Power } from '../../model/index.ts';
import { facet, slab } from '../geometry/index.ts';
import { crystal, matte, steel } from '../materials/index.ts';
import { show, tint } from './debris.ts';
import { rippleHeightAt, withRipples } from '../ground/index.ts';

type P3 = readonly [number, number, number];
const cut = (p: readonly P3[]): THREE.BufferGeometry =>
  new ConvexGeometry(p.map((v) => new THREE.Vector3(...v)));
const stone = (p: readonly P3[]): THREE.BufferGeometry => facet(cut(p).scale(CUT, CUT, CUT));
const ring = (n: number, r: number, y: number, turn = 0): P3[] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
  });
const chisel = (sh: THREE.Shape, depth: number, bevel: number, seg = 2, curve = 6): THREE.BufferGeometry =>
  new THREE.ExtrudeGeometry(sh, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: seg,
    curveSegments: curve,
  }).rotateX(-Math.PI / 2);
const shape = (p: readonly (readonly [number, number])[]): THREE.Shape =>
  new THREE.Shape(p.map(([x, y]) => new THREE.Vector2(x, y)));

/** What is left of each cut when it bursts: a corner of the cube, a blade of the trillion, a needle, a wedge of the brilliant, a leaf of the clover. */
export const FRAGMENT: Record<Power, () => THREE.BufferGeometry> = {
  push: () =>
    stone([
      [-0.7, -0.7, -0.7],
      [0.9, -0.7, -0.7],
      [-0.7, 0.9, -0.7],
      [-0.7, -0.7, 0.9],
      [0.3, 0.3, -0.7],
      [-0.7, 0.4, 0.3],
      [0.4, -0.7, 0.35],
    ]),
  split: () =>
    stone([
      [0, 0.12, -1.2],
      [0.85, 0, 0.6],
      [-0.7, 0, 0.5],
      [0, 0.34, 0],
      [0.1, -0.3, 0.05],
    ]),
  bore: () =>
    stone([
      [0, 0, -1.7],
      [0.3, 0.1, -0.5],
      [-0.22, 0.24, -0.3],
      [0.05, -0.28, -0.4],
      [0.24, 0.1, 0.8],
      [-0.2, 0.05, 0.9],
      [0.02, 0.02, 1.4],
    ]),
  burst: () =>
    stone([
      [0, -0.9, 0],
      [0, 0.35, 0],
      [0.9, 0.12, 0.42],
      [0.9, 0.12, -0.42],
      [0.62, 0.42, 0.22],
      [0.62, 0.42, -0.22],
      [1, -0.05, 0],
    ]),
  mend: () =>
    stone([
      [-0.9, 0, 0],
      ...ring(7, 0.62, 0.16).map(([x, y, z]) => [x + 0.35, y, z] as const),
      ...ring(7, 0.62, -0.16).map(([x, y, z]) => [x + 0.35, y, z] as const),
      [0.3, 0.36, 0],
      [0.3, -0.36, 0],
    ]),
};
/** A crumb of rubber: no two sides alike, no hard edge. */
export function crumb(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const a = g.attributes.position!;
  const v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const k = 0.86 + 0.2 * Math.sin(v.x * 2.7 + 1) * Math.cos(v.y * 2.3) + 0.14 * Math.sin(v.z * 3.1 + 2);
    a.setXYZ(i, v.x * k * 1.12, v.y * k * 0.82, v.z * k);
  }
  return smooth(g);
}
/** A tuft: a few pinched folds, light enough to blow about. */
export function tuft(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const a = g.attributes.position!;
  const v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i);
    const k = 0.72 + 0.4 * Math.abs(Math.sin(v.x * 4 + v.y * 5));
    a.setXYZ(i, v.x * k, v.y * k * 0.55, v.z * k);
  }
  return smooth(g);
}
/** Normals of a sphere-like lump, so it reads as one soft body although its corners are not shared. */
function smooth(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geometry.attributes.position!;
  const n = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++)
    v.fromBufferAttribute(p, i)
      .normalize()
      .toArray(n, i * 3);
  geometry.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  return geometry;
}
/** A torn piece of a rubber wall, twenty units each way: soft corners, no two faces square. */
export const LUMP = 20;
export function lump(): THREE.BufferGeometry {
  const g = slab(LUMP, LUMP, LUMP, 6.5).translate(0, -LUMP / 2, 0);
  const a = g.attributes.position!;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    a.setXYZ(i, x * (1 + y * 0.014) + z * 0.16, y * (1 - x * 0.012), z * (1 - y * 0.01 + x * 0.008));
  }
  return g;
}
export const filing = (): THREE.BufferGeometry =>
  cut([
    [0, 0, -1],
    [0.16, 0.05, 0.1],
    [-0.12, 0.13, 0],
    [-0.04, -0.16, 0.05],
    [0, 0, 0.7],
  ]);

// ---- materials --------------------------------------------------------------
type Patch = (s: { vertexShader: string; fragmentShader: string }) => void;
function patched<T extends THREE.Material>(m: T, key: string, fn: Patch): T {
  const was = m.onBeforeCompile;
  const k = m.customProgramCacheKey;
  m.onBeforeCompile = (s, renderer) => {
    was.call(m, s, renderer);
    fn(s);
  };
  m.customProgramCacheKey = () => `${k.call(m)}+${key}`;
  return m;
}
/** Fragments are cut ten units across, so facets keep their bright edges at any size. */
export const CUT = 10;
export const shards = (color: string, lit: number, size = CUT): THREE.Material =>
  crystal({ color, lit, size });
export const crumbs = (): THREE.Material =>
  matte({ color: '#ffffff', feel: 'rubber', scale: 1.4, glow: '#c9a08c' });
export const fluff = (): THREE.Material =>
  matte({ color: '#ffffff', feel: 'flock', scale: 1.6, glow: '#d8b8b0' });
export const sparks = (): THREE.Material => {
  const m = steel(0.12);
  m.emissive = new THREE.Color('#ff9a4a');
  m.emissiveIntensity = 0.35;
  return m;
};

// ---- things redrawn from scratch every frame ---------------------------------
/** Cast plastic set in the ground, lit from under: amber when dark, burning when on. Colour and light are per piece. */
function lampStuff(): THREE.Material {
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.42,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.7,
  });
  return patched(m, 'lamp', (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLit;varying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=aLit;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLit;')
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n{float facing=saturate(dot(normal,normalize(vViewPosition)));totalEmissiveRadiance+=diffuseColor.rgb*diffuseColor.rgb*vLit*(.18+.7*facing*facing);diffuseColor.rgb*=mix(.3,.72,min(vLit,1.));}',
      );
  });
}
const m4 = new THREE.Matrix4();
const p3 = new THREE.Vector3();
const s3 = new THREE.Vector3();
const e3 = new THREE.Euler(0, 0, 0, 'YXZ');
const q4 = new THREE.Quaternion();
export class Stamp {
  private mesh: THREE.InstancedMesh;
  private lit: THREE.InstancedBufferAttribute;
  private n = 0;
  private static stuff: THREE.Material | undefined;
  constructor(
    scene: THREE.Object3D,
    geo: THREE.BufferGeometry,
    private cap: number,
    shadow = false,
  ) {
    Stamp.stuff ??= lampStuff();
    const mesh = (this.mesh = new THREE.InstancedMesh(geo, Stamp.stuff, cap));
    this.lit = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    geo.setAttribute('aLit', this.lit);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    for (const a of [mesh.instanceMatrix, mesh.instanceColor, this.lit]) a.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
  }
  begin(): void {
    this.n = 0;
  }
  /** angle: 0 up the screen, clockwise. lean tips it forward. */
  put(
    x: number,
    h: number,
    y: number,
    angle: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
    lit: number,
    lean = 0,
  ): void {
    if (this.n >= this.cap) return;
    const i = this.n++;
    m4.compose(
      p3.set(x, h + rippleHeightAt(x, y), y),
      q4.setFromEuler(e3.set(lean, -angle, 0)),
      s3.set(sx, sy, sz),
    ).toArray(this.mesh.instanceMatrix.array, i * 16);
    const c = tint(color);
    this.mesh.instanceColor!.setXYZ(i, c.r, c.g, c.b);
    this.lit.setX(i, lit);
  }
  end(): void {
    show(this.mesh, this.n);
    if (this.n) {
      this.lit.clearUpdateRanges();
      this.lit.addUpdateRange(0, this.n);
      this.lit.needsUpdate = true;
    }
  }
}
/** All point up the screen (-z) and stand on their own floor. */
export const STAMP = {
  chevron: (): THREE.BufferGeometry =>
    chisel(
      shape([
        [0, 9],
        [9.5, 0.5],
        [9.5, -6.5],
        [0, 2],
        [-9.5, -6.5],
        [-9.5, 0.5],
      ]),
      1.4,
      1.4,
    ),
  /** One unit long. */
  bar: (): THREE.BufferGeometry =>
    new THREE.CapsuleGeometry(0.5, 1, 2, 8).rotateX(Math.PI / 2).scale(1, 0.8, 0.5),
  /** A sixth of a ring of radius 1. */
  tooth: (): THREE.BufferGeometry => {
    const s = new THREE.Shape();
    const a = Math.PI / 6 - 0.09;
    s.absarc(0, 0, 1.1, Math.PI / 2 - a, Math.PI / 2 + a, false);
    s.absarc(0, 0, 0.84, Math.PI / 2 + a, Math.PI / 2 - a, true);
    return chisel(s, 0.1, 0.05, 2, 8);
  },
  /** The corner of a bracket, reaching in. */
  claw: (): THREE.BufferGeometry =>
    chisel(
      shape([
        [-1.4, 2],
        [2, 2],
        [2, -1.4],
        [0.9, -1.4],
        [0.9, 0.9],
        [-1.4, 0.9],
      ]),
      1.1,
      0.4,
    ),
  /** A splinter of danger, pointing. */
  wedge: (): THREE.BufferGeometry =>
    cut([
      [0, 0.3, -1.25],
      [0.85, 0.1, 0.55],
      [-0.85, 0.1, 0.55],
      [0, 0.75, 0.2],
      [0, 0.1, 0.15],
    ]),
  slab: (): THREE.BufferGeometry => new THREE.BoxGeometry(1, 1, 1),
};

/** Soft rubber rings: a fat bead that runs out along the ground and thins to nothing. */
export class Beads {
  private mesh: THREE.InstancedMesh;
  private a: THREE.InstancedBufferAttribute;
  private list: {
    x: number;
    y: number;
    h: number;
    from: number;
    to: number;
    wide: number;
    age: number;
    life: number;
    color: string;
  }[] = [];
  constructor(
    scene: THREE.Object3D,
    private cap = 14,
  ) {
    const N = 72;
    const K = 6;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= K; j++) pos.push((i / N) * Math.PI * 2, j / K, 0);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < K; j++) {
        const b = i * (K + 1) + j;
        idx.push(b, b + K + 1, b + 1, b + 1, b + K + 1, b + K + 2);
      }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    geometry.setIndex(idx);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    geometry.setAttribute('aBead', this.a);
    const mat = patched(
      withRipples(matte({ color: '#ffffff', feel: 'rubber', scale: 0.5, glow: '#e8c0a8' })),
      'bead',
      (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nattribute vec3 aBead;')
          .replace(
            '#include <beginnormal_vertex>',
            'float ba=position.x,bt=position.y*3.14159;vec3 bOut=vec3(cos(ba),0.,sin(ba));vec3 objectNormal=normalize(-bOut*cos(bt)*aBead.z+vec3(0.,sin(bt)*aBead.y,0.));',
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\ntransformed=bOut*(aBead.x-cos(bt)*aBead.y)+vec3(0.,sin(bt)*aBead.z,0.);',
          )
          .replace('vObj=position', 'vObj=transformed');
      },
    );
    const mesh = (this.mesh = new THREE.InstancedMesh(geometry, mat, cap));
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
  }
  clear(): void {
    this.list.length = 0;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  add(
    x: number,
    y: number,
    h: number,
    from: number,
    to: number,
    wide: number,
    life: number,
    color: string,
    delay = 0,
  ): void {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push({ x, y, h, from, to, wide, age: -delay, life, color });
  }
  update(dt: number): void {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const q = this.list[i]!;
      q.age += dt;
      if (q.age >= q.life) this.list.splice(i, 1);
    }
    for (const q of this.list) {
      if (q.age < 0) continue;
      const t = q.age / q.life;
      const e = 1 - (1 - t) ** 3;
      const w = q.wide * 0.72 * (1 - t) ** 0.75 * Math.min(1, 0.5 + t * 8);
      m4.makeTranslation(q.x, q.h + 1.5, q.y).toArray(this.mesh.instanceMatrix.array, n * 16);
      this.a.setXYZ(n, Math.max(w, q.from + (q.to - q.from) * e), w, w * 0.95);
      const c = tint(q.color);
      this.mesh.instanceColor!.setXYZ(n, c.r, c.g, c.b);
      n++;
    }
    show(this.mesh, n);
    if (n) this.a.needsUpdate = true;
  }
}
