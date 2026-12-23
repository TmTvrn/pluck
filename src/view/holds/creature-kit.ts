// Things the kit does not have: matte that bends, swells, cracks and lights up piece by piece,
// and pools that draw every gem, socket and hoop of one sort in a single call.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Power } from '../../model/index.ts';
import { POWER_COLOR, ROLE_COLOR } from '../../theme/index.ts';
import { gemShape } from '../geometry/index.ts';
import type { MatteOptions } from '../materials/index.ts';
import { crystal, matte } from '../materials/index.ts';

export interface Shape {
  /** Painted over the flakes. */ after?: string;
  /** Names the program: one per distinct code. */ key: string;
  /** Vertex declarations, ending in `void shape(inout vec3 p,inout vec3 n)`. */ vert: string;
  /** Fragment declarations. */ frag?: string;
  /** Runs in the fragment shader before texture and light; may change diffuseColor, totalEmissiveRadiance and roughnessFactor. */ paint?: string;
  uniforms?: Record<string, THREE.IUniform>;
  swap?: [string, string][];
}
/** Bends a surface along any function by looking at two neighbours. Use as `n=normalOf(p,n);p=form(p);`. */
export const NORMAL_OF =
  'vec3 normalOf(vec3 p,vec3 n){vec3 t=normalize(abs(n.y)<.9?cross(n,vec3(0,1,0)):cross(n,vec3(1,0,0)));vec3 b=cross(n,t);vec3 o=form(p);return normalize(cross(form(p+t*.6)-o,form(p+b*.6)-o));}';
