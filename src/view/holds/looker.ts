// The eye: wet, heavy-lidded, and unable to hide what it feels.
import * as THREE from 'three';
import { clamp, shortestTurn } from '../../math/index.ts';
import type { Hold } from '../../model/index.ts';
import { ROLE_COLOR } from '../../theme/index.ts';
import { fuse } from '../geometry/index.ts';
import type { Surface } from '../../theme/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Mood, Shape } from './creature-kit.ts';
import {
  NORMAL_OF,
  Soft,
  drift,
  ease,
  follow,
  lump,
  sculpt,
  solid,
  shadowOf,
  flesh,
} from './creature-kit.ts';
import { HoldBody, Heading } from './hold-body.ts';

export interface EyeLook {
  r: number;
  white: string;
  iris: string;
  heart: string;
  lid: THREE.Color;
  fold: THREE.Color;
  rim: THREE.Color;
  feel: Surface;
  scale: number;
  glow: string;
}
/** The iris is a bowl under glass: every pixel looks through the front of the eye to find it. */
const eyeShape = (r: number, u: Record<string, THREE.IUniform>): Shape => ({
  key: 'eye',
  uniforms: { ...u, uR: { value: r }, uWarn: { value: new THREE.Color(ROLE_COLOR.warn) } },
  vert: 'varying vec3 vEye;varying vec3 vEyeV;uniform float uR;void shape(inout vec3 p,inout vec3 n){vEye=p;float th=acos(clamp(normalize(p).y,-1.,1.));p*=1.+.055*smoothstep(.62,.15,th);vEyeV=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-p;}',
  frag: `varying vec3 vEye;varying vec3 vEyeV;uniform float uR;uniform float uPupil;uniform float uFlush;uniform float uWind;uniform vec3 uIris;uniform vec3 uHeart;uniform vec3 uWarn;float eh(float x){return fract(sin(x*127.1)*43758.5);}float en(float x,float m){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(eh(mod(i,m)),eh(mod(i+1.,m)),f);}`,
  paint: `{vec3 P=normalize(vEye);float th=acos(clamp(P.y,-1.,1.));float lim=.60;float a=atan(P.z,P.x);
float blush=smoothstep(1.,2.1,th);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.36,.27),blush*.55+uFlush*.3*smoothstep(.6,1.4,th));
float vein=smoothstep(.72,.98,en((a+3.1416)*4.+sin(th*7.)*1.3,25.))*smoothstep(.75,1.5,th);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.85,.12,.12),vein*(.14+.5*uFlush));
if(th<lim+.05){vec3 rd=-normalize(vEyeV);float py=uR*(cos(lim)-.13);vec3 hit=vEye+rd*((py-vEye.y)/min(rd.y,-.12));float q=length(hit.xz)/(uR*sin(lim)*.98);float b=atan(hit.z,hit.x)+3.14159265;
float fib=en(b*11.,69.)*.6+en(b*24.,151.)*.4;float wob=.05*en(b*6.,38.);float pu=uPupil+wob*.35;
vec3 ir=mix(uHeart,uIris,smoothstep(pu,pu+.34,q+fib*.14));ir*=.62+.62*fib;ir=mix(ir,uIris*.28,smoothstep(.74,1.,q));
float lit=.72+.5*dot(normalize(hit.xz+1e-4),normalize(vec2(.6,.45)))*smoothstep(.1,.8,q);ir*=lit;ir=mix(ir,uWarn*1.3,uWind*.75*smoothstep(.2,.0,abs(q-pu-.09)));
float hole=smoothstep(pu+.025,pu-.03,q);ir=mix(ir,vec3(.012,.004,.02),hole);ir*=1.-.75*smoothstep(1.,1.12,q);
float edge=smoothstep(lim+.05,lim-.025,th);float ring=smoothstep(.1,.0,abs(th-lim+.02));diffuseColor.rgb=mix(diffuseColor.rgb,ir,edge);diffuseColor.rgb*=1.-.62*ring;totalEmissiveRadiance+=ir*edge*(.12+.35*uWind);}
vec3 vn=normalize(vNormal);float g1=smoothstep(.985,.992,dot(vn,normalize(vec3(-.33,.52,.79))));float g2=smoothstep(.9965,.9985,dot(vn,normalize(vec3(.2,.2,.96))));totalEmissiveRadiance+=vec3(1.,.97,.92)*(g1*.95+g2*.5);}`,
});
/** Half a sphere of thick hide, folded near its edge, with a rolled wet rim. Its dome points up. */
function lidGeometry(r: number, l: EyeLook): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(r * 1.1, 56, 26, 0, Math.PI * 2, 0, Math.PI / 2);
  sculpt(dome, (v) => {
    const e = v.y / (r * 1.1);
    const k =
      1 +
      0.032 * Math.sin(e * 24 + 0.6 * Math.sin(v.x * 0.08)) * Math.exp(-(((e - 0.22) / 0.22) ** 2)) +
      0.05 * Math.exp(-((e / 0.12) ** 2));
    v.x *= k;
    v.z *= k;
  });
  const inner = new THREE.SphereGeometry(r * 1.02, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  const idx = inner.index!;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    idx.setX(i, idx.getX(i + 1));
    idx.setX(i + 1, a);
  }
  const nn = inner.attributes.normal!;
  for (let i = 0; i < nn.count; i++) nn.setXYZ(i, -nn.getX(i), -nn.getY(i), -nn.getZ(i));
  return fuse([
    { g: dome, color: l.lid, feel: l.feel },
    { g: inner, color: l.fold, feel: 'glaze' },
    {
      g: new THREE.TorusGeometry(r * 1.085, r * 0.075, 12, 64).rotateX(Math.PI / 2),
      color: l.rim,
      feel: 'glaze',
    },
  ]);
}
/** An eye and two lids, looking along `yaw`. Everything it can feel is a number here. */
export class Eye {
  readonly root = new THREE.Group();
  readonly head = new THREE.Group();
  private ball: THREE.Mesh;
  private up: THREE.Mesh;
  private low: THREE.Mesh;
  readonly u = {
    uPupil: { value: 0.3 },
    uFlush: { value: 0 },
    uIris: { value: new THREE.Color() },
    uHeart: { value: new THREE.Color() },
  };
  constructor(
    parent: THREE.Object3D,
    m: Mood,
    readonly look: EyeLook,
  ) {
    this.u.uIris.value.set(look.iris);
    this.u.uHeart.value.set(look.heart);
    const s = eyeShape(look.r, { ...this.u, uWind: m.uWind });
    const f = flesh({ color: look.white, feel: 'glaze', scale: 0.2, glow: '#ffb49a' }, m, s);
    this.ball = solid(new THREE.SphereGeometry(look.r, 64, 44), f.mat, this.head);
    this.ball.customDepthMaterial = shadowOf(s);
    const geometry = lidGeometry(look.r, look);
    const lid = flesh({ color: '#ffffff', mixed: true, scale: look.scale, glow: look.glow }, m).mat;
    this.up = solid(geometry, lid, this.head);
    this.low = solid(geometry, lid, this.head);
    this.root.add(this.head);
    parent.add(this.root);
  }
  /** gaze: where the iris is, from straight up toward the front. open: lids, 0..1. seam: where they meet; past the gaze it makes a smile. */
  set(gaze: number, side: number, open: number, seam: number, squint = 0): void {
    this.ball.rotation.set(-gaze, 0, side, 'ZXY');
    const q = open * 1.16;
    this.up.rotation.x = -(seam - Math.PI / 2 - q * (1 - squint * 0.3));
    this.low.rotation.x = -(seam + Math.PI / 2 + q * (0.72 - squint * 0.35));
  }
}

