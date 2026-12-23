// The substance of the world. Everything is one of: matte (rubber, flock,
// foam...), crystal, or steel. Nothing needs UVs: detail is laid on in object space from one
// baked stack of tiling textures (kit/feels.ts), and its mipmaps make it settle with distance.
//
// Per-vertex and per-instance inputs, all optional, understood by every material here:
//   color (vertex) and instanceColor   multiply the colour (a crystal's tint, a matte's skin)
//   aLit (instanced float)             flash or charge, 0..1
//   aFeel, aTint (vertex floats)       only with matte({ mixed: true }); see kit/kit.ts
//   aEdge (vertex vec4)                bright cut edges for crystal; see facet() in kit/kit.ts
import * as THREE from 'three';
import type { Surface } from '../../theme/index.ts';
import { SURFACE_ID, TEXTURE_TILE, bakeSurfaces } from './surface-textures.ts';

/** The light of the land we are in. The stage writes these; every material reads them. */
export const LIGHT_UNIFORMS = {
  uKeyDir: { value: new THREE.Vector3(-0.41, 0.88, -0.25).normalize() },
  uKey: { value: new THREE.Color('#fff0dc') },
  uFill: { value: new THREE.Color('#c9b8ff') },
  uSky: { value: new THREE.Color('#5a3a78') },
  uHorizon: { value: new THREE.Color('#ff9a7a') },
  uBounce: { value: new THREE.Color('#6b2560') },
  uTime: { value: 0 },
};
/** A photographer's studio as arithmetic: coloured cyclorama, one big soft box at the key, one cool strip opposite. Crisp where a blurred map would smear. */
export const STUDIO_GLSL = /* glsl */ `
uniform vec3 uKeyDir;uniform vec3 uKey;uniform vec3 uFill;uniform vec3 uSky;uniform vec3 uHorizon;uniform vec3 uBounce;
vec3 studioAt(vec3 d,float soft){
 vec3 c=mix(uBounce*.55,uHorizon*.9,smoothstep(-.45-soft,.02+soft*.5,d.y));c=mix(c,uSky,smoothstep(.0,.3+soft,d.y));
 vec3 kx=normalize(cross(vec3(0.,1.,0.),uKeyDir)),ky=cross(uKeyDir,kx);float a=dot(d,uKeyDir);vec2 q=abs(vec2(dot(d,kx),dot(d,ky)))/max(a,.05);float e=.05+soft;
 c+=uKey*3.6*step(0.,a)*(1.-smoothstep(.42-e,.42+e,q.x))*(1.-smoothstep(.26-e,.26+e,q.y))/(1.+soft*5.);
 vec3 o=normalize(vec3(-uKeyDir.x,.32,-uKeyDir.z));vec3 ox=normalize(cross(vec3(0.,1.,0.),o));float b=dot(d,o);vec2 r=vec2(abs(dot(d,ox)),abs(d.y-.42))/max(b,.05);
 c+=uFill*1.7*step(0.,b)*(1.-smoothstep(.8-e,.8+e,r.x))*(1.-smoothstep(.07,.07+e*2.,r.y))/(1.+soft*3.);
 return c;}`;

