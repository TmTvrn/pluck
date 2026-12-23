// Still or moving, for everything rooted in the land: one set of uniforms, one bit of shader.
import * as THREE from 'three';
import type { World } from '../../model/index.ts';
import { LAND_SPECS } from '../../sim/layout/index.ts';
import { freedWaveRadius } from './ground-waves.ts';
import { LIGHT_UNIFORMS } from '../materials/index.ts';
const N = LAND_SPECS.length;
/** Per land: centre, radius, and how far from the Hold it has come alive. */
const uLand = { value: LAND_SPECS.map((l) => new THREE.Vector4(l.x, l.y, l.r, -1e4)) };
/** Per land: how alive, strength of the waking front, how open, 1 if it is colourless while still. */
const uState = { value: LAND_SPECS.map((l) => new THREE.Vector4(0, 0, 1, l.id === 'plaster' ? 1 : 0)) };
/** Where you are (x, z), how fast you spin, and how far your wind reaches. */
const uTop = { value: new THREE.Vector4(0, 0, 0, 60) };
export const AWAKENING_UNIFORMS = { uLand, uState, uTop, uTime: LIGHT_UNIFORMS.uTime };
export const AWAKENING_GLSL = /* glsl */ `
uniform vec4 uLand[${N}];uniform vec4 uState[${N}];uniform vec4 uTop;uniform float uTime;
int landAt(vec2 p,out float edge){p+=46.*sin(p.yx/vec2(290.,270.))+20.*sin(p.yx/vec2(113.,127.));float a=1e9,b=1e9;int n=0;for(int i=0;i<${N};i++){float d=distance(p,uLand[i].xy)-uLand[i].z;if(d<a){b=a;a=d;n=i;}else if(d<b)b=d;}edge=(b-a)*.5;return n;}
/* x: alive 0..1. y: the front passing, 0..1. */
vec2 wakeAt(vec2 p,int i){float d=distance(p,uLand[i].xy),f=uLand[i].w;float q=(d-f+40.)/170.;return vec2(1.-smoothstep(f-170.,f+50.,d),exp(-q*q)*uState[i].y);}
/* Still things are a little grey and dim; in the last land they have no colour at all. */
vec3 wakeColour(vec3 c,int i,vec2 w){float g=dot(c,vec3(.3,.55,.15));vec3 s=mix(mix(vec3(g)*vec3(.98,.96,1.04),c,.5)*.82,mix(vec3(.36,.355,.39),vec3(.66,.64,.62),smoothstep(.0,.45,g)),uState[i].w)*mix(.82,1.,uState[i].z);vec3 a=max(vec3(0.),mix(vec3(g),c,1.05))*1.02;return mix(s,a,w.x)*(1.+w.y*.5)+c*w.y*.25;}`;
const freed = new Map<string, number>();
/** Reads the world: which lands move, and how far each great wave has come. */
export function updateAwakening(world: World): void {
  freed.clear();
  for (const hold of world.holds) if (hold.freedAt !== undefined) freed.set(hold.land, hold.freedAt);
  world.lands.forEach((land, i) => {
    const at = freed.get(land.id);
    const r = at === undefined ? 1e6 : freedWaveRadius(world.time - at, land.id === 'plaster');
    const coming = at !== undefined && r < 2190;
    const front = coming
      ? r - (r === 0 ? 1e4 : 0)
      : at !== undefined || land.moving > 0.995
        ? 1e6
        : land.moving > 0.002
          ? land.moving * land.r * 2
          : -1e4;
    uLand.value[i]!.set(land.x, land.y, land.r, front);
    const s = uState.value[i]!;
    s.x = front > 0 ? 1 : 0;
    s.y = front > 0 && front < 1e5 ? 1 : 0;
    s.z = land.open;
  });
  const top = world.top;
  uTop.value.set(top.x, top.y, top.spin, top.mode === 'down' ? 20 : 62);
}
/** How alive a point is, on this side of the fence. */
export function aliveAt(x: number, y: number, land: number): number {
  const l = uLand.value[land]!;
  const d = Math.hypot(x - l.x, y - l.y);
  const t = Math.min(1, Math.max(0, (l.w + 50 - d) / 220));
  return t * t * (3 - 2 * t);
}
