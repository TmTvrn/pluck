// Waves through the ground itself. Wrap a ground material once with rippled(); Fx drives the waves.
// Nothing is drawn on top: the surface really lifts where it is finely meshed, and always bends its light.
import { Vector4 } from 'three';
import type { Material } from 'three';
import { clamp } from '../../math/index.ts';

export const RIPPLES = 8;
/** However big the wave looks, the surface never really rises past this, or it would swallow the rails. The rest is light. */
const LIFT = 5;
/** One wave each: centre x, centre z, radius, height (0 is asleep). A negative height is a trough. */
const wave = Array.from(
  { length: RIPPLES },
  () => new Vector4(),
); /** Width of each wave, and nothing else. */
const wide = Array.from({ length: RIPPLES }, () => new Vector4(1, 0, 0, 0));
const uniforms = { uWave: { value: wave }, uWide: { value: wide }, uWaves: { value: 0 } };
interface Going {
  x: number;
  y: number;
  from: number;
  to: number;
  width: number;
  height: number;
  age: number;
  life: number;
  ease: number;
}
const going: Going[] = [];

/** Makes a ground material carry the waves (or anything instanced that lies flat on it). Call it on the result of matte(); it keeps everything the material already does. */
export function withRipples<T extends Material>(m: T): T {
  const was = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  const head = /* glsl */ `\nvarying vec2 vRip;uniform vec4 uWave[${RIPPLES}];uniform vec4 uWide[${RIPPLES}];uniform int uWaves;\n`;
  m.onBeforeCompile = (s, renderer) => {
    was.call(m, s, renderer);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${head}`).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
{vec4 rw=vec4(transformed,1.);
#ifdef USE_INSTANCING
rw=instanceMatrix*rw;
#endif
vRip=(modelMatrix*rw).xz;float lift=0.;for(int i=0;i<${RIPPLES};i++){if(i>=uWaves)break;float q=(distance(vRip,uWave[i].xy)-uWave[i].z)/uWide[i].x;lift+=uWave[i].w*exp(-q*q);}transformed.y+=lift>0.?${LIFT}.*(1.-exp(-lift/${LIFT}.)):lift;}`,
    );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>${head}`)
      .replace(
        '#include <normal_fragment_maps>',
        `{vec2 g=vec2(0.);for(int i=0;i<${RIPPLES};i++){if(i>=uWaves)break;vec2 d=vRip-uWave[i].xy;float l=max(length(d),1.);float q=(l-uWave[i].z)/uWide[i].x;g+=d/l*(-2.*q/uWide[i].x*uWave[i].w*exp(-q*q));}normal=normalize(normal-(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz*1.5);}\n#include <normal_fragment_maps>`,
      );
  };
  m.customProgramCacheKey = () => `${key.call(m)}+ripple`;
  m.needsUpdate = true;
  return m;
}
/** Height the waves add at a point, for anything that wants to ride them. */
export function rippleHeightAt(x: number, y: number): number {
  if (!uniforms.uWaves.value) return 0;
  let h = 0;
  for (let i = 0; i < uniforms.uWaves.value; i++) {
    const w = wave[i]!;
    const q = (Math.hypot(x - w.x, y - w.y) - w.z) / wide[i]!.x;
    h += w.w * Math.exp(-q * q);
  }
  return h > 0 ? LIFT * (1 - Math.exp(-h / LIFT)) : h;
}

/** Starts a wave. When all are busy, the flattest gives way. */
export function startRipple(
  x: number,
  y: number,
  from: number,
  to: number,
  width: number,
  height: number,
  life: number,
  delay = 0,
  ease = 2,
): void {
  const g: Going = { x, y, from, to, width, height, age: -delay, life, ease };
  if (going.length < RIPPLES) {
    going.push(g);
    return;
  }
  let low = 0;
  for (let i = 1; i < going.length; i++) if (level(going[i]!) < level(going[low]!)) low = i;
  if (level(going[low]!) < Math.abs(height)) going[low] = g;
}
const level = (g: Going): number => Math.abs(g.height) * (1 - clamp(g.age / g.life, 0, 1));
export function clearRipples(): void {
  going.length = 0;
  uniforms.uWaves.value = 0;
}
export function updateRipples(dt: number): void {
  let n = 0;
  for (let i = going.length - 1; i >= 0; i--) {
    const g = going[i]!;
    g.age += dt;
    if (g.age >= g.life) {
      going.splice(i, 1);
    }
  }
  for (const g of going) {
    if (g.age < 0) continue;
    const t = g.age / g.life;
    const r = g.from + (g.to - g.from) * (1 - (1 - t) ** g.ease);
    wave[n]!.set(g.x, g.y, r, g.height * (1 - t) ** 1.3 * Math.min(1, t * 12));
    wide[n]!.x = Math.max(4, g.width);
    n++;
  }
  uniforms.uWaves.value = n;
}

/** When a Hold lets go: seconds after 'freed' that the great wave leaves it, how far it goes, and how long it takes. The land wakes as it passes. */
export const FREED = { wave: 1, stillWave: 1.7, reach: 2200, travel: 3 } as const;
/** Where that wave is now; 0 before it leaves. The Still's is slower. */
export function freedWaveRadius(since: number, still = false): number {
  const t = (since - (still ? FREED.stillWave : FREED.wave)) / (still ? FREED.travel * 1.6 : FREED.travel);
  return t <= 0 ? 0 : FREED.reach * (1 - (1 - Math.min(1, t)) ** 1.6);
}
