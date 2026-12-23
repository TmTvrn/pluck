// The heart: fat satin rubber, laced shut down the front with bone clasps, on five hoses.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import type { ToyPiece } from '../geometry/index.ts';
import { fuse } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Pool } from './creature-kit.ts';
import { Many, NORMAL_OF, Soft, ease, lathe, lump } from './creature-kit.ts';
import { HoldBody, T, pose } from './hold-body.ts';
import { CUSHION, Tubes, bulb } from './organs.ts';

/** Squeezes round its waist and wrings a little as it does. */
export const muscle = (
  m: { uT: THREE.IUniform },
  uSq: THREE.IUniform,
  uBare: THREE.IUniform = { value: 0 },
): { key: string; vert: string; frag: string; paint: string; uniforms: Record<string, THREE.IUniform> } => ({
  key: 'muscle',
  uniforms: { uSq, uBare, uT: m.uT },
  vert: `uniform float uSq;varying vec3 vMu;vec3 form(vec3 p){float h=clamp(p.y/60.,0.,1.2);float w=sin(h*2.6);float k=1.+uSq*.17*w;float a=-uSq*.28*h;float c=cos(a),s=sin(a);vec3 q=vec3((p.x*c-p.z*s)*k,p.y*(1.-uSq*.1),(p.x*s+p.z*c)*k);float an=atan(q.z,q.x);float r=length(q.xz)+.01;float rib=sin(an*6.+p.y*.09)*(1.7-uSq*1.3)*w;q.xz*=1.+rib/r;return q;}${NORMAL_OF}void shape(inout vec3 p,inout vec3 n){vMu=p;n=normalOf(p,n);p=form(p);}`,
  frag: 'varying vec3 vMu;uniform float uSq;uniform float uBare;',
  paint:
    '{float an=atan(vMu.z,vMu.x);float v=abs(sin(an*2.5+sin(vMu.y*.11+an)*1.1));float vein=smoothstep(.13,.03,v)*smoothstep(4.,16.,vMu.y);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.32,.25,.5),vein);totalEmissiveRadiance+=diffuseColor.rgb*(.1+.22*max(0.,uSq)+.5*max(0.,uBare)*smoothstep(10.,50.,vMu.y));}',
});