export function shaped<M extends THREE.Material>(m: M, o: Shape): M {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, renderer) => {
    before.call(m, s, renderer);
    Object.assign(s.uniforms, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${o.vert}`)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 clayP=position;vec3 clayN=normal;shape(clayP,clayN);vec3 objectNormal=clayN;',
      )
      .replace('#include <project_vertex>', 'transformed=clayP;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${o.frag ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.paint ?? ''}`);
    s.vertexShader = s.vertexShader
      .replace(/vObj=vObj\*pow[^;]*;/, '')
      .replace('mat3 im=mat3(instanceMatrix);', ''); // these move about: grain must ride on them, not swim
    for (const [a, b] of o.swap ?? []) {
      s.vertexShader = s.vertexShader.replace(a, b);
      s.fragmentShader = s.fragmentShader.replace(a, b);
    }
  };
  m.customProgramCacheKey = () => `${key}|${o.key}`;
  return m;
}
const CRACK = `float ch(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float crackAt(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);float d=length(g+vec3(ch(i+g),ch(i+g+17.3),ch(i+g+41.7))-f);if(d<a){b=a;a=d;}else b=min(b,d);}return b-a;}`;
const UNDER = `vec4 flake(vec3 p){vec3 i=floor(p),f=fract(p);float a=9.,b=9.;vec3 id=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);float d=length(g+vec3(ch(i+g),ch(i+g+17.3),ch(i+g+41.7))-f);if(d<a){b=a;a=d;id=i+g;}else b=min(b,d);}return vec4(b-a,ch(id+3.7),ch(id+9.1),0.);}
vec3 under(vec3 p,float h){vec3 q=p*.0105;float a=.5+.5*sin(q.x+sin(q.z*1.3)*1.2),b=.5+.5*sin(q.z*.9-q.x*.4+2.);vec3 c=mix(mix(vec3(.93,.24,.17),vec3(.93,.46,.12),a),mix(vec3(.5,.2,.68),vec3(.07,.45,.42),a),smoothstep(.25,.75,b));return c*(.86+.28*h);}`;
/** What a whole Hold shares: how dusty it is, how a blow lights it, how it warns. */
export interface Mood {
  uDust: { value: number };
  uFlash: { value: number };
  uWind: { value: number };
  uT: { value: number };
  /** How far its plaster has come away, and shown what was under it. */ uLoose: { value: number };
}
export const mood = (): Mood => ({
  uDust: { value: 1 },
  uFlash: { value: 0 },
  uWind: { value: 0 },
  uT: { value: 0 },
  uLoose: { value: 0 },
});
const FLAKES = `if(uLoose>.001&&fid!=6.&&fid!=3.){vec4 fk=flake(vObj*.042);float on=smoothstep(fk.y,fk.y+.05,uLoose*1.12-.03);float near=smoothstep(fk.y-.35,fk.y,uLoose);float ln=1.-smoothstep(.0,.03+.09*near,fk.x);vec3 un=under(vObj,fk.z);diffuseColor.rgb=mix(diffuseColor.rgb,un*(.75+.5*fk.x),max(on,ln*near*.9));diffuseColor.rgb*=1.-.45*on*(1.-smoothstep(.02,.1,fk.x));totalEmissiveRadiance+=un*(on*.1+ln*near*.3);}`;
const STAND = 'void shape(inout vec3 p,inout vec3 n){}';
/** Matte flesh that shares its Hold's mood, bent by `shape` if there is one. */
export function flesh(
  o: MatteOptions,
  m: Mood,
  shape?: Shape,
): { mat: THREE.MeshPhysicalMaterial; shape: Shape } {
  const s: Shape = {
    key: `${shape?.key ?? 'still'}~`,
    vert: shape?.vert ?? STAND,
    frag: `${CRACK}${UNDER}${shape?.frag ?? ''}\nuniform float uDust;uniform float uFlash;uniform float uLoose;`,
    uniforms: { ...shape?.uniforms, ...m },
    swap: shape?.swap ?? [],
    paint: `${shape?.paint ?? ''}${FLAKES}${shape?.after ?? ''}{float dl=dot(diffuseColor.rgb,vec3(.32,.5,.18));diffuseColor.rgb=mix(diffuseColor.rgb,dl*vec3(.86,.82,.92)*.8+vec3(.03,.028,.034),uDust*.72);totalEmissiveRadiance*=1.-uDust*.85;totalEmissiveRadiance+=(diffuseColor.rgb*.5+vec3(.32,.26,.22))*uFlash;}`,
  };
  return { mat: shaped(matte(o), s), shape: s };
}
/** A piece of flesh, made and hung. */
export function lump(
  geometry: THREE.BufferGeometry,
  o: MatteOptions,
  m: Mood,
  parent: THREE.Object3D,
  shape?: Shape,
): THREE.Mesh {
  const f = flesh(o, m, shape);
  return solid(geometry, f.mat, parent, shape ? f.shape : undefined);
}
/** So that a bent thing casts a bent shadow. */
export function shadowOf(o: Shape): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${o.vert}`)
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed=position;{vec3 clayN=normal;shape(transformed,clayN);}',
      );
  };
  m.customProgramCacheKey = () => `depth|${o.key}`;
  return m;
}
export function solid(
  geometry: THREE.BufferGeometry,
  m: THREE.Material,
  parent: THREE.Object3D,
  shape?: Shape,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, m);
  mesh.castShadow = mesh.receiveShadow = true;
  if (shape) mesh.customDepthMaterial = shadowOf(shape);
  parent.add(mesh);
  return mesh;
}

// ---- geometry helpers ------------------------------------------------------------------------
export const lathe = (p: readonly (readonly [number, number])[], n = 48): THREE.LatheGeometry =>
  new THREE.LatheGeometry(
    p.map(([x, y]) => new THREE.Vector2(x, y)),
    n,
  );
/** Same attributes, no index: ready to be merged with anything else made this way. */
export function plain(
  geometry: THREE.BufferGeometry,
  color?: THREE.ColorRepresentation,
  hot = 0,
): THREE.BufferGeometry {
  const q = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
  const n = q.attributes.position!.count;
  if (color !== undefined) {
    const c = new THREE.Color(color);
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    q.setAttribute('hot', new THREE.BufferAttribute(new Float32Array(n).fill(hot), 1));
  }
  return q;
}
export const merge = (g: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeVertices(mergeGeometries(g));
/** Moves every vertex and works the normals out again. */
export function sculpt(geometry: THREE.BufferGeometry, f: (v: THREE.Vector3) => void): THREE.BufferGeometry {
  const p = geometry.attributes.position!;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    f(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const h = geometry.index ? geometry : mergeVertices(geometry);
  h.computeVertexNormals();
  return h;
}

/** A tube of changing thickness along a line of points. `color` may vary along it. */
export function tube(
  points: readonly THREE.Vector3[],
  radius: (t: number) => number,
  long = 60,
  round = 14,
  closed = false,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points as THREE.Vector3[], closed);
  const g = new THREE.TubeGeometry(curve, long, 1, round, closed);
  const p = g.attributes.position!;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= long; i++) {
    curve.getPointAt(i / long, c);
    const r = radius(i / long);
    for (let j = 0; j <= round; j++) {
      const k = i * (round + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// ---- rounded boxes  ----------------------------------------------------------------------
type Mark = readonly [number, number];
/** Rounded box as marks: position holds which corner or how far along, normal the way out. `bake` gives it a real size. */
function boxOf(
  X: Mark[],
  Y: Mark[],
  Z: Mark[],
  bottom: boolean,
  bake?: { half: THREE.Vector3; bevel: number },
): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const t = (b: number): number => Math.tan((b * Math.PI) / 4);
  const face = (
    us: Mark[],
    vs: Mark[],
    put: (u: Mark, v: Mark) => [number, number, number, number, number, number],
    flip: boolean,
  ): void => {
    const base = pos.length / 3;
    for (const u of us)
      for (const v of vs) {
        let [x, y, z, a, b, c] = put(u, v);
        const l = Math.hypot(a, b, c);
        a /= l;
        b /= l;
        c /= l;
        if (bake) {
          const { half: h, bevel: r } = bake;
          x = x * (h.x - r) + a * r;
          y = y * (h.y - r) + b * r;
          z = z * (h.z - r) + c * r;
        }
        pos.push(x, y, z);
        nor.push(a, b, c);
      }
    const n = vs.length;
    for (let i = 0; i < us.length - 1; i++)
      for (let j = 0; j < n - 1; j++) {
        const q = base + i * n + j;
        if (flip) idx.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
        else idx.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
  };
  face(X, Z, (u, v) => [u[0], 1, v[0], t(u[1]), 1, t(v[1])], false);
  if (bottom) face(X, Z, (u, v) => [u[0], -1, v[0], t(u[1]), -1, t(v[1])], true);
  for (const s of [-1, 1]) {
    face(X, Y, (u, v) => [u[0], v[0], s, t(u[1]), t(v[1]), s], s > 0);
    face(Z, Y, (u, v) => [s, v[0], u[0], s, t(v[1]), t(u[1])], s < 0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setIndex(idx);
  return geometry;
}
const marks = (mid: number, round = 3, lower = true): Mark[] => {
  const v: Mark[] = [];
  if (lower) for (let i = 0; i <= round; i++) v.push([-1, -1 + i / round]);
  else v.push([-1, 0]);
  for (let i = 1; i < mid; i++) v.push([-1 + (2 * i) / mid, 0]);
  for (let i = 0; i <= round; i++) v.push([1, i / round]);
  return v;
};
/** A soft-edged sheet with enough cuts to be bent: x across, y thick, z along, centred. */
export const sheet = (
  w: number,
  h: number,
  d: number,
  bevel: number,
  nx: number,
  nz: number,
): THREE.BufferGeometry =>
  boxOf(marks(nx), marks(1, 2), marks(nz), true, { half: new THREE.Vector3(w / 2, h / 2, d / 2), bevel });
const SLAB: Shape = {
  key: 'slab',
  vert: `attribute vec4 aBox;attribute vec4 aSoft;varying vec4 vSoft;varying vec3 vRaw;varying float vTop;
