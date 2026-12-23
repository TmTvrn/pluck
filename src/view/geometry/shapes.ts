// Shapes for toys: everything has thickness, soft bevels and few triangles.
// Convention: y is up, things stand on y = 0 unless said otherwise, and an angle of 0 points to -z
// (up the screen). Turn a mesh to simulation angle a with rotation.y = -a.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Power } from '../../model/index.ts';
import type { Surface } from '../../theme/index.ts';
import { SURFACE_ID } from '../materials/index.ts';
type G = THREE.BufferGeometry;
const V = THREE.Vector3;

/** Cut positions along one axis: tight at the rounded ends, `n` spans between. */
const cuts = (half: number, b: number, n: number, fine: number): number[] => {
  const e = (fine > 3 ? [0, 0.38, 0.72, 1] : fine > 2.5 ? [0, 0.6, 1] : [0, 1]).map(
    (t) => half - b * (1 - t),
  );
  const mid = Array.from({ length: Math.max(0, n - 1) }, (_, i) => (half - b) * (-1 + (2 * (i + 1)) / n));
  return [...e.map((v) => -v).reverse(), ...mid, ...e];
};
/** Rounded box centred on the origin; `bend` gives [x, z, turn] for a point along x. */
function rounded(
  w: number,
  h: number,
  d: number,
  b: number,
  nx: number,
  fine: number,
  bend?: (x: number, z: number) => [number, number, number],
): G {
  b = Math.min(b, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01);
  const H = [w / 2, h / 2, d / 2];
  const C = [cuts(H[0]!, b, nx, fine), cuts(H[1]!, b, 1, fine), cuts(H[2]!, b, 1, fine)];
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  for (const [ax, u, v] of [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
  ] as const)
    for (const side of [-1, 1]) {
      const base = pos.length / 3;
      const U = C[u]!;
      const W = C[v]!;
      for (const q of W)
        for (const p of U) {
          const a = [0, 0, 0];
          a[ax] = side * H[ax]!;
          a[u] = p;
          a[v] = q;
          const n = [0, 0, 0];
          let l = 0;
          for (let k = 0; k < 3; k++) {
            const c = Math.max(-H[k]! + b, Math.min(H[k]! - b, a[k]!));
            n[k] = a[k]! - c;
            a[k] = c;
            l += n[k]! ** 2;
          }
          l = Math.sqrt(l) || 1;
          let [x, y, z] = a.map((c, k) => c + (n[k]! / l) * b) as [number, number, number];
          let [mx, my, mz] = n.map((c) => c / l) as [number, number, number];
          if (bend) {
            const [bx, bz, t] = bend(x, z);
            const c = Math.cos(t);
            const s = Math.sin(t);
            x = bx;
            z = bz;
            [mx, mz] = [mx * c - mz * s, mx * s + mz * c];
          }
          pos.push(x, y, z);
          nor.push(mx, my, mz);
        }
      for (let j = 0; j < W.length - 1; j++)
        for (let i = 0; i < U.length - 1; i++) {
          const q = base + j * U.length + i;
          const r = q + U.length;
          if (side > 0) idx.push(q, q + 1, r + 1, q, r + 1, r);
          else idx.push(q, r + 1, q + 1, q, r, r + 1);
        }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setIndex(idx);
  return geometry;
}
/** A soft-edged block w (x) by h (y) by d (z), standing on y = 0. Small bevels get fewer steps. */
export const slab = (w: number, h: number, d: number, bevel = 5): G =>
  rounded(w, h, d, bevel, 1, bevel).translate(0, h / 2, 0);
/** A soft-edged slab of a circle: centre line at radius r, `thick` across, `half` radians each way from angle 0 (-z). Its origin is the circle's centre, so one cell shape serves a whole ring. */
export function arcSlab(r: number, thick: number, half: number, height: number, bevel = 5): G {
  const w = 2 * half * r;
  return rounded(w, height, thick, bevel, Math.max(2, Math.ceil(half * 10)), bevel, (x, z) => {
    const a = x / r;
    const q = r - z;
    return [Math.sin(a) * q, -Math.cos(a) * q, a];
  }).translate(0, height / 2, 0);
}
/** Spins a profile of [radius, height] corners about y (list it bottom to top along the outside), rounding each corner by up to `round`, or by a third value given with that corner. */
export function lathe(
  profile: readonly (readonly number[])[],
  round = 3,
  segments = 40,
): THREE.LatheGeometry {
  const P: THREE.Vector2[] = [];
  const p = profile.map((q) => new THREE.Vector2(q[0]!, q[1]!));
  p.forEach((q, i) => {
    const a = p[i - 1];
    const b = p[i + 1];
    const r = profile[i]![2] ?? round;
    if (!a || !b || r <= 0) {
      P.push(q);
      return;
    }
    const da = a.clone().sub(q);
    const db = b.clone().sub(q);
    const s = q.clone().addScaledVector(da.clone().normalize(), Math.min(r, da.length() * 0.48));
    const e = q.clone().addScaledVector(db.clone().normalize(), Math.min(r, db.length() * 0.48));
    const n = Math.min(r, da.length() * 0.48) > 5 ? 4 : r > 2.5 ? 3 : 2;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      P.push(
        new THREE.Vector2(
          (1 - t) ** 2 * s.x + 2 * t * (1 - t) * q.x + t * t * e.x,
          (1 - t) ** 2 * s.y + 2 * t * (1 - t) * q.y + t * t * e.y,
        ),
      );
    }
  });
  return new THREE.LatheGeometry(P, segments);
}
/** A tube of radius r along points, with rounded ends unless closed. */
export function tube(
  points: readonly THREE.Vector3[],
  r: number,
  closed = false,
  along = points.length * 4,
  around = 10,
): G {
  const curve = new THREE.CatmullRomCurve3(points as THREE.Vector3[], closed, 'centripetal');
  const t = new THREE.TubeGeometry(curve, along, r, around, closed);
  if (closed) return t;
  const cap = (p: THREE.Vector3): G => new THREE.SphereGeometry(r, around, 8).translate(p.x, p.y, p.z);
  return join([t, cap(points[0]!), cap(points[points.length - 1]!)]);
}
/** Merges plain geometries, keeping only position and normal. */
export function join(list: readonly G[]): G {
  const all = list.map((g) => {
    const geometry = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(geometry.attributes))
      if (k !== 'position' && k !== 'normal') geometry.deleteAttribute(k);
    return geometry;
  });
  const m = mergeGeometries(all);
  if (!m) throw new Error('join');
  return m;
}

