// What grows here. Nothing in this file has a name in our world; the names are what it does.
// Everything is instanced over the whole world and only what is near the view is sent.
import * as THREE from 'three';
import { seededRandom } from '../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import {
  WELL_DISH,
  LAND_SPECS,
  PART_SPECS,
  makeRails,
  landAt,
  distanceOutside,
} from '../../sim/layout/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import type { ToyPiece } from '../geometry/index.ts';
import { cluster, facet, fuse, spar, lathe as fullLathe, tube as fullTube } from '../geometry/index.ts';
import { crystal, matte } from '../materials/index.ts';
import type { Frame, Footprint } from '../stage/index.ts';
import { measureFootprint, isWithin } from '../stage/index.ts';
import { AWAKENING_GLSL, AWAKENING_UNIFORMS } from '../ground/index.ts';
import {
  LAND_IDS,
  castLandAt,
  groundAt,
  reliefAt,
  near2,
  nearest,
  makeRelief,
  valueNoise,
} from '../ground/index.ts';
type G = THREE.BufferGeometry;
const V = THREE.Vector3;
const TAU = Math.PI * 2;

/** Roots a material in the land: it fades while still, leaps as the wave passes, then sways or turns. `parts`: soft things that lie down as you pass. */
function rooted<T extends THREE.Material>(
  m: T,
  o: { sway?: number; turn?: number; lift?: number; parts?: boolean; chime?: boolean },
): T {
  const was = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  const f = (n: number): string => n.toFixed(4);
  const move = /* glsl */ `{vec3 at=(modelMatrix*instanceMatrix[3]).xyz;float e;int n=landAt(at.xz,e);vec2 wk=wakeAt(at.xz,n);float ph=dot(at.xz,vec2(.0137,.0191));float size=length(instanceMatrix[1].xyz);float up=max(0.,transformed.y);
transformed*=1.+wk.y*vec3(-.12,.75,-.12);
${o.turn ? `{float a=uTime*${f(o.turn)}*wk.x*(fract(ph*7.3)>.5?1.:-1.)+wk.y*1.5;float c=cos(a),s=sin(a);transformed.xz=mat2(c,s,-s,c)*transformed.xz;}` : ''}
${o.lift ? `transformed.y+=(${f(o.lift)}*(.6+.4*sin(uTime*.9+ph*9.))*wk.x+wk.y*30.)/size;` : ''}
${o.sway ? `{float b=up*up*${f(o.sway)}*(.25+wk.x);transformed.x+=b*sin(uTime*1.25+ph*6.+at.x*.006);transformed.z+=b*.7*cos(uTime*1.02+ph*5.+at.z*.006);}` : ''}
${o.parts ? `{vec2 d=at.xz-uTop.xy;float l=length(d)+.01;float k=1.-smoothstep(uTop.w*.45,uTop.w*1.25,l);vec2 g=(vec4(d.x/l,0.,d.y/l,0.)*instanceMatrix).xz/(size*size);transformed.xz+=g*k*up*(1.1+.3*sin(uTime*30.+ph*20.));transformed.y*=1.-.55*k;}` : ''}
COLOUR}
#include <project_vertex>`;
  m.onBeforeCompile = (s, renderer) => {
    was.call(m, s, renderer);
    Object.assign(s.uniforms, AWAKENING_UNIFORMS);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${AWAKENING_GLSL}`)
      .replace(
        '#include <project_vertex>',
        move.replace(
          'COLOUR',
          `vColor.rgb=wakeColour(vColor.rgb,n,wk);${o.chime ? 'float ring=pow(max(0.,sin(uTime*.7-length(at.xz-uLand[n].xy)*.0055+ph*2.)),18.);vLit+=wk.x*(.1+.75*ring)+wk.y*.8;' : 'vLit+=wk.y*.25;'}`,
        ),
      );
  };
  m.customProgramCacheKey = () => `${key.call(m)}+root${JSON.stringify(o)}`;
  return m;
}
const col = (c: string, k = 0, to = '#ffffff'): string =>
  `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;
const v = (x: number, y: number, z: number): THREE.Vector3 => new V(x, y, z);
/** 1 for play, less for the same shape seen from very far. */
let detail = 1;
const some = (n: number, least: number): number => Math.max(least, Math.round(n * detail));
const lathe = (p: readonly (readonly number[])[], round: number, n: number): G =>
  fullLathe(
    detail < 1 ? p.map(([a, b]) => [a!, b!]) : p,
    detail < 1 ? 0 : round,
    some(n, detail < 0.4 ? 4 : 7),
  );
const tube = (p: readonly THREE.Vector3[], r: number, closed: boolean, along: number, around: number): G =>
  fullTube(p, r, closed, some(along, 5), some(around, 5));
const hoop = (r: number, t: number, around: number, n: number, arc = TAU): G =>
  new THREE.TorusGeometry(r, t, some(around, 4), some(n, 7), arc);
const ball = (r: number, x: number, y: number, z: number, sy = 1, seg = 16): G =>
  new THREE.SphereGeometry(r, some(seg, 6), some(seg * 0.6, 3)).scale(1, sy, 1).translate(x, y, z);
/** A cluster of spars leaning out from one seat. */
function druse(n: number, len: number, wide: number, seed: number, sides = 6): G {
  const q = seededRandom(seed);
  return cluster(
    Array.from({ length: n }, (_, i) => {
      const a = i * 2.4 + q();
      const d = Math.sqrt(i / n);
      const l = len * (1.05 - d * 0.62) * (0.75 + q() * 0.5);
      const w = wide * (0.7 + q() * 0.6) * (1 - d * 0.35);
      return spar(l, w, sides, seed * 7 + i).applyMatrix4(
        new THREE.Matrix4().compose(
          v(Math.sin(a) * d * wide * 2.3, -4, -Math.cos(a) * d * wide * 2.3),
          new THREE.Quaternion().setFromAxisAngle(v(-Math.cos(a), 0, -Math.sin(a)).normalize(), -d * 0.85),
          v(1, 1, 1),
        ),
      );
    }),
  );
}
/** Cubes grown through each other. */
function cubes(n: number, size: number, seed: number): G {
  const q = seededRandom(seed);
  return cluster(
    Array.from({ length: n }, (_, i) => {
      const s = size * (1 - (i / n) * 0.6) * (0.8 + q() * 0.4);
      const a = i * 2.4;
      const d = i ? size * (0.35 + 0.5 * q()) : 0;
      return facet(
        new THREE.BoxGeometry(s, s, s)
          .rotateX(q() * 0.9)
          .rotateZ(q() * 0.9)
          .rotateY(q() * 3)
          .translate(Math.sin(a) * d, s * 0.35 + (i ? 0 : size * 0.12), Math.cos(a) * d),
      );
    }),
  );
}
/** Flat blades fanned from one line. */
function blades(n: number, len: number, wide: number, seed: number): G {
  const q = seededRandom(seed);
  return cluster(
    Array.from({ length: n }, (_, i) => {
      const t = (i / (n - 1) - 0.5) * 2;
      return spar(len * (1 - Math.abs(t) * 0.45) * (0.85 + q() * 0.3), wide, 4, seed * 5 + i)
        .scale(1, 1, 0.42)
        .rotateZ(-t * 0.72)
        .rotateY((q() - 0.5) * 0.5)
        .translate(t * wide * 1.5, -4, (q() - 0.5) * wide);
    }),
  );
}
const S = LAND_LOOK.suede;
const GI = LAND_LOOK.gill;
const PI = LAND_LOOK.pith;
const MA = LAND_LOOK.marrow;
const TE = LAND_LOOK.tendon;
const shapes = {
  // Suede. Fat pile-covered loops that dive in and out of the ground, buttoned in sea glass.
  loop: (): G =>
    fuse([
      {
        g: tube(
          [v(-44, -18, 6), v(-40, 26, 2), v(-14, 60, -4), v(16, 52, 2), v(34, 24, 8), v(40, -18, 4)],
          17,
          false,
          20,
          10,
        ),
        color: col(S.ridge, 0.06),
        feel: 'flock',
        foot: [0.62, 46],
      },
      {
        g: tube(
          [v(14, -16, -26), v(20, 12, -22), v(38, 26, -6), v(52, 12, 14), v(56, -16, 20)],
          11,
          false,
          14,
          9,
        ),
        color: col(S.vein, 0.05),
        feel: 'flock',
        foot: [0.6, 26],
      },
      { g: hoop(17.5, 4.2, 7, 18).rotateX(1.35).translate(-42, 17, 3), color: S.hold },
      { g: hoop(17.5, 4.2, 7, 18).rotateX(1.45).rotateZ(0.3).translate(35, 21, 7), color: S.hold },
    ]),
  stack: (): G =>
    fuse(
      [
        [21, 0],
        [35, 15],
        [15, 40],
        [27, 51],
      ].map(([r, y], i) => ({
        g: lathe(
          [
            [0, y! - 2],
            [r! * 0.72, y!],
            [r!, y! + r! * 0.36],
            [r! * 0.62, y! + r! * 0.78],
            [0, y! + r! * 0.68],
          ],
          5,
          16,
        ).translate(i * i * 1.4, 0, -i * 2),
        color: col(i % 2 ? S.ridge : S.vein, i * 0.08, S.accent),
        feel: 'flock' as const,
        foot: [0.5, 24] as [number, number],
      })),
    ),
  pile: (): G =>
    fuse(
      [
        [0, 0, 15, 4.4],
        [7, 5, 11, 3.8],
        [-6, 6, 9, 3.6],
        [-7, -5, 12, 4],
        [5, -8, 8, 3.4],
      ].map(([x, z, h, r], i) => ({
        g: lathe(
          [
            [r! * 0.8, -2],
            [r!, h! * 0.6],
            [r! * 0.75, h! * 0.95],
            [0, h!],
          ],
          0,
          6,
        )
          .rotateZ(-x! * 0.045)
          .rotateX(z! * 0.045)
          .translate(x!, 0, z!),
        color: col(S.vein, 0.3 + i * 0.14, S.ridge),
        feel: 'flock' as const,
        foot: [0.7, 10] as [number, number],
      })),
    ),
  // Gill. Ribbed bellows, leaning to listen, and long pleated lips.
  bellows: (): G => {
    const b: ToyPiece[] = [];
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const r = (17 + 13 * Math.abs(Math.sin(i * 1.15 + 0.7))) * (1 - t * 0.2);
      const g = lathe(
        [
          [r * 0.55, 0],
          [r, 4],
          [r, 7],
          [r * 0.5, 11],
        ],
        0,
        18,
      )
        .rotateZ(-0.05 * i)
        .translate(i * i * 0.75, i * 10.5, 0);
      b.push({ g, color: col(GI.mid, 0.25 + 0.55 * t, GI.ridge), foot: [0.45, 34] });
    }
    b.push(
      {
        g: lathe(
          [
            [0, 10],
            [9, 6],
            [19, 9],
            [24, 17],
            [20, 20],
            [15, 14],
            [0, 5],
          ],
          2,
          24,
        )
          .rotateZ(-0.5)
          .translate(39, 78, 0),
        color: GI.ridge,
      },
      { g: ball(8, 45, 89, 0, 0.8), color: GI.hold },
    );
    return fuse(b);
  },
  pleat: (): G =>
    fuse(
      Array.from({ length: 9 }, (_, i) => {
        const t = i / 8 - 0.5;
        const h = 52 * (1 - 3 * t * t) + 8;
        return {
          g: hoop(h * 0.5, 5.2, 7, 14, Math.PI)
            .scale(1, 1.25, 1)
            .rotateY(quarterish(t))
            .translate(t * 128, -2, Math.sin(t * 5) * 14),
          color: col(GI.vein, 0.75 * (1 - 2 * Math.abs(t)), GI.ridge),
          foot: [0.6, 28] as [number, number],
        };
      }),
    ),
  lip: (): G =>
    fuse(
      [0, 1, 2].map((i) => ({
        g: hoop(8 + i * 5, 2.1, 6, 14, Math.PI)
          .rotateY(0.3 * i)
          .translate(0, 0, (i - 1) * 6),
        color: col(GI.vein, 0.2 + i * 0.3, GI.ridge),
        foot: [0.5, 8] as [number, number],
      })),
    ),
  // Pith. Washers of foam threaded on a leaning rubber rod, and cups that each keep one thing safe.
  crust: (): G => {
    const p: ToyPiece[] = [
      { g: tube([v(0, -12, 0), v(6, 40, 2), v(16, 88, 6)], 5.5, false, 6, 7), color: PI.hold },
    ];
    const w: [number, number, number][] = [
      [19, 17, 0],
      [31, 9, 19],
      [15, 15, 30],
      [42, 14, 47],
      [22, 9, 63],
    ];
    w.forEach(([r, h, y], i) => {
      const hole = 9 + (i % 2) * 3;
      p.push({
        g: lathe(
          [
            [r - 4, 0, 0],
            [r, h * 0.5, 5],
            [r - 4, h, 0],
            [hole, h, 0],
            [hole, h * 0.3, 0],
          ],
          2.5,
          14,
        )
          .rotateZ(-0.05 - i * 0.075)
          .rotateY(i)
          .translate(y * 0.16, y, i),
        color: i % 2 ? col(PI.ridge, i * 0.1) : col(PI.deep, i * 0.14, PI.accent),
        feel: 'pores',
        foot: [0.45, 24],
      });
    });
    p.push({ g: ball(9, 17, 92, 6), color: PI.hold });
    return fuse(p);
  },
  blister: (): G =>
    fuse(
      (
        [
          [27, 0, 0, 0.1],
          [17, 37, 13, -0.35],
          [12, 6, 36, 0.4],
        ] as const
      ).flatMap(([r, x, z, lean], i): ToyPiece[] => [
        {
          g: lathe(
            [
              [r * 0.45, 0],
              [r, r * 0.5],
              [r * 0.92, r * 1.12],
              [r * 0.7, r * 1.12],
              [r * 0.66, r * 0.6, 0],
              [0, r * 0.34],
            ],
            2.5,
            14,
          )
            .rotateZ(lean)
            .translate(x, -2, z),
          color: i === 1 ? PI.deep : col(PI.ridge, i * 0.12),
          feel: 'pores',
          foot: [0.42, r * 0.7],
        },
        { g: ball(r * 0.5, x - lean * r * 0.7, r * 0.82, z, 1, 11), color: PI.hold },
      ]),
    ),
  crumb: (): G =>
    fuse(
      [
        [8, 0, 0],
        [5.5, 13, 5],
        [4, -5, 12],
      ].map(([r, x, z], i) => ({
        g: hoop(r!, r! * 0.46, 6, 12)
          .rotateX(Math.PI / 2 + 0.2 * (i - 1))
          .translate(x!, r! * 0.34, z!),
        color: i === 1 ? PI.hold : PI.ridge,
        feel: 'pores' as const,
        foot: [0.35, 5] as [number, number],
      })),
    ),
  // Marrow. Bone that has forgotten which body it was for, and bisque drops stacked while soft.
  bone: (): G =>
    fuse([
      {
        g: tube(
          [v(-52, -14, 0), v(-46, 34, 6), v(-20, 58, 0), v(12, 46, -8), v(30, 66, 0), v(38, 96, 8)],
          9.5,
          false,
          20,
          8,
        ),
        color: MA.ridge,
        feel: 'plaster',
        foot: [0.55, 40],
      },
      {
        g: tube([v(12, 46, -8), v(26, 26, -14), v(30, -14, -18)], 8, false, 8, 8),
        color: MA.ridge,
        feel: 'plaster',
        foot: [0.55, 40],
      },
      {
        g: tube([v(-20, 58, 0), v(-26, 36, 22), v(-18, -14, 34)], 7, false, 8, 8),
        color: MA.ridge,
        feel: 'plaster',
        foot: [0.55, 40],
      },
      { g: ball(15, 38, 98, 8, 0.86, 14), color: MA.ridge, feel: 'plaster' },
      { g: ball(13, -20, 59, 0, 1, 12), color: MA.ridge, feel: 'plaster' },
    ]),
  drop: (): G =>
    fuse(
      [
        [15, 0, 0.9],
        [31, 20, 0.62],
        [12, 50, 1],
        [21, 68, 0.7],
      ].map(([r, y, k], i) => ({
        g: ball(r!, i * i * 1.6, y! + r! * 0.6 * k!, i * 1.5, k!, 16),
        color: i % 2 ? col(MA.vein, 0.1) : i ? MA.toyB : MA.deep,
        feel: 'rubber' as const,
        foot: [0.5, 24] as [number, number],
      })),
    ),
  bead: (): G =>
    fuse(
      [
        [7, 0, 0],
        [4.5, 10, 3],
        [3.2, 3, 11],
      ].map(([r, x, z]) => ({
        g: ball(r!, x!, r! * 0.45, z!, 0.75, 12),
        color: col(MA.vein, 0.15, MA.deep),
        feel: 'rubber' as const,
        foot: [0.4, 5] as [number, number],
      })),
    ),
  // Tendon. Cords pulled taut out of the slate, bound where they cross.
  cord: (): G => {
    const b: ToyPiece[] = [];
    for (let k = 0; k < 3; k++)
      b.push({
        g: tube(
          Array.from({ length: 9 }, (_, i) => {
            const t = i / 8;
            const a = t * 7 + (k * TAU) / 3;
            const w = 7 + 9 * Math.abs(t - 0.5);
            return v(
              (t - 0.5) * 150 + Math.cos(a) * w * 0.3,
              Math.sin(t * Math.PI) * 74 - 14 + Math.sin(a) * w,
              Math.cos(a) * w,
            );
          }),
          6.2,
          false,
          26,
          7,
        ),
        color: col(TE.ridge, k * 0.14, TE.deep),
        feel: 'weave',
        foot: [0.6, 40],
      });
    for (const x of [-34, 34])
      b.push({
        g: hoop(15.5, 5, 10, 20)
          .rotateY(Math.PI / 2 + x * 0.018)
          .translate(x, 48, 0),
        color: TE.hold,
      });
    return fuse(b);
  },
  knot: (): G =>
    fuse([
      {
        g: new THREE.TorusKnotGeometry(22, 8.5, some(60, 30), some(8, 5), 2, 3)
          .rotateX(1.2)
          .translate(0, 22, 0),
        color: TE.ridge,
        feel: 'weave',
        foot: [0.6, 34],
      },
      {
        g: lathe(
          [
            [40, 0],
            [36, 7],
            [18, 11],
            [0, 11],
          ],
          4,
          20,
        ),
        color: col(TE.mid, 0.2),
        feel: 'hide',
        foot: [0.4, 8],
      },
    ]),
  stitch: (): G =>
    fuse(
      [-1, 0, 1].map((i) => ({
        g: tube([v(i * 8 - 3, -3, -9), v(i * 8, 7, 0), v(i * 8 + 3, -3, 9)], 2, false, 8, 6),
        color: TE.ridge,
        feel: 'weave' as const,
        foot: [0.5, 6] as [number, number],
      })),
    ),
};
function quarterish(t: number): number {
  return Math.PI / 2 + t * 0.9;
}
type ShapeId = keyof typeof shapes;
/** For each land: tall things for the wilds (kind, share), small things for open ground, and how its crystal grows. */
const FLORA: Record<Exclude<LandId, 'plaster'>, { tall: [ShapeId, ShapeId]; low: ShapeId }> = {
  suede: { tall: ['loop', 'stack'], low: 'pile' },
  gill: { tall: ['bellows', 'pleat'], low: 'lip' },
  pith: { tall: ['crust', 'blister'], low: 'crumb' },
  marrow: { tall: ['bone', 'drop'], low: 'bead' },
  tendon: { tall: ['cord', 'knot'], low: 'stitch' },
};
const GEMS: Record<Exclude<LandId, 'plaster'>, () => G> = {
  suede: () => druse(9, 92, 12, 3),
  gill: () => druse(13, 118, 6.5, 5, 5),
  pith: () => cubes(7, 44, 9),
  marrow: () => blades(7, 104, 15, 11),
  tendon: () => druse(6, 120, 13, 17, 4),
};

interface Plant {
  x: number;
  y: number;
  z: number;
  turn: number;
  size: number;
  tint: THREE.Color;
  pitch: number;
  roll: number;
}
class Bed {
  readonly plants: Plant[] = [];
  private mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler(0, 0, 0, 'YXZ');
  private p = new V();
  private s = new V();
  constructor(
    scene: THREE.Object3D,
    private g: G,
    mat: THREE.Material,
    private cap: number,
    private far: number,
    private shadow: boolean,
    private rough: G = g,
  ) {
    this.mesh = new THREE.InstancedMesh(g, mat, cap);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  get size(): number {
    return this.g.attributes.position!.count / 3;
  }
  /** Sends the plants near the view. Called when the view has moved a good step, not every frame. */
  gather(o: Footprint, most: number): void {
    let n = 0;
    const across = o.x1 - o.x0;
    const small = across > this.far;
    const back = across > 2700;
    this.mesh.castShadow = this.shadow && across < 4000;
    this.mesh.geometry = back ? this.rough : this.g;
    const cap = Math.min(this.cap, most);
    for (const p of this.plants) {
      if (n >= cap || small) break;
      if (!isWithin(o, p.x, p.z, p.size * 40)) continue;
      this.m.compose(
        this.p.set(p.x, p.y, p.z),
        this.q.setFromEuler(this.e.set(p.pitch, p.turn, p.roll)),
        this.s.setScalar(p.size),
      );
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n++, p.tint);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
export class Growths {
  private beds: Bed[] = [];
  private foot: Footprint = { x0: 0, x1: 0, y0: 0, y1: 0 };
  private had: Footprint = { x0: 1e9, x1: 1e9, y0: 0, y1: 0 };
  constructor(scene: THREE.Object3D) {
    const tallM = rooted(matte({ color: '#fff', mixed: true, scale: 0.3 }), { sway: 0.0011 });
    const lowM = rooted(matte({ color: '#fff', mixed: true, scale: 0.45 }), { sway: 0.006, parts: true });
    const gemM = rooted(crystal({ color: '#ffffff', deep: '#6a5f92', size: 26 }), {
      turn: 0.22,
      chime: true,
    });
    const loose = rooted(crystal({ color: '#ffffff', deep: '#6a5f92', size: 14 }), {
      turn: 0.9,
      lift: 34,
      chime: true,
    });
    const pane = rooted(crystal({ color: '#ffffff', deep: '#4a3f78', size: 34 }), { chime: true });
    const solid = Object.keys(FLORA) as (keyof typeof FLORA)[];
    const bed: Partial<Record<string, Bed>> = {};
    const add = (
      k: string,
      g: G,
      m: THREE.Material,
      cap: number,
      far: number,
      shadow: boolean,
      rough?: G,
    ): void => {
      this.beds.push((bed[k] = new Bed(scene, g, m, cap, far, shadow, rough)));
    };
    for (const id of solid) {
      for (const t of FLORA[id].tall) {
        detail = 0.45;
        const rough = shapes[t]();
        detail = 1;
        add(t, shapes[t](), tallM, 130, 1e9, true, rough);
      }
      detail = 0.35;
      const rough = shapes[FLORA[id].low]();
      detail = 1;
      add(FLORA[id].low, shapes[FLORA[id].low](), lowM, 240, 4200, false, rough);
      add(`${id}*`, GEMS[id](), gemM, 110, 1e9, true);
    }
    add(
      'chip',
      cluster([
        spar(30, 6, 5, 2).translate(0, -15, 0).rotateZ(0.2),
        spar(18, 5, 5, 8).rotateX(2.8).translate(3, 2, 2),
      ]),
      loose,
      160,
      5200,
      true,
    );
    // Panes: crystal polished flush with the floor, so the ground itself has depth.
    add(
      'pane',
      facet(new THREE.CylinderGeometry(30, 38, 9, 7, 1).scale(1, 1, 0.78).translate(0, -2.2, 0)),
      pane,
      300,
      1e9,
      false,
    );
    const q = seededRandom(77);
    const lieAt = makeRelief();
    const accent = Object.fromEntries(
      LAND_IDS.map((landId) => [landId, new THREE.Color(LAND_LOOK[landId].accent)]),
    ) as Record<LandId, THREE.Color>;
    const plain = new THREE.Color(1, 1, 1);
    const kind = (x: number, y: number): keyof typeof FLORA => {
      const landId = LAND_IDS[nearest(x, y)]!;
      if (landId !== 'plaster') return landId;
      const l = LAND_SPECS.find((o) => o.id === 'plaster')!;
      return LAND_IDS[castLandAt(x - l.x, y - l.y)] as keyof typeof FLORA;
    };
    const put = (k: string, x: number, y: number, size: number, sink = 0, tint = plain, lean = 0): void => {
      bed[k]!.plants.push({
        x,
        y: groundAt(x, y) - sink,
        z: y,
        turn: q() * TAU,
        size,
        tint,
        pitch: (q() - 0.5) * lean,
        roll: (q() - 0.5) * lean,
      });
    };
    const shade = (c: THREE.Color): THREE.Color =>
      c.clone().offsetHSL((q() - 0.5) * 0.05, 0, (q() - 0.5) * 0.14);
    // The wilds: thickets with bare ground between, biggest just past the edge where they frame the table.
    for (let i = 0; i < 9000; i++) {
      const x = -4600 + q() * 9200;
      const y = -5300 + q() * 9700;
      const o = distanceOutside(x, y);
      if (o < 46 || o > 1050) continue;
      if (valueNoise(x / 330, y / 330, 81) < 0.52 + o / 4200) continue;
      nearest(x, y);
      if (near2.edge < 60) continue;
      const id = kind(x, y);
      const f = FLORA[id];
      const big = (0.75 + q() * 0.75) * (o < 180 ? 0.62 : 1) * (1 + Math.min(o, 700) / 800);
      const roll = q();
      if (roll < 0.34) put(f.tall[0], x, y, big, 6);
      else if (roll < 0.66) put(f.tall[1], x, y, big, 5);
      else if (roll < 0.88) put(`${id}*`, x, y, big * 0.95, 8, shade(accent[id]), 0.3);
      else if (o < 500) put('chip', x, y, 0.8 + q() * 0.9, -26, shade(accent[id]), 0.6);
    }
    // Open ground: small soft things in drifts, and panes; never where anything rolls, rides or stands.
    const rails = makeRails();
    const clear = (x: number, y: number, m: number): boolean => {
      for (const rail of rails) {
        const d = Math.hypot(x - rail.x, y - rail.y);
        if (rail.spiral ? d < rail.r + m : Math.abs(d - rail.r) < m) return false;
        if (rail.holdId && d < rail.r + m) return false;
      }
      for (const part of PART_SPECS) {
        const r = (part.kind === 'well' ? part.r * WELL_DISH : part.r) + m;
        const dx = part.x2 - part.x;
        const dy = part.y2 - part.y;
        const t = Math.min(
          1,
          Math.max(0, ((x - part.x) * dx + (y - part.y) * dy) / (dx * dx + dy * dy || 1)),
        );
        if (Math.hypot(x - part.x - dx * t, y - part.y - dy * t) < r) return false;
      }
      return true;
    };
    for (let i = 0; i < 15000; i++) {
      const x = -3600 + q() * 7100;
      const y = -4200 + q() * 7200;
      if (distanceOutside(x, y) > 30) continue;
      const d = valueNoise(x / 210, y / 210, 91);
      if (d < 0.66 || !clear(x, y, 34)) continue;
      const n = nearest(x, y);
      if (near2.edge < 40) continue;
      reliefAt(x, y, n, near2.edge, lieAt);
      put(FLORA[kind(x, y)].low, x, y, 0.75 + q() * 0.7);
    }
    for (const l of LAND_SPECS)
      for (let i = 0, had = 0; i < 400 && had < 26; i++) {
        const a = q() * TAU;
        const r = Math.sqrt(q()) * l.r;
        const x = l.x + Math.sin(a) * r;
        const y = l.y + Math.cos(a) * r;
        if (distanceOutside(x, y) > -30 || !clear(x, y, 70) || landAt(x, y) !== l.id) continue;
        had++;
        const n = 1 + Math.floor(q() * 3);
        for (let k = 0; k < n; k++) {
          const s = (0.45 + q() * 0.75) * (k ? 0.5 : 1);
          put(
            'pane',
            x + (k ? (k * 2 - 3) * 46 : 0),
            y + (k ? 20 - k * 17 : 0),
            s,
            0,
            shade(l.id === 'plaster' ? accent[kind(x, y)] : accent[l.id]),
          );
        }
      }
  }
  /** What there is, for reports. */
  get counts(): number[] {
    return this.beds.map((b) => b.plants.length);
  }
  update(frame: Frame): void {
    const o = measureFootprint(frame, this.foot, 210);
    const h = this.had;
    const step = 80;
    if (
      Math.abs(o.x0 - h.x0) < step &&
      Math.abs(o.x1 - h.x1) < step &&
      Math.abs(o.y0 - h.y0) < step &&
      Math.abs(o.y1 - h.y1) < step
    )
      return;
    Object.assign(h, o);
    const most = frame.quality > 0.8 ? 1e9 : 60;
    for (const b of this.beds) b.gather(o, most);
  }
}
