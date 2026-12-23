// Roots a material in the land: things made of it fade while the land is still, leap as the waking front passes,
// and then sway, turn or hover for as long as they stand.
import type * as THREE from 'three';
import { AWAKENING_GLSL, AWAKENING_UNIFORMS } from '../../ground/index.ts';
import { patchShader } from '../../materials/index.ts';

interface RootedMotion {
  /** Leans to and fro, more the taller it is: sideways units per unit of height squared. */
  sway?: number;
  /** Turns on the spot, in radians a second. */
  turn?: number;
  /** Hovers about this many units up. */
  hover?: number;
  /** Lies down, trembling, where you spin past. */
  liesDown?: boolean;
  /** Lights up now and then, in slow rings from the middle of the land. */
  chimes?: boolean;
}

const float = (value: number): string => value.toFixed(4);

const turning = (speed: number): string => /* glsl */ `
  {
    float handed = fract(phase * 7.3) > .5 ? 1. : -1.;
    float angle = uTime * ${float(speed)} * awake.x * handed + awake.y * 1.5;
    float c = cos(angle), s = sin(angle);
    transformed.xz = mat2(c, s, -s, c) * transformed.xz;
  }`;

const hovering = (height: number): string => /* glsl */ `
  transformed.y += (
    ${float(height)} * (.6 + .4 * sin(uTime * .9 + phase * 9.)) * awake.x + awake.y * 30.
  ) / size;`;

const swaying = (amount: number): string => /* glsl */ `
  {
    float lean = height * height * ${float(amount)} * (.25 + awake.x);
    transformed.x += lean * sin(uTime * 1.25 + phase * 6. + at.x * .006);
    transformed.z += lean * .7 * cos(uTime * 1.02 + phase * 5. + at.z * .006);
  }`;

const LYING_DOWN = /* glsl */ `
  {
    vec2 fromTop = at.xz - uTopWind.xy;
    float toTop = length(fromTop) + .01;
    float blown = 1. - smoothstep(uTopWind.z * .45, uTopWind.z * 1.25, toTop);
    vec2 away = (vec4(fromTop.x / toTop, 0., fromTop.y / toTop, 0.) * instanceMatrix).xz / (size * size);
    transformed.xz += away * blown * height * (1.1 + .3 * sin(uTime * 30. + phase * 20.));
    transformed.y *= 1. - .55 * blown;
  }`;

const CHIMING = /* glsl */ `
  float fromMiddle = length(at.xz - uLand[land].xy);
  float chime = pow(max(0., sin(uTime * .7 - fromMiddle * .0055 + phase * 2.)), 18.);
  vLit += awake.x * (.1 + .75 * chime) + awake.y * .8;`;
const FLASHING = 'vLit += awake.y * .25;';

export function rooted<M extends THREE.Material>(material: M, motion: RootedMotion): M {
  const { sway, turn, hover, liesDown, chimes } = motion;
  return patchShader(material, {
    name: `rooted${JSON.stringify(motion)}`,
    uniforms: AWAKENING_UNIFORMS,
    vertex: {
      after: { common: AWAKENING_GLSL },
      before: {
        project_vertex: /* glsl */ `
{
  vec3 at = (modelMatrix * instanceMatrix[3]).xyz;
  float toSeam;
  int land = landAt(at.xz, toSeam);
  vec2 awake = awakeAt(at.xz, land);
  /* Different for every plant, so that no two move together. */
  float phase = dot(at.xz, vec2(.0137, .0191));
  float size = length(instanceMatrix[1].xyz);
  float height = max(0., transformed.y);
  transformed *= 1. + awake.y * vec3(-.12, .75, -.12);
  ${turn ? turning(turn) : ''}
  ${hover ? hovering(hover) : ''}
  ${sway ? swaying(sway) : ''}
  ${liesDown ? LYING_DOWN : ''}
  vColor.rgb = awakeColor(vColor.rgb, land, awake);
  ${chimes ? CHIMING : FLASHING}
}`,
      },
    },
  });
}