void shape(inout vec3 p,inout vec3 n){vSoft=aSoft;float r=aSoft.x;vec3 h=vec3(aBox.x*.5,aBox.z*.5,aBox.y*.5);vec3 q=p*(h-r)+n*r;q.y+=h.y;q.y+=aSoft.x*.35*(1.-p.x*p.x)*step(.5,n.y);vTop=smoothstep(.2,1.,n.y);vRaw=q+vec3(aSoft.w*91.,0.,aSoft.w*37.);
if(aBox.w>1.){float b=q.x/aBox.w,o=aBox.w-q.z;q.x=sin(b)*o;q.z=aBox.w-cos(b)*o;n=vec3(cos(b)*n.x-sin(b)*n.z,n.y,sin(b)*n.x+cos(b)*n.z);}p=q;}`,
  frag: `varying vec4 vSoft;varying vec3 vRaw;varying float vTop;uniform vec3 uWarn;uniform vec3 uRaw;`,
  paint: `if(vSoft.z>.01){float k=crackAt(vRaw*.075);float c=1.-smoothstep(.0,.05+.13*vSoft.z,k);diffuseColor.rgb=mix(diffuseColor.rgb,uRaw*.35,c);totalEmissiveRadiance+=uRaw*c*.18;}
totalEmissiveRadiance+=uWarn*vSoft.y*(.16+.5*pow(1.-abs(normal.z),1.5)+.16*vTop);`,
  swap: [['vObj=position;', 'vObj=clayP+vec3(aSoft.w*211.,0.,aSoft.w*97.);']],
};
const at4 = (n: number): THREE.InstancedBufferAttribute => {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
  a.setUsage(THREE.DynamicDrawUsage);
  return a;
};
export abstract class Pool {
  n = 0;
  private near: THREE.BufferGeometry;
  private rough?: THREE.BufferGeometry;
  private away = false;
  readonly mesh: THREE.InstancedMesh;
  protected c = new THREE.Color();
  constructor(
    geometry: THREE.BufferGeometry,
    m: THREE.Material,
    readonly max: number,
    parent: THREE.Object3D,
    private casts = true,
  ) {
    const mesh = (this.mesh = new THREE.InstancedMesh(geometry, m, max));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    parent.add(mesh);
    this.near = geometry;
  }
  /** A low-sided double for when the camera is far off. It shares every per-piece input. */
  protected coarse(geometry: THREE.BufferGeometry): void {
    for (const [k, a] of Object.entries(this.near.attributes))
      if ((a as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) geometry.setAttribute(k, a);
    this.rough = geometry;
  }
  /** Far off, small pieces are simpler and cast nothing. */
  back(on: boolean, shadow = false): void {
    this.mesh.castShadow = (!on && this.casts) || shadow;
    if (on === this.away) return;
    this.away = on;
    if (this.rough) this.mesh.geometry = on ? this.rough : this.near;
  }
  dispose(): void {
    this.near.dispose();
    this.rough?.dispose();
  }
  begin(): void {
    this.n = 0;
  }
  end(): void {
    const mesh = this.mesh;
    mesh.count = this.n;
    mesh.visible = this.n > 0;
    if (!this.n) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    for (const k of ['aBox', 'aSoft', 'aHoop', 'aLit']) {
      const a = mesh.geometry.attributes[k];
      if (a) (a as THREE.InstancedBufferAttribute).needsUpdate = true;
    }
  }
}
/** Bevelled rubber blocks, straight or curved. */
export class Slabs extends Pool {
  private box: THREE.InstancedBufferAttribute;
  private feel: THREE.InstancedBufferAttribute;
  constructor(
    parent: THREE.Object3D,
    max: number,
    o: Omit<MatteOptions, 'color'>,
    raw: THREE.ColorRepresentation,
    m: Mood,
  ) {
    const geometry = SLAB_G.clone();
    const box = at4(max);
    const feel = at4(max);
    geometry.setAttribute('aBox', box);
    geometry.setAttribute('aSoft', feel);
    const shape = {
      ...SLAB,
      uniforms: { uWarn: { value: new THREE.Color(ROLE_COLOR.warn) }, uRaw: { value: new THREE.Color(raw) } },
    };
    super(geometry, flesh({ ...o, color: '#ffffff' }, m, shape).mat, max, parent);
    this.box = box;
    this.feel = feel;
    this.mesh.customDepthMaterial = shadowOf(shape);
    this.mesh.setColorAt(0, this.c.set('#fff'));
    this.coarse(SLAB_ROUGH.clone());
  }
  /** Long is along the arc at radius `bend` (0 for straight); it stands on its origin. */
  add(
    m: THREE.Matrix4,
    long: number,
    thick: number,
    high: number,
    bend: number,
    color: THREE.Color,
    heat = 0,
    crack = 0,
    seed = 0,
    bevel = 6,
  ): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m);
    this.mesh.setColorAt(i, color);
    this.box.setXYZW(i, long, thick, high, bend);
    this.feel.setXYZW(i, Math.min(bevel, high * 0.46, thick * 0.46, long * 0.46), heat, crack, seed);
  }
}
const SLAB_ROUGH = boxOf(marks(3, 1), marks(1, 1, false), marks(1, 1), false);
const SLAB_G = boxOf(marks(8), marks(1, 3, false), marks(1), false);

// ---- any one shape, many times ---------------------------------------------------------------------
const MANY: Shape = {
  key: 'many',
  swap: [['vObj=position;', 'vObj=position+vec3(aSoft.w*41.,0.,aSoft.w*73.);']],
  vert: 'attribute vec4 aSoft;varying vec4 vSoft;varying vec3 vRaw;void shape(inout vec3 p,inout vec3 n){vSoft=aSoft;vRaw=p*aSoft.x+aSoft.w*53.;}',
  frag: `varying vec4 vSoft;varying vec3 vRaw;uniform vec3 uWarn;uniform vec3 uRaw;`,
  paint:
    'if(vSoft.z>.01){float k=crackAt(vRaw*.085);float c=1.-smoothstep(.0,.05+.13*vSoft.z,k);diffuseColor.rgb=mix(diffuseColor.rgb,uRaw*.35,c);totalEmissiveRadiance+=uRaw*c*.18;}totalEmissiveRadiance+=uWarn*vSoft.y*(.14+.55*pow(1.-abs(normal.z),1.5));',
};
/** One toy shape drawn many times: put together with fuse() for several colours, or plain. Each has its own heat and cracks. */
export class Many extends Pool {
  private feel: THREE.InstancedBufferAttribute;
  constructor(
    parent: THREE.Object3D,
    src: THREE.BufferGeometry,
    max: number,
    o: MatteOptions,
    raw: THREE.ColorRepresentation,
    m: Mood,
    rough?: THREE.BufferGeometry,
  ) {
    const geometry = src.clone();
    const feel = at4(max);
    geometry.setAttribute('aSoft', feel);
    super(
      geometry,
      flesh(o, m, {
        ...MANY,
        uniforms: {
          uWarn: { value: new THREE.Color(ROLE_COLOR.warn) },
          uRaw: { value: new THREE.Color(raw) },
        },
      }).mat,
      max,
      parent,
    );
    this.feel = feel;
    this.mesh.setColorAt(0, this.c.set('#fff'));
    if (rough) this.coarse(rough);
  }
  /** `size` is only for the grain of the cracks; the matrix does the scaling. */
  add(m: THREE.Matrix4, color: THREE.Color, heat = 0, crack = 0, seed = 0, size = 1): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m);
    this.mesh.setColorAt(i, color);
    this.feel.setXYZW(i, size, heat, crack, seed);
  }
}

// ---- hoops -------------------------------------------------------------------------------------
const HOOP: Shape = {
  key: 'hoop',
  vert: 'attribute vec4 aHoop;varying float vHeat;void shape(inout vec3 p,inout vec3 n){vec3 d=normalize(vec3(p.x,0.,p.z));vec3 o=(p-d)*4.;p=d*aHoop.x+o*vec3(aHoop.y,aHoop.y*aHoop.w,aHoop.y);vHeat=aHoop.z;}',
  frag: 'varying float vHeat;',
  paint: 'totalEmissiveRadiance+=diffuseColor.rgb*vHeat;',
  swap: [['vObj=position;', 'vObj=clayP;']],
};
/** Rubber rings of any size and thickness. */
export class Hoops extends Pool {
  private hoop: THREE.InstancedBufferAttribute;
  constructor(
    parent: THREE.Object3D,
    max: number,
    o: Omit<MatteOptions, 'color'> = {},
    shadow = true,
    round = 48,
    tube = 9,
  ) {
    const g = new THREE.TorusGeometry(1, 0.25, tube, round).rotateX(Math.PI / 2);
    const h = at4(max);
    g.setAttribute('aHoop', h);
    super(g, shaped(matte({ ...o, color: '#ffffff' }), HOOP), max, parent, shadow);
    this.hoop = h;
    this.mesh.customDepthMaterial = shadowOf(HOOP);
    this.mesh.setColorAt(0, this.c.set('#fff'));
  }
  add(m: THREE.Matrix4, r: number, thick: number, color: THREE.Color, heat = 0, tall = 1): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m);
    this.mesh.setColorAt(i, color);
    this.hoop.setXYZW(i, r, thick, heat, tall);
  }
}

// ---- gems ----------------------------------------------------------------------------------------
class Gems extends Pool {
  private lit: THREE.InstancedBufferAttribute;
  constructor(power: Power, parent: THREE.Object3D, max: number) {
    const g = gemShape(power).clone();
    const l = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
    l.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aLit', l);
    super(g, crystal({ color: POWER_COLOR[power] }), max, parent);
    this.lit = l;
  }
  put(m: THREE.Matrix4, lit: number): void {
    if (this.n >= this.max) return;
    this.lit.array[this.n] = lit;
    this.mesh.setMatrixAt(this.n, m);
    for (let i = 0; i < 12; i++) this.mesh.instanceMatrix.array[this.n * 16 + i]! *= 1 / 15;
    this.n++;
  }
}
/** Every crystal with a power in it, wherever it is: in a cell, in the air, or on you. Holds open the tray, actors close it. A matrix of scale 1 is a stone of radius 1. */
export class GemTray {
  private all: Record<Power, Gems>;
  constructor(parent: THREE.Object3D) {
    const g = (power: Power): Gems => new Gems(power, parent, 72);
    this.all = { push: g('push'), split: g('split'), bore: g('bore'), burst: g('burst'), mend: g('mend') };
  }
  begin(): void {
    for (const g of Object.values(this.all)) g.begin();
  }
  add(power: Power, m: THREE.Matrix4, lit: number): void {
    this.all[power].put(m, lit);
  }
  end(): void {
    for (const g of Object.values(this.all)) g.end();
  }
  back(on: boolean): void {
    for (const g of Object.values(this.all)) g.back(on);
  }
}
const trays = new WeakMap<THREE.Scene, GemTray>();
export function sharedGemTray(scene: THREE.Scene): GemTray {
  let t = trays.get(scene);
  if (!t) trays.set(scene, (t = new GemTray(scene)));
  return t;
}

// ---- motion ----------------------------------------------------------------------------------------
export const ease = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};
/** Overshoots and settles; 0..1 in, reaches 1. */
export const spring = (v: number): number =>
  v <= 0 ? 0 : v >= 1 ? 1 : 1 - Math.cos(v * 11) * Math.exp(-v * 5.5) * (1 - v);
export const follow = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
/** A value on a spring, for anything soft. */
export class Soft {
  v = 0;
  s = 0;
  constructor(
    private k = 160,
    private damp = 11,
    start = 0,
  ) {
    this.v = start;
  }
  to(x: number, dt: number): number {
    const n = dt > 0.017 ? Math.ceil(dt / 0.0167) : 1;
    const h = Math.min(dt, 4) / n;
    for (let i = 0; i < n; i++) {
      this.s += ((x - this.v) * this.k - this.s * this.damp) * h;
      this.v += this.s * h;
    }
    return this.v;
  }
  kick(s: number): void {
    this.s += s;
  }
}
/** Smooth wandering, -1..1. */
export const drift = (t: number, seed: number): number =>
  Math.sin(t * 0.83 + seed * 12.9) * 0.5 +
  Math.sin(t * 1.71 + seed * 4.1) * 0.3 +
  Math.sin(t * 3.13 + seed * 7.7) * 0.2;
