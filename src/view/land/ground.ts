// The ground itself: one surface, built once in tiles, with every land's colour, relief and feel in it.
import * as THREE from 'three';
import type { LandId } from '../../model/index.ts';
import {
  WELL_DISH,
  HOLD_SPECS,
  LAND_SPECS,
  PART_SPECS,
  outerRailRadius,
  distanceOutside,
} from '../../sim/layout/index.ts';
import { FLOOD_LOOK, LAND_LOOK } from '../../theme/index.ts';
import { withRipples } from '../ground/index.ts';
import type { Surface } from '../../theme/index.ts';
import {
  SURFACE_GLSL,
  LIGHT_UNIFORMS,
  STUDIO_GLSL,
  surfaceUniforms,
  SURFACE_ID,
} from '../materials/index.ts';
import { AWAKENING_GLSL, AWAKENING_UNIFORMS } from '../ground/index.ts';
import {
  CAST_GLSL,
  LAND_IDS,
  castLandAt,
  groundAt,
  reliefAt,
  near2,
  nearest,
  makeRelief,
  smoothBetween,
  valueNoise,
} from '../ground/index.ts';
const TILE = 1000;
const col = (c: string): THREE.Color => new THREE.Color(c);
const INK = LAND_IDS.map((landId) => {
  const l = LAND_LOOK[landId];
  return {
    deep: col(l.deep),
    mid: col(l.mid),
    ridge: col(l.ridge),
    vein: col(l.vein),
    accent: col(l.accent),
  };
});
const flood = LAND_IDS.map((landId) => {
  const l = LAND_LOOK[landId];
  const f = landId === 'plaster' ? l : FLOOD_LOOK[landId];
  const m = (k: 'deep' | 'mid' | 'ridge' | 'vein' | 'accent', t: number): THREE.Color =>
    col(l[k]).lerp(col(f[k]), t);
  return {
    deep: m('deep', 0.1),
    mid: m('mid', 0.17),
    ridge: m('ridge', 0.25),
    vein: m('vein', 0.17),
    accent: m('accent', 0),
  };
});
const c = new THREE.Color();
const c2 = new THREE.Color();
const rid = new THREE.Color();
const o = makeRelief();
/** Colour of the ground once it moves. */
function paint(x: number, y: number, n: number, g: number): void {
  const l = LAND_SPECS[n]!;
  let k = INK[n]!;
  if (l.id === 'plaster') k = flood[castLandAt(x - l.x, y - l.y)]!;
  c.copy(k.deep).lerp(k.mid, smoothBetween(-0.75, 0.35, o.h));
  c.lerp(
    k.vein,
    Math.min(1, o.vein * 0.75 + smoothBetween(0.45, 0.8, valueNoise(x / 1100, y / 1100, 71)) * 0.35),
  );
  c.lerp(k.ridge, smoothBetween(60, 320, g) * 0.42);
  rid.copy(k.ridge);
  for (const spec of HOLD_SPECS)
    if (spec.land === l.id) {
      const r = outerRailRadius(spec);
      c.lerp(
        c2.copy(k.deep).lerp(k.mid, 0.12),
        (l.id === 'plaster' ? 0.7 : 0.8) *
          (1 - smoothBetween(r * 0.7, r + 300, Math.hypot(x - spec.x, y - spec.y))),
      );
    }
}
const WELLS = PART_SPECS.filter((part) => part.kind === 'well');
function tile(x0: number, y0: number, size: number, cells: number, sink: number): THREE.BufferGeometry {
  const W = cells + 5;
  const step = size / cells;
  const H = new Float32Array(W * W);
  const n = cells + 1;
  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const rgb = new Float32Array(n * n * 3);
  const loose = new Float32Array(n * n);
  const ridge = new Float32Array(n * n * 3);
  const field = new Float32Array(n * n * 4);
  for (let j = 0; j < W; j++)
    for (let i = 0; i < W; i++) {
      const x = x0 + (i - 2) * step;
      const y = y0 + (j - 2) * step;
      const m = nearest(x, y);
      const e = near2.edge;
      const g = groundAt(x, y);
      const r = reliefAt(x, y, m, e, o);
      const wildly = smoothBetween(20, 280, distanceOutside(x, y));
      H[j * W + i] = g + r * (1 - 0.8 * wildly);
      if (i > 1 && j > 1 && i < W - 2 && j < W - 2) {
        const q = (j - 2) * n + i - 2;
        paint(x, y, m, g);
        c.multiplyScalar(1 - o.shade);
        rid.multiplyScalar(1 - o.shade);
        c.toArray(rgb, q * 3);
        rid.toArray(ridge, q * 3);
        field.set([o.pick, o.crisp, o.ax, o.ay], q * 4);
        loose[q] = wildly;
        let down = sink;
        for (const part of WELLS) if (Math.hypot(x - part.x, y - part.y) < part.r * WELL_DISH) down += 34;
        pos.set([x - x0, g - down, y - y0], q * 3);
      }
    }
  // Slopes from a softened height, so creases that run across the grid do not saw.
  const soft = (q: number): number =>
    H[q]! * 0.25 +
    (H[q - 1]! + H[q + 1]! + H[q - W]! + H[q + W]!) * 0.125 +
    (H[q - W - 1]! + H[q - W + 1]! + H[q + W - 1]! + H[q + W + 1]!) * 0.0625;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const q = (j + 2) * W + i + 2;
      const dx = (soft(q - 1) - soft(q + 1)) / (2 * step);
      const dz = (soft(q - W) - soft(q + W)) / (2 * step);
      const l = Math.hypot(dx, 1, dz);
      nor.set([dx / l, 1 / l, dz / l], (j * n + i) * 3);
    }
  const idx: number[] = [];
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const a = j * n + i;
      idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
  geo.setAttribute('aRidge', new THREE.BufferAttribute(ridge, 3));
  geo.setAttribute('aField', new THREE.BufferAttribute(field, 4));
  geo.setAttribute('aLoose', new THREE.BufferAttribute(loose, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  geo.boundingSphere!.radius += 60;
  return geo;
}
/** What the ground is made of, and what its ridges are made of. */
const BASE: Record<LandId, Surface> = {
  suede: 'flock',
  gill: 'ribbed',
  pith: 'pores',
  marrow: 'rubber',
  tendon: 'hide',
  plaster: 'plaster',
};
const RIDGE: Record<LandId, Surface> = {
  suede: 'flock',
  gill: 'rubber',
  pith: 'pores',
  marrow: 'plaster',
  tendon: 'weave',
  plaster: 'plaster',
};
/** Satin at most. */
const COAT: Record<LandId, number> = { suede: 0, gill: 0.16, pith: 0, marrow: 0.24, tendon: 0, plaster: 0 };
const FINE: Record<LandId, number> = {
  suede: 1,
  gill: 1,
  pith: 0.42,
  marrow: 0.7,
  tendon: 0.5,
  plaster: 0.7,
};
function groundMaterial(): THREE.Material {
  const m = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.9,
    envMapIntensity: 0.55,
    vertexColors: true,
  });
  const glow = LAND_IDS.map((landId) => col(LAND_LOOK[landId].glow));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIGHT_UNIFORMS, surfaceUniforms(), AWAKENING_UNIFORMS, {
      uGlows: { value: glow },
      uFine: { value: LAND_IDS.map((landId) => FINE[landId]) },
      uEdge: { value: LAND_IDS.map((landId) => col(LAND_LOOK[landId].mid).multiplyScalar(0.8)) },
      uPour: { value: flood.map((f) => f.mid.clone().multiplyScalar(0.8)) },
      uCoat: { value: LAND_IDS.map((landId) => COAT[landId]) },
      uFeelOf: {
        value: LAND_IDS.map(
          (landId) => new THREE.Vector2(SURFACE_ID[BASE[landId]], SURFACE_ID[RIDGE[landId]]),
        ),
      },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nattribute float aLoose;attribute vec3 aRidge;attribute vec4 aField;varying vec3 vAt;varying vec3 vRidge;varying vec4 vField;${AWAKENING_GLSL}`,
      )
      .replace(
        '#include <project_vertex>',
        `vRidge=aRidge;vField=aField;vAt=(modelMatrix*vec4(position,1.)).xyz;{float e;int n=landAt(vAt.xz,e);vec2 w=wakeAt(vAt.xz,n);
transformed.y+=(aLoose*15.*w.x*(sin(vAt.x*.0105+uTime*.8)+sin(vAt.z*.0127-uTime*.65+vAt.x*.004)))+w.y*44.*aLoose;}
#include <project_vertex>`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vAt;varying vec3 vRidge;varying vec4 vField;uniform vec3 uGlows[6];uniform float uFine[6];uniform float uCoat[6];uniform vec3 uEdge[6];uniform vec3 uPour[6];uniform vec2 uFeelOf[6];vec3 soft;vec2 wk;int ln;vec2 fb;vec4 fa;float fid;float pick;${AWAKENING_GLSL}${CAST_GLSL}${STUDIO_GLSL}${SURFACE_GLSL}
void lay(vec2 p,float s,inout vec3 sl,inout vec2 bo,float k){vec2 dx=dFdx(p)*s,dy=dFdy(p)*s;vec4 t=feelAt(p*s,dx,dy,fid);sl.xz+=t.xy*k;bo+=(t.zw-vec2(.5,.7))*k;}`,
      )
      .replace(
        '#include <color_fragment>',
        `float seam;ln=landAt(vAt.xz,seam);wk=wakeAt(vAt.xz,ln);int who=ln;vec3 hemC=uEdge[ln];bool last=uState[ln].w>.5;if(last){float e;who=castAt(vAt.xz-uLand[ln].xy,e);seam=min(seam,e);hemC=uPour[who];}
float cr=max(vField.y,fwidth(vField.x)*.75);float hem=smoothstep(50.,27.,seam);pick=smoothstep(.5-cr,.5+cr,vField.x)*(1.-hem);float hard=(1.-smoothstep(.1,.3,vField.y))*(1.-hem);
int skin=last&&wk.x<.5?ln:who;fid=pick>.5?uFeelOf[skin].y:uFeelOf[skin].x;int fi=int(fid);fa=uFeelA[fi];fb=uFeelB[fi];fb=vec2(uCoat[skin]*(1.-pick),fb.y*uFine[skin]*mix(.4,1.,smoothstep(260.,700.,distance(vAt.xz,uLand[ln].xy))));
vec3 base=mix(mix(vColor.rgb,hemC,hem),vRidge,pick)*(1.-.5*hard*smoothstep(-.1,.45,vField.x)*(1.-pick));
if(last){float g=dot(base,vec3(.3,.55,.15))*.17/(dot(hemC,vec3(.3,.55,.15))+.02);vec3 s=mix(vec3(.3,.295,.335),vec3(.53,.515,.5),smoothstep(.0,.42,g))*mix(.82,1.,uState[ln].z);diffuseColor.rgb=mix(s,base,wk.x)*(1.+wk.y*.5)+base*wk.y*.3;}else diffuseColor.rgb=wakeColour(base,ln,wk);`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=fa.x;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{vec3 up=(vec4(normal,0.)*viewMatrix).xyz;vec2 p=vAt.xz;float t=uTime;
vec2 g=vec2(cos(p.x*.0105+p.y*.003+t*.8),cos(p.y*.0127+p.x*.004-t*.65))*.13*wk.x;
vec2 o=p-uLand[ln].xy;float od=length(o)+1.;float q=(od-uLand[ln].w+40.)/170.;g+=o/od*(-q*wk.y*.55);
up=normalize(up+vec3(g.x,0.,g.y));soft=(viewMatrix*vec4(up,0.)).xyz;
vec3 sl=vec3(0.);vec2 bo=vec2(.5,.7);if(fid==2.){float r=length(o);float ph=r/74.+vField.z;float d1=length(vec2(dFdx(ph),dFdy(ph)))/6.2832*.4286;float v=(ph+2.*atan(o.y,o.x))/6.2832*.4286;vec4 q2=feelAt(vec2(.5,v),vec2(0.,d1),vec2(0.),2.);float k=fb.y*(.35+.65*smoothstep(-1.2,.2,vField.x));sl.xz+=o/(r+1.)*q2.y*k;bo+=(q2.zw-vec2(.5,.7))*k;}
else{vec2 dir=fid==4.?normalize(vField.zw+1e-4):vec2(1.,0.);vec2 tp=vec2(dot(p,dir),dot(p,vec2(-dir.y,dir.x)));lay(tp,fid==4.?.0105:fid==3.?.0043:.0062,sl,bo,fb.y);if(fid!=4.&&fid!=6.)lay(mat2(.8,.6,-.6,.8)*p,.00171,sl,bo,fb.y*.5);sl.xz=vec2(sl.x*dir.x-sl.z*dir.y,sl.x*dir.y+sl.z*dir.x);}
if(hard>0.){float bv=smoothstep(.46,.5+cr*5.,vField.x)*6.*hard;vec3 ax=dFdx(vAt),ay=dFdy(vAt);float det=ax.x*ay.z-ax.z*ay.x;vec2 gr=vec2(dFdx(bv)*ay.z-dFdy(bv)*ax.z,dFdy(bv)*ax.x-dFdx(bv)*ay.x)/(abs(det)<1e-5?1e-5:det);float gl=length(gr);sl.xz+=gr*min(1.,1.1/(gl+1e-3))*.9;}
float bead=smoothstep(17.,12.,seam);if(bead>0.){vec2 d=normalize(vec2(dFdx(seam)*dFdy(vAt.z)-dFdy(seam)*dFdx(vAt.z),dFdy(seam)*dFdx(vAt.x)-dFdx(seam)*dFdy(vAt.x))*sign(dFdx(vAt.x)*dFdy(vAt.z)-dFdy(vAt.x)*dFdx(vAt.z))+1e-6);d/=length(d)+1e-4;sl.xz=mix(sl.xz,vec2(0.),bead);up=normalize(up+vec3(d.x,0.,d.y)*(seam/13.)*1.3*bead);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.75+uGlows[ln]*.12,bead);diffuseColor.rgb*=mix(1.,.35,smoothstep(5.,0.,abs(seam-15.)));roughnessFactor=mix(roughnessFactor,.45,bead);}
diffuseColor.rgb*=(.7+.6*bo.x)*(.51+.7*bo.y);normal=normalize((viewMatrix*vec4(normalize(up-sl),0.)).xyz);roughnessFactor=clamp(roughnessFactor+(.5-bo.x)*.25,.12,1.);}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{vec3 V=normalize(vViewPosition);vec3 g=mix(uGlows[ln],diffuseColor.rgb*1.4,.45)*mix(.7,1.,wk.x)*(uState[ln].w>.5?mix(.4,1.,wk.x):1.);vec3 L=(viewMatrix*vec4(uKeyDir,0.)).xyz;float k=dot(soft,L);float rim=pow(1.-saturate(dot(mix(soft,normal,.6),V)),fa.z);
outgoingLight+=g*rim*fa.y*(.25+.55*reflectedLight.directDiffuse/(diffuseColor.rgb+.05));outgoingLight+=g*diffuseColor.rgb*uKey*fa.w*smoothstep(-.4,.2,k)*(1.-smoothstep(.2,.9,k));
if(fb.x>0.){outgoingLight-=reflectedLight.directSpecular*.6+reflectedLight.indirectSpecular*.85;float f=.045+.95*pow(1.-saturate(dot(soft,V)),5.);vec3 wn=(vec4(mix(soft,normal,.4),0.)*viewMatrix).xyz;wn=normalize(wn*vec3(1.4,1.,1.4));vec3 wv=(vec4(V,0.)*viewMatrix).xyz;vec3 r=normalize(reflect(-wv,wn)+vec3(.27,0.,.16));vec3 lit=.35+.65*reflectedLight.directDiffuse/(diffuseColor.rgb*uKey*.9+.02);outgoingLight=outgoingLight*(1.-f*fb.x)+studioAt(r,.22)*mix(vec3(1.),uGlows[ln],.4)*f*fb.x*lit*1.4;}
outgoingLight+=diffuseColor.rgb*wk.y*.5+uGlows[ln]*wk.y*wk.y*.16;}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'ground';
  return withRipples(m);
}
/** Every tile. Far out it goes on in big soft steps until the air takes it. */
export function buildGround(): THREE.Group {
  const root = new THREE.Group();
  const m = groundMaterial();
  const add = (geometry: THREE.BufferGeometry, x: number, z: number, level = 0, sharp = false): void => {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.position.set(x, 0, z);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.userData.level = level;
    mesh.userData.sharp = sharp;
    root.add(mesh);
  };
  /** The same tile through every other point, for when the lens is far back. */
  const thin = (geometry: THREE.BufferGeometry, cells: number): THREE.BufferGeometry => {
    const t = new THREE.BufferGeometry();
    for (const k in geometry.attributes) t.setAttribute(k, geometry.attributes[k]!);
    const n = cells + 1;
    const idx: number[] = [];
    for (let j = 0; j < cells; j += 2)
      for (let i = 0; i < cells; i += 2) {
        const a = j * n + i;
        idx.push(a, a + 2 * n, a + 2, a + 2, a + 2 * n, a + 2 * n + 2);
      }
    t.setIndex(idx);
    t.boundingSphere = geometry.boundingSphere;
    return t;
  };
  const fine = (x: number, y: number): boolean =>
    distanceOutside((Math.floor(x / TILE) + 0.5) * TILE, (Math.floor(y / TILE) + 0.5) * TILE) < 1000;
  for (let j = -7; j <= 6; j++)
    for (let i = -7; i <= 7; i++) {
      const x = i * TILE;
      const y = j * TILE;
      if (fine(x + 1, y + 1)) {
        const landId = LAND_IDS[nearest(x + 500, y + 500)]!;
        const far = distanceOutside(x + 500, y + 500);
        const n = far > 650 ? 40 : landId === 'marrow' || landId === 'gill' || landId === 'tendon' ? 68 : 42;
        const geometry = tile(x, y, TILE, n, 0);
        add(geometry, x, y, 1, n > 60);
        add(thin(geometry, n), x, y, 2, n > 60);
      }
    }
  const S = 24000;
  add(tile(-S / 2, -S / 2, S, 96, 60), -S / 2, -S / 2);
  return root;
}
/** Fine pieces in play, thin ones when the lens is far back or the machine is slow. Very far back, rails stop throwing shadows. */
export function setDetail(root: THREE.Group, distance: number, quality: number): void {
  const k = quality > 0.8 ? 1 : 0.8;
  for (const m of root.children) {
    const l = m.userData.level as number;
    if (l) m.visible = (l === 2) === distance > (m.userData.sharp ? 2650 : 1850) * k;
    if (m.userData.casts) m.castShadow = distance < 2600;
  }
}