/** rough, light caught at the rim, how tight that rim is, light soaking past the terminator, wet coat, relief. */
const FEEL: Record<Surface, readonly [number, number, number, number, number, number]> = {
  rubber: [0.5, 0.34, 2.4, 0.3, 0, 0.2],
  flock: [1, 0.62, 1.5, 0.16, 0, 0.5],
  ribbed: [0.46, 0.4, 2.2, 0.38, 0, 0.7],
  pores: [0.92, 0.36, 2, 0.3, 0, 0.7],
  weave: [0.8, 0.34, 1.9, 0.14, 0, 0.75],
  plaster: [0.95, 0.16, 2.4, 0.2, 0, 0.6],
  glaze: [0.3, 0.2, 2.8, 0.3, 0.8, 0.5],
  hide: [0.6, 0.34, 2.1, 0.26, 0, 0.55],
};
const NAMES = Object.keys(SURFACE_ID) as Surface[];
const FEEL_A = NAMES.map(
  (n) => new THREE.Vector4(...(FEEL[n].slice(0, 4) as [number, number, number, number])),
);
const FEEL_B = NAMES.map((n) => new THREE.Vector2(FEEL[n][4], FEEL[n][5]));
/** Shared by the matte shader and the ground: lays layer `id` over three planes, returns slope (xyz, object space), height and openness. */
export const SURFACE_GLSL = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uFeels;uniform vec4 uFeelA[8];uniform vec2 uFeelB[8];
vec4 feelAt(vec2 uv,vec2 dx,vec2 dy,float id){vec4 t=textureGrad(uFeels,vec3(uv,id),dx,dy);t.xy=(t.xy-.498)*4.;return t;}
void feel(vec3 p,vec3 n,float id,out vec3 slope,out vec2 body){
 vec3 dx=dFdx(p),dy=dFdy(p);slope=vec3(0.);body=vec2(0.);vec3 w=n*n;w*=w;w/=w.x+w.y+w.z+1e-5;
 if(id==2.){float r=length(p.xz)+1e-4;vec2 o=p.xz/r;float k=step(.55,w.y);w.y=max(k,smoothstep(.25,.75,w.y));w.xz=vec2(1.-w.y);vec2 dq=vec2(dot(dx.xz,o),dot(dy.xz,o));
  if(w.y>.01){vec4 t=feelAt(vec2(.5,r),vec2(0.,dq.x),vec2(0.,dq.y),id);slope.xz+=o*t.y*w.y;body+=t.zw*w.y;}
  if(w.y<.99){vec4 t=feelAt(vec2(.5,p.y),vec2(0.,dx.y),vec2(0.,dy.y),id);slope.y+=t.y*w.x;body+=t.zw*w.x;}return;}
 if(w.y>.02){vec4 t=feelAt(p.xz,dx.xz,dy.xz,id);slope.xz+=t.xy*w.y;body+=t.zw*w.y;}
 if(w.x>.02){vec4 t=feelAt(p.zy,dx.zy,dy.zy,id);slope.zy+=t.xy*w.x;body+=t.zw*w.x;}
 if(w.z>.02){vec4 t=feelAt(p.xy,dx.xy,dy.xy,id);slope.xy+=t.xy*w.z;body+=t.zw*w.z;}}`;
export const surfaceUniforms = (): Record<string, THREE.IUniform> => ({
  uFeels: { value: bakeSurfaces() },
  uFeelA: { value: FEEL_A },
  uFeelB: { value: FEEL_B },
});

export interface MatteOptions {
  color: THREE.ColorRepresentation;
  feel?: Surface;
  /** Texture frequency per world unit: one tile covers 24 / scale. */ scale?: number;
  /** Colour light takes at glancing angles, as if it soaked in. */ glow?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation;
  vertexColors?: boolean;
  /** The geometry was made by fuse(): each piece brings its own colour, feel and whether instanceColor tints it. */ mixed?: boolean;
}
/** Soft-touch matte: diffuse, grained, with light that soaks round the edges like cast silicone. */
export function matte(o: MatteOptions): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(o.color);
  const id = SURFACE_ID[o.feel ?? 'rubber'];
  const glow = new THREE.Color(o.glow ?? c.clone().offsetHSL(0.02, 0.1, 0.18));
  const m = new THREE.MeshPhysicalMaterial({
    color: c,
    roughness: FEEL[o.feel ?? 'rubber'][0],
    metalness: 0,
    envMapIntensity: 0.6,
    vertexColors: o.vertexColors ?? o.mixed ?? false,
    emissive: new THREE.Color(o.emissive ?? 0),
  });
  if (o.mixed) m.defines = { ...m.defines, MIXED: '' };
  m.userData.glow = { value: glow };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIGHT_UNIFORMS, surfaceUniforms(), {
      uGlow: m.userData.glow,
      uScale: { value: (o.scale ?? 0.5) / TEXTURE_TILE },
      uFeel: { value: id },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vObj;varying vec3 vObjN;varying vec3 vObjX;varying vec3 vObjY;varying vec3 vObjZ;varying float vLit;attribute float aLit;
#ifdef MIXED
varying float vFeel;attribute float aFeel;attribute float aTint;
#endif`,
      )
      .replace(
        '#include <color_vertex>',
        `#include <color_vertex>
#if defined(MIXED)&&defined(USE_INSTANCING_COLOR)
vColor=vec4(color*mix(vec3(1.),instanceColor.rgb,aTint),1.);
#endif`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vObj=position;vObjN=objectNormal;vLit=aLit;mat3 nm=normalMatrix;
#ifdef MIXED
vFeel=aFeel;
#endif
#ifdef USE_INSTANCING
mat3 imx=mat3(instanceMatrix);vObj=vObj*pow(abs(determinant(imx)),.3333)+vec3(instanceMatrix[3].x,0.,instanceMatrix[3].z)*.37;nm=nm*imx;
#endif
vObjX=nm[0];vObjY=nm[1];vObjZ=nm[2];`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vObj;varying vec3 vObjN;varying vec3 vObjX;varying vec3 vObjY;varying vec3 vObjZ;varying float vLit;uniform vec3 uGlow;uniform float uScale;uniform float uFeel;vec4 fa;vec2 fb;vec3 soft;
#ifdef MIXED
varying float vFeel;
#endif
${STUDIO_GLSL}${SURFACE_GLSL}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float fid=uFeel;
#ifdef MIXED
fid=floor(vFeel+.5);
#endif
int fi=int(fid);fa=uFeelA[fi];fb=uFeelB[fi];float roughnessFactor=fa.x;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
soft=normal;{vec3 sl;vec2 bo;feel(vObj*uScale,normalize(vObjN),fid,sl,bo);normal=normalize(normal-(normalize(vObjX)*sl.x+normalize(vObjY)*sl.y+normalize(vObjZ)*sl.z)*fb.y);bo=mix(vec2(.5,.7),bo,min(1.,.25+fb.y*.75));diffuseColor.rgb*=(.7+.6*bo.x)*(.51+.7*bo.y);roughnessFactor=clamp(roughnessFactor+(.5-bo.x)*.25,.08,1.);}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{vec3 V=normalize(vViewPosition);vec3 g=uGlow;
#ifdef USE_COLOR
g=mix(g,vColor.rgb*1.25+.06,.72);
#endif
float rim=pow(1.-saturate(dot(mix(soft,normal,.45),V)),fa.z);vec3 L=(viewMatrix*vec4(uKeyDir,0.)).xyz;float k=dot(soft,L);
outgoingLight+=g*rim*fa.y*(.3+1.1*reflectedLight.directDiffuse/(diffuseColor.rgb+.05)*.6);
outgoingLight+=g*diffuseColor.rgb*uKey*fa.w*smoothstep(-.55,.1,k)*(1.-smoothstep(.1,.75,k));
if(fb.x>0.){float f=.04+.96*pow(1.-saturate(dot(soft,V)),5.);vec3 r=reflect(-V,normalize(mix(soft,normal,.35)));outgoingLight=outgoingLight*(1.-f*fb.x)+studioAt((vec4(r,0.)*viewMatrix).xyz,.03)*f*fb.x*1.5;}
outgoingLight+=(g*.16+diffuseColor.rgb*(.35+.5*max(0.,k)))*vLit;}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `matte2${o.mixed ? 'm' : ''}`;
  return m;
}

export interface CrystalOptions {
  color: THREE.ColorRepresentation;
  /** What its depths look like. */ deep?: THREE.ColorRepresentation;
  /** Lit from inside, 0..1. */ lit?: number;
  /** Radius of the stone, so its inside is cut in proportion. Default 18. */ size?: number;
  vertexColors?: boolean;
}
/** Cut crystal without a refraction pass. A ray bends in at each facet, bounces between planes hidden inside, and finds the studio; red and blue bend a little differently. userData.lit.value sets the charge. */
export function crystal(o: CrystalOptions): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(o.color);
  const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
  const deep =
    o.deep === undefined
      ? new THREE.Color().setHSL(
          hsl.h + (hsl.h < 0.17 || hsl.h > 0.8 ? -0.045 : 0.045) + 1,
          Math.min(1, hsl.s),
          hsl.l * 0.4,
        )
      : new THREE.Color(o.deep);
  const m = new THREE.MeshPhysicalMaterial({
    color: '#0a0a0a',
    roughness: 0.12,
    metalness: 0,
    flatShading: true,
    envMapIntensity: 0,
    vertexColors: o.vertexColors ?? false,
  });
  m.userData.lit = { value: o.lit ?? 0 };
  m.userData.tint = { value: c };
  m.userData.deep = { value: deep };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIGHT_UNIFORMS, {
      uTint: m.userData.tint,
      uDeep: m.userData.deep,
      uLit: m.userData.lit,
      uSize: { value: 1 / (o.size ?? 18) },
    });
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vObj;varying vec3 vCam;varying mat3 vOut;varying float vLit;varying vec4 vEdge;attribute float aLit;attribute vec4 aEdge;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vObj=position;vLit=aLit;vEdge=aEdge;{mat4 mm=modelMatrix;
#ifdef USE_INSTANCING
mm=mm*instanceMatrix;
#endif
vCam=(inverse(mm)*vec4(cameraPosition,1.)).xyz;vOut=mat3(normalize(mm[0].xyz),normalize(mm[1].xyz),normalize(mm[2].xyz));}`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vObj;varying vec3 vCam;varying mat3 vOut;varying float vLit;varying vec4 vEdge;uniform vec3 uTint;uniform vec3 uDeep;uniform float uLit;uniform float uSize;
${STUDIO_GLSL}
vec3 inner(vec3 q){const vec3 a=vec3(.82,.28,.5),b=vec3(-.42,.62,.66),c=vec3(-.36,.5,-.79),d=vec3(.5,.66,-.56);return normalize(a*sign(sin(dot(q,a)*3.1-.4))+b*sign(sin(dot(q,b)*2.6+.7))+c*sign(sin(dot(q,c)*3.4-.2))+d*sign(sin(dot(q,d)*2.3+.5))*.8+.001);}
float tone(vec3 r){vec3 w=normalize(vOut*r);return .5+.5*dot(w,normalize(uKeyDir+vec3(.15,-.3,.5)));}
`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{vec3 V=normalize(vObj-vCam);vec3 N=normalize(cross(dFdx(vObj),dFdy(vObj)));if(dot(N,V)>0.)N=-N;vec3 p=vObj*uSize;
vec3 tint=uTint,deep=uDeep;
#if defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)
tint*=vColor.rgb;deep*=vColor.rgb;
#endif
float lit=uLit+vLit;vec3 r0=refract(V,N,.62);vec3 n1=inner(p+r0*.8);vec3 r1=reflect(r0,n1);vec3 n2=inner((p+r0*.8+r1*.6).yzx+.31);vec3 r2=reflect(r1,n2);
vec3 wn=normalize(vOut*N);float t1=tone(r1),t2=tone(r2);float t=t1*.5+t2*.36+.2*dot(wn,uKeyDir)+.06;t=t*t*(3.-2.*t);t=mix(t,smoothstep(.0,.9,t),.4);
vec3 pale=mix(tint,vec3(1.),.5);t=saturate(t+lit*.2);vec3 col=mix(deep,tint,smoothstep(.02,.52,t));col=mix(col,pale,smoothstep(.72,1.02,t)*.85);col*=.62+.62*t;
float ra=tone(reflect(refract(V,N,.7),n1)),ba=tone(reflect(refract(V,N,.55),n1));col+=vec3(ra-t1,0.,ba-t1)*.75*(tint+.2);
float glint=pow(max(0.,max(t1,t2)),14.);col+=pale*glint*.8;
float f=.05+.95*pow(1.-saturate(-dot(V,N)),5.);vec3 sk=studioAt(normalize(vOut*reflect(V,N)),.02);col=mix(col,sk,f*.75)+max(sk-1.2,0.)*.1;
if(vEdge.w<.5){float e=min(vEdge.x,min(vEdge.y,vEdge.z));float w=fwidth(e);float l=1.-smoothstep(w*.2,w*1.1+.2,e);col+=pale*l*(.07+.22*t+lit*.12);}
float heart=length(cross(p,r0));col=mix(col,tint*(.3+t*1.1),saturate(lit)*.45);col+=tint*lit*(.12+exp(-heart*heart*3.6)*.95)*(.4+.75*t)+vec3(.28)*lit*exp(-heart*heart*9.);
outgoingLight=col+reflectedLight.directSpecular*.6;}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'crystal2';
  return m;
}

/** Polished rail: reflects this land's own sky, horizon and ground, in crisp bands. */
export function steel(
  rough = 0.16,
  color: THREE.ColorRepresentation = '#dfe3ea',
): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: Math.max(0.12, rough),
    metalness: 1,
    envMapIntensity: 0,
  });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, LIGHT_UNIFORMS, { uSoft: { value: rough * 0.5 } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLit;varying float vLit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=aLit;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uSoft;varying float vLit;${STUDIO_GLSL}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{vec3 V=normalize(vViewPosition);vec3 r=(vec4(reflect(-V,normal),0.)*viewMatrix).xyz;vec3 c=studioAt(r,uSoft);float f=pow(1.-saturate(dot(normal,V)),4.);c=c*.92+.05;outgoingLight+=c*mix(diffuseColor.rgb,vec3(1.),f)+vLit*(uKey*.6);}
#include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => 'steel2';
  return m;
}

/** Soft ambient light for matte things: the same studio, blurred by three's own filter. */
export function bakeStudio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2a2830');
  const box = (w: number, h: number, x: number, y: number, z: number, c: string, k: number): void => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  };
  box(9, 5, -3, 8, -4, '#fff2dd', 7);
  box(4, 8, 9, 3, 2, '#ffd9c4', 2.4);
  box(4, 8, -9, 2, 3, '#bcc6ff', 2.4);
  box(12, 0.6, 0, 5, 8, '#ffffff', 8);
  box(20, 20, 0, -8, 0, '#4a3b4d', 0.6);
  const p = new THREE.PMREMGenerator(renderer);
  const t = p.fromScene(scene, 0.04).texture;
  p.dispose();
  return t;
}