/** Where the skin of the heart is, for a turn about its long axis (0 is the top) and a place from notch (0) to tip (1). Notch to -z, tip to +z. */
function heartAt(turn: number, along: number, v: THREE.Vector3): THREE.Vector3 {
  const q = along * Math.PI;
  const x = Math.sin(turn) * Math.sin(q);
  const y = Math.cos(turn) * Math.sin(q);
  const u = Math.cos(q);
  const ax = Math.sqrt(x * x + 0.012) - 0.1;
  const big = 1 + 0.09 * x;
  const up = u + 0.78 * ax ** 1.05 - 0.2;
  const thick = 0.66 + 0.2 * ease(1 - along) + 0.1 * Math.min(1, Math.abs(x) * 1.6);
  return v.set(x * 60 * big * (1 + 0.1 * u), 30 + y * (y > 0 ? 46 : 32) * thick, -up * 53 * big + 2);
}
function heartGeometry(): THREE.BufferGeometry {
  const A = 84;
  const B = 52;
  const pos: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= A; i++) {
    const s = (i / A) * 2 - 1;
    const turn = Math.sign(s) * Math.PI * Math.abs(s) ** 1.75;
    for (let j = 0; j <= B; j++) {
      heartAt(turn, 0.004 + (0.992 * j) / B, v);
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < A; i++)
    for (let j = 0; j < B; j++) {
      const q = i * (B + 1) + j;
      idx.push(q, q + 1, q + B + 1, q + 1, q + B + 2, q + B + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setIndex(idx);
  geometry.computeVertexNormals();
  return geometry;
}
/** The seam runs from the notch to the tip. Shut, it is a crease held by clasps. Open, it parts, and there is a light inside. */
const HEART = (u: Record<string, THREE.IUniform>) => ({
  key: 'heart',
  uniforms: u,
  vert: `uniform float uSq;uniform float uPart;varying float vSeam;varying float vTopY;varying vec3 vHt;
float seamAt(float z){return 5.*sin(z*.055+.6);}
vec3 form(vec3 p){float top=smoothstep(26.,44.,p.y);float dx=p.x-seamAt(p.z);float len=smoothstep(-34.,-16.,p.z)*(1.-smoothstep(26.,52.,p.z));float side=dx/(abs(dx)+.8);float k=top*len*uPart;float in1=1.-smoothstep(1.2,4.2,abs(dx));
vec3 q=p;q.x+=side*(1.-in1)*k*(13.+3.*sin(p.z*.09))*exp(-abs(dx)*.022);q.y-=in1*top*len*(3.4+uPart*26.);q.y+=(1.-in1)*k*7.*exp(-abs(dx)*.09);
float wave=sin((p.x*.55+p.z)*.115)*1.5+sin((p.x-p.z*.5)*.1+1.)*1.;float m=1.-in1;q+=normalize(vec3(p.x,p.y-22.,p.z))*wave*m*(1.-uSq*.6);
float a=uSq*(.105+.05*sin(p.z*.045));q.xz*=1.+a;q.y=8.+(q.y-8.)*(1.+a*.7);return q;}${NORMAL_OF}
void shape(inout vec3 p,inout vec3 n){vSeam=abs(p.x-seamAt(p.z))+(1.-smoothstep(26.,44.,p.y))*30.+smoothstep(-26.,-38.,p.z)*30.+smoothstep(36.,52.,p.z)*30.;vTopY=p.y;vHt=p;vec3 c=n;n=normalOf(p,n);if(dot(n,c)<-.2)n=-n;p=form(p);}`,
  frag: 'varying float vSeam;varying float vTopY;varying vec3 vHt;uniform float uPart;uniform float uSq;uniform vec3 uCore;',
  paint:
    '{float in1=1.-smoothstep(1.4,3.4,vSeam);diffuseColor.rgb*=.62+.5*smoothstep(4.,58.,vTopY);diffuseColor.rgb+=vec3(.12,.035,.05)*smoothstep(40.,70.,vTopY);diffuseColor.rgb*=1.-.45*exp(-vSeam*vSeam/30.)*(1.-uPart);diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*.35,uCore,uPart),in1);totalEmissiveRadiance+=uCore*in1*uPart*(1.1+.5*uSq)+uCore*.22*uPart*exp(-vSeam*.12);}',
});
const CLASPS = [0.3, 0.44, 0.58, 0.72] as const;

export class Throb extends HoldBody {
  private heart = new THREE.Group();
  private tubes: Tubes;
  private bulbs: Many;
  private bars: Many;
  private sq = { value: 0 };
  private gap = { value: 0 };
  private squeeze = new Soft(300, 16);
  private shut = new Soft(190, 12);
  private limp: number[] = [0, 0, 0, 0, 0];
  private seats: THREE.Vector3[] = [];
  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    this.reach = 380;
    const s = this.skin;
    this.root.add(this.heart);
    this.heart.matrixAutoUpdate = true;
    lump(
      heartGeometry(),
      { color: '#dc3148', feel: 'rubber', scale: 0.4, glow: '#ff9d8a' },
      this.mood,
      this.heart,
      HEART({ uSq: this.sq, uPart: this.gap, uCore: { value: new THREE.Color('#ffb648') } }),
    );
    // One great stub between the lobes, and a lesser one: rubber, collared in bone.
    const pipe = (r: number, x: number, z: number, tip: number, yaw: number, long: number): ToyPiece[] => {
      const put = (geometry: THREE.BufferGeometry): THREE.BufferGeometry =>
        geometry.rotateX(tip).rotateY(yaw).translate(x, 34, z);
      return [
        {
          g: put(
            lathe(
              [
                [r * 1.1, 0],
                [r, long * 0.5],
                [r, long],
                [r * 0.8, long + 2],
                [r * 0.62, long - 2],
                [r * 0.6, long * 0.4],
              ],
              32,
            ),
          ),
          color: '#a92244',
        },
        {
          g: put(
            new THREE.TorusGeometry(r * 1.02, r * 0.26, 12, 32).rotateX(Math.PI / 2).translate(0, long, 0),
          ),
          color: s.main,
          feel: 'glaze',
        },
      ];
    };
    lump(
      fuse([...pipe(14, 7, -34, -0.55, -0.12, 38), ...pipe(9, -17, -36, -0.75, 0.5, 26)]),
      { color: '#ffffff', mixed: true, scale: 0.4 },
      this.mood,
      this.heart,
    );
    lump(
      lathe(
        [
          [73, 0],
          [75, 5],
          [71, 12],
          [63, 15],
          [55, 11],
          [50, 4],
        ],
        72,
      ),
      { color: s.main, feel: 'glaze', scale: 0.35, glow: s.glow },
      this.mood,
      this.root,
    );
    this.tubes = new Tubes(
      scene,
      5,
      { color: '#8f2740', feel: 'rubber', scale: 0.5, glow: '#ffb09a' },
      new THREE.Color('#ffc15a'),
      this.mood,
    );
    this.bulbs = new Many(
      scene,
      bulb(s),
      16,
      { color: '#ffffff', mixed: true, scale: 0.4, glow: s.glow },
      s.raw,
      this.mood,
      bulb(s, 10),
    );
    this.bars = new Many(
      scene,
      fuse([
        {
          g: new THREE.CapsuleGeometry(4.2, 21, 6, 14).rotateZ(Math.PI / 2).translate(12.5, 3.5, 0),
          color: '#ffffff',
          feel: 'glaze',
          tint: true,
        },
        {
          g: new THREE.SphereGeometry(6, 16, 10).scale(1, 0.75, 1).translate(0, 3.6, 0),
          color: s.alt,
          feel: 'glaze',
        },
      ]),
      4,
      { color: '#ffffff', mixed: true, scale: 0.4 },
      s.raw,
      this.mood,
    );
    for (const a of CLASPS) this.seats.push(heartAt(0, a, new THREE.Vector3()));
  }
  private clasps(c: number): void {
    const H = this.heart;
    H.updateMatrix();
    this.seats.forEach((q, i) => {
      const side = i % 2 ? 1 : -1;
      const sx = 5 * Math.sin(q.z * 0.055 + 0.6);
      const k = 1 + this.sq.value * 0.13;
      const x = (sx + side * (12.5 + c * 15)) * k;
      const y = 8 + (q.y - 5 + c * 1.5 - 8) * (1 + this.sq.value * 0.08);
      const flip = ease(c * 1.15 - i * 0.05) * 2.2;
      pose(
        T.m,
        x,
        y,
        q.z * k,
        side > 0 ? Math.PI + flip * 0.9 : -flip * 0.9,
        0.92,
        0.92,
        0.92,
        0,
        0.1 - c * 0.2,
      );
      T.n.makeTranslation(this.hold.x, 0, this.hold.y).multiply(H.matrix);
      T.m.premultiply(T.n);
      this.bars.add(T.m, T.c.copy(this.skin.pale), this.wind * 0.5, 0, i);
    });
  }
  protected override pools(): Pool[] {
    return [this.tubes, this.bulbs, this.bars];
  }
  protected live(_frame: Frame, events: readonly GameEvent[]): void {
    const { hold, dt, t, free } = this;
    const organ = hold.organ;
    const asleep = 1 - ease(this.awake);
    for (const event of events)
      if (event.type === 'act' && event.holdId === hold.id && event.act.endsWith('!'))
        this.squeeze.kick(event.act === 'pulse!' ? -26 : 12);
    const dance = free ? ease((free - 1.3) / 1) : 0;
    const step = t * 4.4;
    const lub = Math.max(0, Math.sin(step)) ** 6 + 0.6 * Math.max(0, Math.sin(step - 0.9)) ** 6;
    const beat = free ? dance * (0.7 - 1.7 * lub) : asleep > 0.5 ? 0.15 * Math.sin(t * 1.1) : organ.beat;
    this.sq.value = clamp(this.squeeze.to(beat, dt), -1.6, 1.5);
    const wide = free ? 0.35 * ease((free - 0.3) / 0.6) * (1 - ease((free - 1.2) / 0.8)) : this.parted();
    const c = clamp(this.shut.to(wide, dt), 0, 1.15);
    this.gap.value = c;
    hold.cells.forEach((cell, i) => {
      if (cell.group === 5) this.arc(cell, i, 20);
    });
    for (let g = 0; g < 5; g++) {
      const joint = hold.joints[g];
      const main = hold.cells.findIndex((cell) => cell.group === g && cell.index === 0);
      if (!joint || main < 0) continue;
      const cell = hold.cells[main]!;
      const dead = cell.hp <= 0 && !free;
      this.limp[g]! += (Number(dead) - this.limp[g]!) * Math.min(1, dt * 6);
      const v = free ? dance * ((t * 0.7 + g * 0.2) % 1) : organ.stunLeft > 0 ? 0 : joint.value;
      const sway = free
        ? dance * Math.sin(step * 0.5 + g * 1.26) * 0.1
        : this.trembling(g, 0.012 * this.wind);
      const bob = free ? dance * Math.max(0, Math.sin(step * 0.5 + g * 1.26)) * 13 : 0;
      this.tubes.add(
        pose(T.m, hold.x, 0, hold.y, -(joint.angle + sway)),
        joint.r - 22,
        clamp(v, 0, 1),
        this.limp[g]!,
        46,
      );
      const swell = 1 + 0.13 * Math.max(0, v > 0.8 ? 1 - (v - 0.8) * 5 : v * 1.25) * Number(!dead);
      for (let k = 0; k < 3; k++) {
        const i = hold.cells.findIndex((cell) => cell.group === g && cell.index === k);
        const q = hold.cells[i];
        if (!q) continue;
        const r = q.r;
        q.r = r * (k ? 1 : swell);
        this.knob(q, i, this.bulbs, {
          y: 1 + bob * (k ? 0.5 : 1),
          unit: CUSHION,
          stone: r * (k ? 0.5 : 0.54),
          seat: 1.04,
          stay: true,
          yaw: -q.angle,
          color: k ? this.skin.alt : this.skin.main,
        });
        q.r = r;
      }
    }
    // Freed, it skips a beat, then finds a better one of its own and dances to it, tip swinging.
    const j = this.organJolt();
    const H = this.heart;
    const r = step * 0.5;
    H.position.set(
      j.x + this.trembling(1, this.wind * 1.2) + dance * 6 * Math.sin(r),
      dance * Math.abs(Math.sin(r)) * 11 - 4 * asleep,
      j.z,
    );
    H.rotation.set(0, 0.14 + dance * 0.3 * Math.sin(r), dance * 0.14 * Math.sin(r) + j.s * 0.08);
    H.scale.set(1 + j.s * 0.12, 1 - j.s * 0.18 - 0.06 * asleep, 1 + j.s * 0.12);
    this.clasps(free ? Math.max(c, ease((free - 0.4) / 0.8)) : c);
  }
}
