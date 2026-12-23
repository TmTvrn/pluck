// Pieces more than one Hold is made of: cushions, teeth, curling hoods, mouths, tongues, tubes and fingers.
import * as THREE from 'three';
import { ROLE_COLOR } from '../../theme/index.ts';
import { fuse } from '../geometry/index.ts';
import type { MatteOptions } from '../materials/index.ts';
import type { Mood, Shape } from './creature-kit.ts';
import { Pool, NORMAL_OF, flesh, lathe, lump, shadowOf, sheet } from './creature-kit.ts';
import type { Skin } from './hold-body.ts';

/** A round cushion, piped round its waist, with a dimple for a stone. Radius 27. */
export const CUSHION = 27;
export function cushion(skin: Skin, piping = skin.pale, n = 26): THREE.BufferGeometry {
  return fuse([
    {
      g: lathe(
        [
          [0, 0],
          [22, 0],
          [25.6, 3],
          [27, 8],
          [26, 12.5],
          [22.5, 16.4],
          [18, 17.6],
          [14, 16.6],
          [0, 13.5],
        ]
          .filter((_, i) => n > 12 || i % 2 === 0)
          .map(([x, y]) => [x!, y!] as const),
        n,
      ),
      color: '#ffffff',
      feel: skin.feel,
      tint: true,
      foot: [0.35, 7],
    },
    {
      g: new THREE.TorusGeometry(26.2, 2.1, n > 12 ? 6 : 3, n).rotateX(Math.PI / 2).translate(0, 9.6, 0),
      color: piping,
      feel: 'rubber',
      tint: false,
    },
  ]);
}
/** Hard edges on a soft thing. */
const cut = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => {
  const q = geometry.toNonIndexed();
  q.computeVertexNormals();
  return q;
};
/** A tall soft bulb with a seat for a stone. Radius 27. */
export const bulb = (skin: Skin, n = 28): THREE.BufferGeometry =>
  fuse([
    {
      g: lathe(
        [
          [0, 0],
          [21, 0],
          [26, 5],
          [27.4, 13],
          [25.4, 22],
          [20, 28.5],
          [15.5, 30],
          [12.6, 28],
          [0, 24],
        ]
          .filter((_, i) => n > 12 || i % 2 === 0)
          .map(([x, y]) => [x!, y!] as const),
        n,
      ),
      color: '#ffffff',
      feel: skin.feel,
      tint: true,
      foot: [0.4, 9],
    },
    {
      g: new THREE.TorusGeometry(27, 2.3, n > 12 ? 6 : 3, n).rotateX(Math.PI / 2).translate(0, 9, 0),
      color: skin.raw,
      feel: 'rubber',
    },
  ]);
/** A plain tooth: worn, blunt, set in its own gum. Leans toward +z. */
export function tooth(skin: Skin, n = 22): THREE.BufferGeometry {
  return fuse([
    {
      g: lathe(
        [
          [0, 0],
          [22, 0],
          [26, 3.5],
          [26.4, 8],
          [22, 13],
          [15, 15],
          [0, 15],
        ],
        n,
      ),
      color: '#ffffff',
      feel: skin.feel,
      tint: true,
      foot: [0.35, 7],
    },
    {
      g: cut(
        lathe(
          [
            [14.5, 8],
            [18.5, 17],
            [15, 31],
            [7.6, 47],
            [2.6, 52],
            [0, 52.6],
          ],
          8,
        )
          .scale(1.1, 1, 0.74)
          .rotateX(0.24),
      ),
      color: '#fff0c4',
      feel: 'glaze',
      foot: [0.5, 20],
    },
  ]);
}

