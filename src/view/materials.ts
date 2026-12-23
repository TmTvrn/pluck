// The substance of the world. Everything is one of: matte (rubber, flock, foam...),
// crystal, or steel. Textures are computed in object space, so nothing needs UVs
// and nothing ever looks stretched or tiled.
import * as THREE from 'three';

/** How a matte surface feels to the thumb. */
export type Feel = 'rubber' | 'flock' | 'ribbed' | 'pores' | 'weave' | 'plaster' | 'glaze' | 'hide';
const FEEL: Record<Feel, { id: number; rough: number; sheen: number; coat: number; bump: number }> = {
  rubber: { id: 0, rough: 0.62, sheen: 0.5, coat: 0, bump: 0.35 }, flock: { id: 1, rough: 1, sheen: 1, coat: 0, bump: 1 }, ribbed: { id: 2, rough: 0.58, sheen: 0.5, coat: 0, bump: 1.5 }, pores: { id: 3, rough: 0.92, sheen: 0.6, coat: 0, bump: 1.6 },
  weave: { id: 4, rough: 0.85, sheen: 0.7, coat: 0, bump: 1.3 }, plaster: { id: 5, rough: 0.95, sheen: 0.1, coat: 0, bump: 0.7 }, glaze: { id: 6, rough: 0.35, sheen: 0, coat: 0.7, bump: 0.25 }, hide: { id: 7, rough: 0.7, sheen: 0.45, coat: 0, bump: 1.2 },
};
const NOISE = /* glsl */`
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float cell(vec3 p){vec3 i=floor(p),f=fract(p);float d=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z);vec3 o=vec3(h31(i+g),h31(i+g+17.3),h31(i+g+41.7));d=min(d,length(g+o-f));}return d;}
float feel(vec3 p,float s){
 if(FEEL==0)return vn(p*s*3.)*.3+vn(p*s*.35)*.7;
 if(FEEL==1)return vn(p*s*4.)*.7+vn(p*s*1.7)*.5;
 if(FEEL==2)return .5+.5*sin(p.y*s*2.2+vn(p*s*.18)*5.)+vn(p*s*3.)*.08;
 if(FEEL==3)return smoothstep(.12,.55,cell(p*s*.55))*.9+smoothstep(.1,.5,cell(p*s*1.6))*.3;
 if(FEEL==4){vec2 q=p.xz*s*1.1+p.y*s*.6;return max(abs(sin(q.x))*step(.5,fract(q.y/6.2832)),abs(sin(q.y))*step(.5,fract(q.x/6.2832+.25)))*.8+vn(p*s*4.)*.15;}
 if(FEEL==5)return vn(p*s*.6)*.6+vn(p*s*2.4)*.35+vn(p*s*6.)*.15;
 if(FEEL==6)return vn(p*s*.25);
 return smoothstep(.0,.5,cell(p*s*.4))*.7+vn(p*s*2.)*.2;}`;