/** A soft skirt the organ sits in, folded into the ground. */
export const moundShape = (key = 'mound'): Shape => ({
  key,
  vert: `uniform float uT;varying float vUp;vec3 form(vec3 p){float a=atan(p.z,p.x);float r=length(p.xz);float k=1.+.035*sin(a*7.+sin(a*3.)*1.5)*smoothstep(0.,14.,p.y)+.012*sin(uT*1.7);p.xz*=k;return p;}${NORMAL_OF}void shape(inout vec3 p,inout vec3 n){vUp=p.y;n=normalOf(p,n);p=form(p);}`,
  frag: 'varying float vUp;uniform float uT;',
  paint: 'diffuseColor.rgb*=.62+.38*smoothstep(0.,20.,vUp);',
});

export class Looker extends HoldBody {
  private eye: Eye;
  private yaw = new Heading();
  private lid = new Soft(260, 20);
  private pupil = new Soft(130, 13, 0.3);
  private blinkIn = 2;
  private blink = 0;
  private look = { a: 0, g: 0.5, in: 0, sa: 0 };
  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    const s = this.skin;
    const R = 55;
    this.eye = new Eye(this.root, this.mood, {
      r: R,
      white: '#ffe2cb',
      iris: '#ff7a2f',
      heart: '#ffe06a',
      lid: s.main,
      fold: s.raw,
      rim: s.pale,
      feel: 'hide',
      scale: 0.42,
      glow: s.glow,
    });
    lump(
      new THREE.TorusGeometry(58, 19, 22, 84).rotateX(Math.PI / 2).translate(0, 8, 0),
      { color: s.alt, feel: 'hide', scale: 0.42, glow: s.glow },
      this.mood,
      this.root,
      moundShape(),
    );
    lump(
      new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2).translate(0, 3, 0),
      { color: s.raw.clone().multiplyScalar(0.55), feel: 'glaze' },
      this.mood,
      this.root,
    );
  }
  protected live(frame: Frame): void {
    const { hold, dt, t } = this;
    const organ = hold.organ;
    hold.cells.forEach((cell, i) => this.arc(cell, i, cell.group ? 22 : 25));
    const jolt = this.organJolt();
    const E = this.eye;
    // Attention: its aim when it has one, else you; when idle it glances about.
    const L = this.look;
    L.in -= dt;
    if (L.in <= 0) {
      L.in = 0.5 + Math.abs(drift(t, 3)) * 2.2;
      L.sa = organ.windUp > 0 ? 0 : drift(t * 7, 5) * 0.22;
    }
    const see = this.awake > 0.5 && !this.free;
    const dizzy = organ.stunLeft > 0 ? ease(organ.stunLeft) : 0;
    const yaw = this.yaw.to(
      see ? organ.facing : Math.PI + drift(t * 0.3, 1) * 0.3,
      organ.windUp > 0 ? 18 : 9,
      dt,
    );
    const off = see ? clamp(shortestTurn(yaw, this.toward(frame)), -0.6, 0.6) : 0;
    const away = Math.cos(yaw);
    L.a += (clamp(off * 0.6 + L.sa, -0.5, 0.5) - L.a) * follow(26, dt);
    const seat = 0.5 - 0.2 * away;
    this.blinkIn -= dt;
    if (this.blinkIn <= 0) {
      this.blinkIn = 1.6 + Math.abs(drift(t * 5, 9)) * 5;
      if (organ.windUp === 0) this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * 6.5);
    const shutter = Math.sin(Math.min(1, this.blink) * Math.PI);
    // Heavy lids say whether it can be hurt: a slit is shut, wide is open. Fright and aim pull them up.
    const asleep = 1 - ease(this.awake);
    const aim = organ.act === 'aim' ? organ.windUp : 0;
    const tired = organ.hp / organ.maxHp < 0.3 ? 0.12 : 0;
    let want = organ.open < 0.35 ? 0.13 + organ.open * 0.5 : 0.3 + (organ.open - 0.35) * 1.25;
    want = Math.max(want, this.fright * 0.55 * Number(organ.open > 0.35));
    want = want * (1 - asleep) + 0.02 * asleep - tired * organ.open;
    want *= 1 - shutter * 0.96;
    let squint = organ.windUp > 0 ? 0.35 * Math.sin(Math.min(1, organ.windUp * 3) * Math.PI) : 0;
    let seam = seat - 0.02 + asleep * 0.35;
    const p = dizzy
      ? 0.44
      : aim
        ? 0.44 - 0.33 * ease(aim * 2.4)
        : organ.mood === 'afraid'
          ? 0.58 + this.trembling(1, 0.02)
          : organ.mood === 'angry'
            ? 0.24
            : 0.36 + 0.08 * drift(t, 2) + 0.16 * this.fright;
    E.u.uFlush.value +=
      ((organ.mood === 'angry' || organ.windUp > 0 ? 0.8 : organ.phase * 0.35) - E.u.uFlush.value) *
      follow(5, dt);
    let gaze = seat + dizzy * Math.cos(t * 7) * 0.4;
    let side = L.a + dizzy * Math.sin(t * 7) * 0.45;
    let x = jolt.x;
    let y = 27;
    let z = jolt.z;
    let roll = 0;
    let nod = 0;
    if (this.free) {
      // it looks at you once, properly; its lids come down in a smile; it rolls out of its bed and stays there, rocking
      const k = this.free;
      E.u.uFlush.value *= 0.9;
      squint = 0;
      const wide = ease(k / 0.4) * (1 - ease((k - 0.9) / 1.1));
      const peek = k > 6 ? Math.max(0, drift(t * 0.35, 4) - 0.45) * 1.1 : 0;
      want = 0.62 * wide + peek * 0.55 * (1 - shutter);
      seam = 0.5 + 0.6 * ease((k - 0.9) / 1.1);
      gaze = 0.55;
      side = peek ? drift(t * 0.5, 6) * 0.5 : 0;
      this.yaw.to(Math.PI, 5, dt);
      const go = ease((k - 1.9) / 1.6);
      x = 126 * go;
      z = 62 * go;
      y = 27 + 24 * go + Math.sin(go * Math.PI) * 30;
      roll = -go * Math.PI * 2 + (k > 3.5 ? 0.13 * Math.sin(t * 1.4) : 0);
      nod = k > 3.5 ? 0.05 * Math.sin(t * 2.1) : 0;
      x += k > 3.5 ? 5 * Math.sin(t * 1.4) : 0;
    }
    this.pupil.to(p, dt);
    E.u.uPupil.value = clamp(this.pupil.v, 0.07, 0.75);
    E.set(gaze, side, Math.max(0, this.lid.to(want, dt)), seam, squint);
    const q = jolt.s;
    const breathe = this.calm ? 0 : Math.sin(t * 1.7) * 0.008;
    E.root.position.set(
      x + this.trembling(0, organ.mood === 'afraid' ? 0.8 : 0),
      y - Math.abs(q) * 5 - 8 * (1 - this.awake),
      z + this.trembling(3, this.wind * 1.2),
    );
    E.root.scale.set(1 + q * 0.12 + breathe, 1 - q * 0.16 - breathe, 1 + q * 0.12 + breathe);
    E.root.rotation.set(nod, 0, roll);
    E.head.rotation.y = -this.yaw.a;
  }
}