/** A sheet standing in a circle that can curl in over the middle or fold back. Built flat: x is the arc from the back, z the height. */
export interface HoodSet {
  uBase: THREE.IUniform;
  uCurl: THREE.IUniform;
  uFlare: THREE.IUniform;
  uFoot: THREE.IUniform;
  uRib: THREE.IUniform;
  uT: THREE.IUniform;
  uInside: THREE.IUniform;
}
const HOOD: Omit<Shape, 'uniforms'> = {
  key: 'hood',
  vert: `uniform float uBase;uniform float uCurl;uniform float uFlare;uniform float uFoot;uniform float uRib;uniform float uT;varying float vSide;varying float vUp;
vec3 form(vec3 p){float a=p.x/uBase;float u=p.z;float c=abs(uCurl)<.0015?.0015:uCurl;c*=1.+.05*sin(uT*2.1+a*2.);float b=uFlare-c*u;float o=(cos(b)-cos(uFlare))/c,h=(sin(uFlare)-sin(b))/c;float q=p.y+uRib*sin(a*11.)*smoothstep(0.,30.,u);float r=max(1.5,uBase+o+q*cos(b));return vec3(-sin(a)*r,uFoot+h-q*sin(b),cos(a)*r);}
${NORMAL_OF}void shape(inout vec3 p,inout vec3 n){vSide=step(p.y,0.);vUp=p.z;n=normalOf(p,n);p=form(p);}`,
  frag: 'varying float vSide;varying float vUp;uniform vec3 uInside;',
  paint:
    'diffuseColor.rgb=mix(diffuseColor.rgb,uInside,vSide);diffuseColor.rgb*=.66+.34*smoothstep(-2.,18.,vUp);',
};
export class Hood {
  readonly mesh: THREE.Mesh;
  readonly u: HoodSet;
  constructor(
    parent: THREE.Object3D,
    m: Mood,
    o: MatteOptions,
    inside: THREE.Color,
    base: number,
    foot: number,
    sheets: THREE.BufferGeometry,
    rib = 0,
  ) {
    this.u = {
      uBase: { value: base },
      uCurl: { value: 0 },
      uFlare: { value: 0.1 },
      uFoot: { value: foot },
      uRib: { value: rib },
      uT: m.uT,
      uInside: { value: inside },
    };
    this.mesh = lump(sheets, o, m, parent, { ...HOOD, uniforms: { ...this.u } });
  }
  set(curl: number, flare: number): void {
    this.u.uCurl.value = curl;
    this.u.uFlare.value = flare;
  }
}
/** One leaf for a hood: `wide` at the foot, narrowing by `taper` toward a rounded top, centred `at` along the arc. */
export function leaf(
  wide: number,
  thick: number,
  tall: number,
  at = 0,
  taper = 0.4,
  nx = 14,
  nz = 16,
): THREE.BufferGeometry {
  const geometry = sheet(wide, thick, tall, thick * 0.48, nx, nz).translate(0, 0, tall / 2);
  const p = geometry.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const k = p.getZ(i) / tall;
    const x = p.getX(i) / (wide / 2);
    p.setX(i, at + p.getX(i) * (1 - taper * k * k));
    p.setZ(i, p.getZ(i) * (1 - 0.22 * x * x * (0.3 + taper)));
  }
  return geometry;
}