export interface MatteOptions { color: THREE.ColorRepresentation; feel?: Feel; /** Texture frequency per world unit. */ scale?: number; /** Colour light takes at glancing angles, as if it soaked in. */ glow?: THREE.ColorRepresentation; emissive?: THREE.ColorRepresentation; vertexColors?: boolean; }
/** Soft-touch matte: diffuse, grained, with a warm translucent edge like cast silicone. */
export function matte(o: MatteOptions): THREE.MeshPhysicalMaterial {
  const f = FEEL[o.feel ?? 'rubber']; const c = new THREE.Color(o.color); const glow = new THREE.Color(o.glow ?? c.clone().offsetHSL(0.02, 0.1, 0.18));
  const m = new THREE.MeshPhysicalMaterial({ color: c, roughness: f.rough, metalness: 0, sheen: f.sheen, sheenRoughness: 0.45, sheenColor: glow.clone().multiplyScalar(0.6), clearcoat: f.coat, clearcoatRoughness: 0.25, envMapIntensity: 0.55, vertexColors: o.vertexColors ?? false, emissive: new THREE.Color(o.emissive ?? 0) });
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlow = { value: glow }; s.uniforms.uScale = { value: o.scale ?? 0.5 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vObj;varying vec3 vObjX;varying vec3 vObjY;varying vec3 vObjZ;').replace('#include <begin_vertex>', `#include <begin_vertex>
vObj=position;mat3 nm=normalMatrix;
#ifdef USE_INSTANCING
vObj+=vec3(instanceMatrix[3].x,instanceMatrix[3].y,instanceMatrix[3].z)*.37;nm=nm*mat3(instanceMatrix);
#endif
vObjX=nm[0];vObjY=nm[1];vObjZ=nm[2];`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n#define FEEL ${f.id}\nvarying vec3 vObj;varying vec3 vObjX;varying vec3 vObjY;varying vec3 vObjZ;uniform vec3 uGlow;uniform float uScale;float fv;${NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
fv=feel(vObj,uScale);{float e=.16/uScale;vec3 g=vec3(feel(vObj+vec3(e,0,0),uScale)-fv,feel(vObj+vec3(0,e,0),uScale)-fv,feel(vObj+vec3(0,0,e),uScale)-fv);
float far=clamp(1.-fwidth(vObj.x*uScale+vObj.z*uScale)*.9,0.,1.);normal=normalize(normal-(normalize(vObjX)*g.x+normalize(vObjY)*g.y+normalize(vObjZ)*g.z)*${(f.bump * 2.1).toFixed(2)}*far);diffuseColor.rgb*=mix(1.,.62+.5*fv,far*.85);}`)
      .replace('#include <opaque_fragment>', `{float r=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.2);outgoingLight+=uGlow*r*.34*(.35+length(reflectedLight.directDiffuse)*1.4);}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `matte${f.id}`; return m;
}

export interface CrystalOptions { color: THREE.ColorRepresentation; /** What its depths look like. */ deep?: THREE.ColorRepresentation; /** Lit from inside, 0..1. */ lit?: number; }
/** Cut crystal without a refraction pass: each facet looks through itself into the studio, twice. */
export function crystal(o: CrystalOptions): THREE.MeshPhysicalMaterial {
  const c = new THREE.Color(o.color); const deep = new THREE.Color(o.deep ?? c.clone().offsetHSL(0.06, 0.1, -0.28));
  const m = new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(0.25), roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, iridescence: 0.7, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 120, iridescenceThicknessMaximum: 480, flatShading: true, envMapIntensity: 1.5 });
  m.userData.lit = { value: o.lit ?? 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTint = { value: c }; s.uniforms.uDeep = { value: deep }; s.uniforms.uLit = m.userData.lit as { value: number };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;uniform vec3 uDeep;uniform float uLit;')
      .replace('#include <opaque_fragment>', `{vec3 V=normalize(vViewPosition);vec3 a=refract(-V,normal,.62);vec3 b=reflect(a,normalize(normal+vec3(.35,-.5,.2)));vec3 wa=transformDirectionByInverseViewMatrix(a,viewMatrix),wb=transformDirectionByInverseViewMatrix(b,viewMatrix);
#ifdef ENVMAP_TYPE_PMREM
vec3 ia=textureLod(envMap,wa,1.2).rgb,ib=textureLod(envMap,wb,.4).rgb;float la=dot(ia,vec3(.33)),lb=dot(ib,vec3(.33));
outgoingLight+=mix(uDeep,uTint,saturate(la*.8+lb*.5))*(.32+la*.7)+uTint*pow(saturate(lb),2.)*.9;
#endif
outgoingLight+=uTint*uLit*(.6+.9*pow(saturate(dot(normal,V)),2.));}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'crystal'; return m;
}
export const steel = (rough = 0.16, color: THREE.ColorRepresentation = '#dfe3ea'): THREE.MeshPhysicalMaterial => new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 1, envMapIntensity: 1.25, clearcoat: 0.4, clearcoatRoughness: 0.1 });

/** A photographer's studio: big soft boxes, a dark floor and one hard strip for sparkle. */
export function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const s = new THREE.Scene(); s.background = new THREE.Color('#1d1a26'); const box = (w: number, h: number, x: number, y: number, z: number, c: string, k: number): void => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(9, 5, -3, 8, -4, '#fff2dd', 7); box(4, 8, 9, 3, 2, '#ffc9a8', 2.6); box(4, 8, -9, 2, 3, '#a9b8ff', 2.6); box(12, 0.6, 0, 5, 8, '#ffffff', 11); box(1, 3, 5, 7, -7, '#ffffff', 14); box(20, 20, 0, -8, 0, '#3a2b3d', 0.6);
  const p = new THREE.PMREMGenerator(renderer); const t = p.fromScene(s, 0.02).texture; p.dispose(); return t;
}