/** One piece of a toy: a shape with its own colour and feel. `tint` lets instanceColor dye it. `foot` [how dark, up to what height] shades it where it meets the ground. */
export interface ToyPiece {
  g: G;
  color: THREE.ColorRepresentation;
  feel?: Surface;
  tint?: boolean;
  foot?: [number, number];
}
/** Fuses pieces into one geometry for matte({ color: '#fff', mixed: true }): a many-material toy in a single draw. */
export function fuse(pieces: readonly ToyPiece[]): G {
  const all = pieces.map((p) => {
    const g = join([p.g]);
    const y = g.attributes.position!;
    const n = y.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(p.color);
    for (let i = 0; i < n; i++) {
      const k = p.foot ? 1 - p.foot[0] * (1 - Math.min(1, Math.max(0, y.getY(i) / p.foot[1]))) : 1;
      col[i * 3] = c.r * k;
      col[i * 3 + 1] = c.g * k;
      col[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute(
      'aFeel',
      new THREE.BufferAttribute(new Float32Array(n).fill(SURFACE_ID[p.feel ?? 'rubber']), 1),
    );
    g.setAttribute('aTint', new THREE.BufferAttribute(new Float32Array(n).fill(p.tint ? 1 : 0), 1));
    return g;
  });
  const geometry = mergeGeometries(all);
  if (!geometry) throw new Error('fuse');
  return geometry;
}

/** Flat facets with bright cut edges: gives any low geometry the aEdge input that crystal() draws. */
export function facet(src: G): G {
  const geometry = src.index ? src.toNonIndexed() : src;
  const p = geometry.attributes.position!;
  const key = (i: number): string =>
    `${Math.round(p.getX(i) * 50)},${Math.round(p.getY(i) * 50)},${Math.round(p.getZ(i) * 50)}`;
  const sides = [
    [1, 2],
    [2, 0],
    [0, 1],
  ] as const;
  const keep: number[] = [];
  const a = new V();
  const b = new V();
  const c = new V();
  const n3 = new V();
  const normals: THREE.Vector3[] = [];
  for (let t = 0; t < p.count; t += 3) {
    a.fromBufferAttribute(p, t);
    b.fromBufferAttribute(p, t + 1).sub(a);
    c.fromBufferAttribute(p, t + 2).sub(a);
    n3.copy(b).cross(c);
    if (n3.length() < 1e-2) continue;
    keep.push(t);
    normals.push(n3.clone().normalize());
  }
  const edges = new Map<string, number[]>();
  const name = (i: number, j: number): string => {
    const q = key(i);
    const r = key(j);
    return q < r ? `${q}|${r}` : `${r}|${q}`;
  };
  keep.forEach((t, n) => {
    for (const [i, j] of sides) {
      const k = name(t + i, t + j);
      const l = edges.get(k);
      if (l) l.push(n);
      else edges.set(k, [n]);
    }
  });
  const pos = new Float32Array(keep.length * 9);
  const nor = new Float32Array(keep.length * 9);
  const edge = new Float32Array(keep.length * 12);
  keep.forEach((t, n) => {
    const v = [0, 1, 2].map((k) => new V().fromBufferAttribute(p, t + k));
    const nn = normals[n]!;
    const twice = v[1]!.clone().sub(v[0]!).cross(v[2]!.clone().sub(v[0]!)).length();
    for (let k = 0; k < 3; k++) {
      v[k]!.toArray(pos, n * 9 + k * 3);
      nn.toArray(nor, n * 9 + k * 3);
      const [i, j] = sides[k]!;
      const flat = edges.get(name(t + i, t + j))!.some((o) => o !== n && normals[o]!.dot(nn) > 0.999);
      const h = twice / v[i]!.distanceTo(v[j]!);
      for (let q = 0; q < 3; q++) edge[n * 12 + q * 4 + k] = flat ? 999 : q === k ? h : 0;
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('aEdge', new THREE.BufferAttribute(edge, 4));
  return out;
}
/** Merges facet() results. */
export function cluster(list: readonly G[]): G {
  const geometry = mergeGeometries(list as G[]);
  if (!geometry) throw new Error('cluster');
  return geometry;
}
type Ring = readonly (readonly [number, number, number])[];
/** Skins rings of equal count from top to bottom, capping both ends. Rings run anticlockwise seen from the top. */
function loft(rings: readonly Ring[]): G {
  const pos: number[] = [];
  const tri = (a: readonly number[], b: readonly number[], c: readonly number[]): void => {
    pos.push(...a, ...b, ...c);
  };
  const cap = (r: Ring, up: boolean): void => {
    const m = [0, 1, 2].map((k) => r.reduce((s, q) => s + q[k]!, 0) / r.length);
    r.forEach((q, i) => {
      const n = r[(i + 1) % r.length]!;
      if (up) tri(m, q, n);
      else tri(m, n, q);
    });
  };
  cap(rings[0]!, true);
  for (let k = 0; k < rings.length - 1; k++) {
    const a = rings[k]!;
    const b = rings[k + 1]!;
    a.forEach((q, i) => {
      const j = (i + 1) % a.length;
      tri(q, b[i]!, b[j]!);
      tri(q, b[j]!, a[j]!);
    });
  }
  cap(rings[rings.length - 1]!, false);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return geometry;
}
const ring = (n: number, y: number, r: number | ((a: number) => number), off = 0): Ring =>
  Array.from({ length: n }, (_, i) => {
    const a = -((i + off) / n) * Math.PI * 2;
    const q = typeof r === 'number' ? r : r(a);
    return [Math.sin(a) * q, y, -Math.cos(a) * q] as const;
  });
const gems = new Map<Power, G>();
/** The five cuts, about 30 units across, centred on the origin, shared (do not dispose). From above: a stepped square, a plump triangle, a long blade pointing to angle 0, a many-sided round with a star, and a four-lobed clover. */
export function gemShape(power: Power): G {
  const had = gems.get(power);
  if (had) return had;
  let g: G;
  if (power === 'push') {
    const oct = (y: number, h: number, c: number): Ring =>
      (
        [
          [c, -h],
          [h, -c],
          [h, c],
          [c, h],
          [-c, h],
          [-h, c],
          [-h, -c],
          [-c, -h],
        ] as const
      )
        .map(([x, z]) => [x, y, z] as const)
        .reverse();
    g = loft([oct(12, 7.5, 6), oct(8.5, 11.5, 9.6), oct(5, 14, 12), oct(-6, 14, 12), oct(-11, 10, 8)]);
  } else if (power === 'split') {
    const tri = (y: number, r: number, soft: number): Ring =>
      ring(12, y, (a) => {
        const k = Math.cos(3 * a);
        return r * (1 + 0.24 * k - soft * (1 - k) * 0.06);
      });
    g = loft([tri(8.5, 7.5, 0), tri(5.5, 11.5, 0.6), tri(1, 15.5, 1), tri(-1.6, 15.5, 1), tri(-10, 4, 0)]);
  } else if (power === 'bore') {
    const hex = (z: number, r: number): Ring =>
      Array.from({ length: 6 }, (_, i) => {
        const a = ((i + 0.5) / 6) * Math.PI * 2;
        return [Math.cos(a) * r, Math.sin(a) * r * 1.05, z] as const;
      });
    g = loft([hex(25, 0.8), hex(17, 6), hex(3, 8.2), hex(-9, 7.4), hex(-30, 0.5)]);
  } else if (power === 'burst') {
    const main = (a: number): boolean => Math.abs(Math.sin(4 * a)) < 0.1;
    g = loft([
      ring(16, 9.5, (a) => (main(a) ? 7.6 : 7.6 * Math.cos(Math.PI / 8))),
      ring(16, 6.6, (a) => (main(a) ? 11 : 12)),
      ring(16, 1.6, 15.5, 0.5),
      ring(16, -1, 15.5, 0.5),
      ring(16, -12, 2),
    ]);
  } else {
    const clover = (y: number, r: number, k: number): Ring =>
      ring(24, y, (a) => r * (1 - k + k * Math.abs(Math.cos(2 * a)) ** 0.7));
    g = loft([
      clover(8.5, 8, 0.4),
      clover(6, 13, 0.42),
      clover(1.5, 17, 0.42),
      clover(-3, 16.4, 0.42),
      clover(-9, 8, 0.3),
    ]);
  }
  g = facet(g);
  g.computeBoundingSphere();
  gems.set(power, g);
  return g;
}
/** One upright crystal spar with a skewed, cut tip. Stands on y = 0. */
export function spar(length: number, width: number, sides = 6, seed = 1): G {
  const q = (i: number): number => {
    const s = Math.sin((seed * 13.7 + i * 7.1) * 12.9898) * 43758.5453;
    return s - Math.floor(s);
  };
  const tip = Math.min(length * 0.6, width * (1.1 + q(1)));
  const lx = (q(2) - 0.5) * width * 0.7;
  const lz = (q(3) - 0.5) * width * 0.7;
  const r = (y: number, k: number, x = 0, z = 0, tilt = 0): Ring =>
    Array.from({ length: sides }, (_, i) => {
      const a = -((i + 0.3 * q(20 + i)) / sides) * Math.PI * 2;
      const w = (0.82 + 0.3 * q(10 + i)) * width * k;
      const c = Math.sin(a) * w;
      const d = -Math.cos(a) * w;
      return [c + x, y + tilt * (c * (q(4) - 0.5) + d * (q(5) - 0.5)), d + z] as const;
    });
  return facet(
    loft([r(length, 0.16, lx, lz), r(length - tip, 0.86, 0, 0, 1.1), r(length * 0.45, 1), r(0, 0.86)]),
  );
}

/** Soft contact shadows for things that hover or move, all in one draw. Each frame: begin(), put() each one, end(). */
export class Blobs {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new V(0, 1, 0);
  private p = new V();
  private s = new V();
  private dark: THREE.InstancedBufferAttribute;
  constructor(
    scene: THREE.Object3D,
    private max = 96,
    color: THREE.ColorRepresentation = '#08040c',
  ) {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      uniforms: { uC: { value: new THREE.Color(color) } },
      vertexShader:
        'attribute float aLit;varying vec2 vP;varying float vA;void main(){vP=position.xz;vA=aLit;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
      fragmentShader:
        'uniform vec3 uC;varying vec2 vP;varying float vA;void main(){float d=length(vP);gl_FragColor=vec4(uC,vA*pow(max(0.,1.-d),1.6));}',
    });
    const g = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
    g.setAttribute(
      'aLit',
      (this.dark = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(
        THREE.DynamicDrawUsage,
      )),
    );
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  begin(): void {
    this.n = 0;
  }
  /** Radii rx (across) and rz (along angle), at ground height h, darkness 0..1. */
  put(x: number, z: number, rx: number, dark = 0.5, h = 0, rz = rx, angle = 0): void {
    if (this.n >= this.max) return;
    this.m.compose(
      this.p.set(x, h + 0.6, z),
      this.q.setFromAxisAngle(this.up, -angle),
      this.s.set(rx, 1, rz),
    );
    this.mesh.setMatrixAt(this.n, this.m);
    this.dark.array[this.n++] = dark;
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dark.needsUpdate = true;
  }
}