// ---- mouths ----------------------------------------------------------------------------------------
const uniform = (v: number): { value: number } => ({ value: v });
/** Lips and cheeks in one ring. uOpen: pursed to gaping. uAir: breathed in (1) or blown out (-1). */
export class Mouth {
  readonly u = {
    uGape: uniform(0),
    uAir: uniform(0),
    uOut: uniform(0),
    uLick: uniform(0),
    uWag: uniform(0),
    uGulp: uniform(0),
  };
  readonly root = new THREE.Group();
  private tongue: THREE.Mesh;
  constructor(
    parent: THREE.Object3D,
    private m: Mood,
    skin: Skin,
    r: number,
    lip: THREE.Color,
  ) {
    parent.add(this.root);
    const A = 96;
    const B = 26;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) pos.push((i / A) * Math.PI * 2, 0, j / B);
    for (let i = 0; i < A; i++)
      for (let j = 0; j < B; j++) {
        const q = i * (B + 1) + j;
        idx.push(q, q + B + 1, q + 1, q + 1, q + B + 1, q + B + 2);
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
    const size = { uSize: { value: r }, uLip: { value: lip } };
    const u = { ...this.u, ...size, uT: m.uT };
    lump(geometry, { color: skin.main, feel: skin.feel, scale: skin.scale, glow: skin.glow }, m, this.root, {
      key: 'mouth',
      swap: [['vObj=position;', 'vObj=clayP;']],
      uniforms: u,
      frag: 'varying float vRun;varying float vAng;uniform vec3 uLip;uniform float uGape;',
      paint:
        'diffuseColor.rgb=mix(diffuseColor.rgb,uLip,smoothstep(.5,.3,vRun));diffuseColor.rgb*=1.-.5*smoothstep(.1,.0,abs(vRun-.52));diffuseColor.rgb*=.6+.4*smoothstep(1.,.86,vRun);diffuseColor.rgb*=1.-(1.-uGape)*.2*(.5+.5*sin(vAng*18.))*smoothstep(.3,.05,vRun);',
      vert: `uniform float uGape;uniform float uAir;uniform float uSize;uniform float uT;varying float vRun;varying float vAng;
vec3 form(vec3 p){float a=p.x,s=p.z;float f=uAir;float lr=uSize*.215*(1.+.16*f);float hole=uSize*mix(.1,.66,uGape)*(1.+.05*sin(a*3.+uT*2.));float pk=1.-uGape;float ly=uSize*(.42+.12*f)+pk*uSize*.1;float lc=hole+lr;float r,y;
if(s<.52){float t=mix(-1.1,2.75,s/.52);r=lc-cos(t)*lr;y=ly+sin(t)*lr*1.05;float w=pk*sin(a*18.)*(1.-s/.52);y+=w*2.2;r+=w*.8;}
else{float k=(s-.52)/.48;float r1=lc-cos(2.75)*lr,y1=ly+sin(2.75)*lr*1.05;float R=uSize*(1.36+.1*f);r=mix(r1,R,1.-pow(1.-k,1.5));y=y1*(1.-k*k*k)+sin(k*3.14159)*uSize*(.13+.13*max(0.,f));y+=sin(a*5.+1.)*1.2*sin(k*3.14);}
return vec3(sin(a)*r,y,-cos(a)*r);}
void shape(inout vec3 p,inout vec3 n){vec3 q=p;vRun=q.z;vAng=q.x;p=form(q);vec3 A=form(q+vec3(.01,0.,0.))-p,B=form(q+vec3(0.,0.,.012))-p;n=normalize(cross(A,B));}`,
    });
    // The throat: a disc that is a hole. Every pixel looks down through it to where the wall would be.
    const deep = new THREE.Mesh(
      new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: {
          ...u,
          ...m,
          uWall: { value: skin.raw },
          uWarn: { value: new THREE.Color(ROLE_COLOR.warn) },
        },
        vertexShader:
          'uniform float uGape;uniform float uSize;varying vec3 vMouth;varying vec3 vLook;varying float vHole;void main(){vHole=uSize*mix(.1,.66,uGape)+5.;vMouth=vec3(position.x*vHole,uSize*.34,position.z*vHole);vLook=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-vMouth;gl_Position=projectionMatrix*modelViewMatrix*vec4(vMouth,1.);}',
        fragmentShader: `uniform vec3 uWall;uniform vec3 uWarn;varying vec3 vMouth;varying vec3 vLook;varying float vHole;uniform float uT;uniform float uAir;uniform float uGulp;uniform float uWind;uniform float uDust;
void main(){vec3 rd=-normalize(vLook);vec2 o=vMouth.xz,d=rd.xz;float A=dot(d,d)+1e-5,B=dot(o,d),C=dot(o,o)-vHole*vHole*.98;float t=(-B+sqrt(max(0.,B*B-A*C)))/A;vec3 q=vMouth+rd*t;float dep=vMouth.y-q.y;float an=atan(q.z,q.x);
float ph=dep*.2+sin(an*2.)*.5+uT*(1.1+uAir*5.);float ring=.5+.5*sin(ph);float up=.5+.5*cos(ph);float fold=.5+.5*sin(an*9.+dep*.02);float lit=.42+.5*dot(normalize(q.xz),normalize(vec2(.62,.5)));vec3 wall=uWall*(.35+.75*ring*lit+.35*up)*(.82+.25*fold)*1.15+vec3(1.,.6,.5)*.16*pow(ring,8.)*lit;
wall*=smoothstep(-4.,26.,dep)*.55+.45;wall=mix(vec3(.018,.002,.014),wall,exp(-max(0.,dep-8.)/62.));wall+=uWall*exp(-pow((dep-uGulp*190.)/20.,2.))*step(.01,uGulp)*.6+uWarn*uWind*exp(-pow((dep-60.)/40.,2.))*.5;float g=dot(wall,vec3(.32,.5,.18));wall=mix(wall,g*vec3(.86,.82,.92)*.8+.02,uDust*.72);
gl_FragColor=vec4(wall,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      }),
    );
    this.root.add(deep);
    const tg = sheet(r * 0.62, r * 0.2, r * 1.5, r * 0.09, 10, 22);
    const tp = tg.attributes.position!;
    for (let i = 0; i < tp.count; i++) tp.setZ(i, tp.getZ(i) / (r * 1.5) + 0.5); // z 0..1 along
    this.tongue = lump(tg, { color: skin.raw, feel: 'pores', scale: 0.75, glow: '#ffb0b8' }, m, this.root, {
      key: 'tongue',
      swap: [['vObj=position;', 'vObj=clayP;']],
      uniforms: u,
      vert: `uniform float uSize;uniform float uGape;uniform float uAir;uniform float uOut;uniform float uLick;uniform float uWag;uniform float uT;varying float vAl;varying float vAc;vec3 form(vec3 p){float s=p.z;float L=uSize*(.35+1.15*uOut);float u=s*L;float w=.72+.5*sin(min(1.,s*1.12)*2.7);w*=1.-.35*smoothstep(.86,1.,s);float R=uSize*(mix(.1,.66,uGape)+.235);w*=mix(.62,1.05,uGape);float k=u/R;float y=uSize*(.2+(.6+.14*max(0.,uAir))*smoothstep(-.1,.8,k)-.05*exp(-k*k*9.)-.3*smoothstep(R+uSize*.14,uSize*1.25,u)-.5*smoothstep(uSize*1.2,uSize*1.65,u));float x=p.x*w;y+=uLick*s*s*uSize*.62;float bend=uWag*s*s;x+=bend*uSize*.6;return vec3(-x,y+p.y*(1.-.4*s)-exp(-p.x*p.x/22.)*3.*step(0.,p.y),-u+p.z*0.);}vec3 normalOf(vec3 p,vec3 n){vec3 o=form(p);vec3 a=form(p+vec3(.5,0.,0.))-o,b=form(p+vec3(0.,0.,.012))-o;vec3 m=normalize(cross(b,a));return n.y<0.?-m:abs(n.y)<.3?normalize(m*.3+vec3(-n.x,0.,-n.z)):m;}void shape(inout vec3 p,inout vec3 n){vAl=p.z;vAc=p.x;n=normalOf(p,n);p=form(p);}`,
      frag: 'varying float vAl;varying float vAc;',
      paint:
        'diffuseColor.rgb=mix(diffuseColor.rgb*.45,diffuseColor.rgb*1.15+vec3(.05,.02,.03),smoothstep(.05,.5,vAl));diffuseColor.rgb*=1.-.3*exp(-vAc*vAc/8.);',
    });
  }
  /** yaw: where it points. out: how far the tongue lolls. */
  set(yaw: number, gape: number, fill: number, out: number, lick: number, wag: number, gulp = 0): void {
    const u = this.u;
    u.uGape.value = gape;
    u.uAir.value = fill;
    u.uOut.value = out;
    u.uLick.value = lick;
    u.uWag.value = wag;
    u.uGulp.value = gulp;
    this.tongue.rotation.y = -yaw;
    this.tongue.visible = gape > 0.12 && out > 0.02;
    void this.m;
  }
}

// ---- tubes ------------------------------------------------------------------------------------------
const TUBE: Shape = {
  key: 'tube',
  swap: [['vObj=position;', 'vObj=clayP;']],
  vert: `attribute vec4 aTube;varying float vS;varying float vBul;vec3 mid(float s){float r0=aTube.w;float L=aTube.x;float limp=aTube.z;return vec3(sin(s*9.42)*4.*limp,mix(15.,14.,s)+sin(s*3.14159)*mix(28.,-4.,limp),-(r0+(L-r0)*s));}
vec3 form(vec3 p){float s=p.y;vec3 c=mid(s);vec3 d=normalize(mid(s+.02)-mid(s-.02));vec3 x=normalize(cross(d,vec3(0.,1.,0.)));vec3 y=cross(x,d);float at=1.-aTube.y;float b=smoothstep(0.,.25,aTube.y)*exp(-pow((s-at)/.13,2.));float r=mix(12.,8.5,aTube.z)*(1.+.085*sin(s*66.))*(1.+.25*pow(abs(s-.5)*2.,6.))+b*9.;return c+(x*p.x+y*p.z*mix(1.,.6,aTube.z))*r;}
void shape(inout vec3 p,inout vec3 n){vec3 q=p;vS=q.y;float at=1.-aTube.y;vBul=smoothstep(0.,.25,aTube.y)*exp(-pow((q.y-at)/.15,2.));p=form(q);vec3 t=vec3(-q.z,0.,q.x)*.1;vec3 A=form(q+t)-p,B=form(q+vec3(0.,.008,0.))-p;n=normalize(cross(B,A));}`,
  frag: 'varying float vS;varying float vBul;uniform vec3 uHotTube;',
  paint:
    'diffuseColor.rgb*=.82+.18*sin(vS*66.);diffuseColor.rgb=mix(diffuseColor.rgb,uHotTube,vBul*.85);totalEmissiveRadiance+=uHotTube*vBul*.35;',
};
/** Fat hoses with something going down them. */
export class Tubes extends Pool {
  private tube: THREE.InstancedBufferAttribute;
  constructor(parent: THREE.Object3D, max: number, o: MatteOptions, hot: THREE.Color, m: Mood) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 16, 44, true).translate(0, 0.5, 0);
    const t = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('aTube', t);
    const f = flesh(o, m, { ...TUBE, uniforms: { uHotTube: { value: hot } } });
    super(g, f.mat, max, parent);
    this.tube = t;
    this.mesh.customDepthMaterial = shadowOf(f.shape);
  }
  /** From `from` out to `long`; `v` moves a swelling inward; `limp` lets it lie down. */
  add(m: THREE.Matrix4, long: number, v: number, limp: number, from: number): void {
    if (this.n >= this.max) return;
    this.mesh.setMatrixAt(this.n, m);
    this.tube.setXYZW(this.n++, long, v, limp, from);
  }
  override end(): void {
    super.end();
    this.tube.needsUpdate = true;
  }
}
/** A padded sleeve one unit long toward -z, for the bones of fingers. */
export function sleeve(skin: Skin, n = 20): THREE.BufferGeometry {
  const g = lathe(
    [
      [0, 0],
      [0.5, 0.0],
      [0.84, 0.06],
      [1, 0.2],
      [0.9, 0.36],
      [0.98, 0.5],
      [0.9, 0.64],
      [1, 0.8],
      [0.84, 0.94],
      [0.5, 1],
      [0, 1],
    ],
    n,
  ).rotateX(-Math.PI / 2);
  return fuse([
    { g, color: '#ffffff', feel: skin.feel, tint: true },
    {
      g: new THREE.TorusGeometry(0.96, 0.09, n > 12 ? 6 : 3, n).translate(0, 0, -0.36),
      color: skin.raw,
      feel: 'rubber',
    },
    {
      g: new THREE.TorusGeometry(0.96, 0.09, n > 12 ? 6 : 3, n).translate(0, 0, -0.64),
      color: skin.raw,
      feel: 'rubber',
    },
  ]);
}
