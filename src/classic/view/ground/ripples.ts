// Waves through the ground itself. Wrap a ground material once with withRipples(); the effects start the waves.
// Nothing is drawn on top: the surface really lifts where it is finely meshed, and always bends its light.
import { Vector4 } from 'three';
import type { Material } from 'three';
import { clamp } from '../../../math/index.ts';
import { patchShader } from '../materials/index.ts';

const MAX_RIPPLES = 8;
/** However big a wave looks, the surface never really rises past this, or it would swallow the rails. The rest is light. */
const MAX_LIFT = 5;

interface Ripple {
  x: number;
  y: number;
  /** It grows from one radius to the other, quickly at first by the power `ease`. */
  from: number;
  to: number;
  ease: number;
  width: number;
  /** Negative for a trough. */
  height: number;
  /** Seconds; below 0 it has yet to start. */
  age: number;
  life: number;
}
const ripples: Ripple[] = [];

const uniforms = {
  /** Centre x and z, radius, height. */
  uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new Vector4()) },
  uRippleWidths: { value: new Float32Array(MAX_RIPPLES) },
  uRippleCount: { value: 0 },
};

const HEAD = /* glsl */ `
varying vec2 vRippleAt;
uniform vec4 uRipples[${MAX_RIPPLES}];
uniform float uRippleWidths[${MAX_RIPPLES}];
uniform int uRippleCount;
`;

const LIFT_SURFACE = /* glsl */ `
{
  vec4 inModel = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
  inModel = instanceMatrix * inModel;
  #endif
  vRippleAt = (modelMatrix * inModel).xz;
  float lift = 0.;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRippleCount) break;
    float across = (distance(vRippleAt, uRipples[i].xy) - uRipples[i].z) / uRippleWidths[i];
    lift += uRipples[i].w * exp(-across * across);
  }
  transformed.y += lift > 0. ? ${MAX_LIFT}. * (1. - exp(-lift / ${MAX_LIFT}.)) : lift;
}`;

const BEND_LIGHT = /* glsl */ `
{
  vec2 slope = vec2(0.);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    if (i >= uRippleCount) break;
    float width = uRippleWidths[i];
    vec2 fromCentre = vRippleAt - uRipples[i].xy;
    float away = max(length(fromCentre), 1.);
    float across = (away - uRipples[i].z) / width;
    slope += fromCentre / away * (-2. * across / width * uRipples[i].w * exp(-across * across));
  }
  normal = normalize(normal - (viewMatrix * vec4(slope.x, 0., slope.y, 0.)).xyz * 1.5);
}`;

/** Makes a material carry the waves: the ground's, or that of anything instanced that lies flat on it. */
export const withRipples = <M extends Material>(material: M): M =>
  patchShader(material, {
    name: 'ripples',
    uniforms,
    vertex: { after: { common: HEAD, begin_vertex: LIFT_SURFACE } },
    fragment: { after: { common: HEAD }, before: { normal_fragment_maps: BEND_LIGHT } },
  });

/** Height the waves add at a point, for anything that wants to ride them. */
export function rippleHeightAt(x: number, y: number): number {
  let lift = 0;
  for (let i = 0; i < uniforms.uRippleCount.value; i++) {
    const ripple = uniforms.uRipples.value[i]!;
    const across = (Math.hypot(x - ripple.x, y - ripple.y) - ripple.z) / uniforms.uRippleWidths.value[i]!;
    lift += ripple.w * Math.exp(-across * across);
  }
  return lift > 0 ? MAX_LIFT * (1 - Math.exp(-lift / MAX_LIFT)) : lift;
}

/** Starts a wave. When all are busy, the flattest gives way if it is flatter than this one. */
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
  const ripple: Ripple = { x, y, from, to, width, height, age: -delay, life, ease };
  if (ripples.length < MAX_RIPPLES) {
    ripples.push(ripple);
    return;
  }
  let flattest = 0;
  for (let i = 1; i < ripples.length; i++)
    if (heightLeft(ripples[i]!) < heightLeft(ripples[flattest]!)) flattest = i;
  if (heightLeft(ripples[flattest]!) < Math.abs(height)) ripples[flattest] = ripple;
}
const heightLeft = (ripple: Ripple): number =>
  Math.abs(ripple.height) * (1 - clamp(ripple.age / ripple.life, 0, 1));

export function clearRipples(): void {
  ripples.length = 0;
  uniforms.uRippleCount.value = 0;
}

export function updateRipples(dt: number): void {
  for (let i = ripples.length - 1; i >= 0; i--) {
    const ripple = ripples[i]!;
    ripple.age += dt;
    if (ripple.age >= ripple.life) ripples.splice(i, 1);
  }
  let count = 0;
  for (const ripple of ripples) {
    if (ripple.age < 0) continue;
    const progress = ripple.age / ripple.life;
    const radius = ripple.from + (ripple.to - ripple.from) * (1 - (1 - progress) ** ripple.ease);
    const height = ripple.height * (1 - progress) ** 1.3 * Math.min(1, progress * 12);
    uniforms.uRipples.value[count]!.set(ripple.x, ripple.y, radius, height);
    uniforms.uRippleWidths.value[count] = Math.max(4, ripple.width);
    count++;
  }
  uniforms.uRippleCount.value = count;
}
