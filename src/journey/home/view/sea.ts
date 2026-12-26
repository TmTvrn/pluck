// The sea round home: wet glaze, turquoise over the shallows and deep blue further out, with a lip of foam that comes and
// goes along the shore.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';
import { patchShader } from '../../../view/materials/index.ts';
import type { Frame, Part } from '../../../white/view/index.ts';
import { TIME, awake } from '../../../white/view/index.ts';
import { ISLE } from '../land.ts';
import { PALE } from './pale.ts';

export const SEA_LEVEL = -26;
/** Where the beach goes under, on the average. */
const shoreOf = (isle: number): number => isle + 78 + 42;
const RINGS = [0, 100, 200, 300, 450, 700, 1100, 1700, 2600, 3900, 5700];
const SIDES = 120;

export class Sea implements Part {
  private readonly uCalm = { value: 0 };

  constructor(scene: THREE.Scene, isle = ISLE) {
    const shore = shoreOf(isle);
    const place: number[] = [];
    const index: number[] = [];
    RINGS.forEach((out, ring) => {
      const r = shore - 160 + out;
      for (let i = 0; i <= SIDES; i++) {
        const angle = (i / SIDES) * TAU;
        place.push(Math.cos(angle) * r, 0, Math.sin(angle) * r);
        if (!ring || !i) continue;
        const b = ring * (SIDES + 1) + i;
        const a = b - SIDES - 1;
        index.push(a - 1, a, b - 1, a, b, b - 1);
      }
    });
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
    shape.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((place.length / 3) * 2), 2));
    shape.setIndex(index);
    shape.computeVertexNormals();
    const wet = awake('#ffffff');
    Object.assign(wet, { transparent: true, roughness: 0.16, normalMap: null, roughnessMap: null });
    patchShader(wet, {
      name: `sea-${isle}`,
      uniforms: { uTime: TIME, uCalm: this.uCalm, uPale: PALE },
      vertex: {
        after: { common: 'varying vec2 vAt;', begin_vertex: 'vAt = position.xz;' },
      },
      fragment: {
        after: {
          common: `varying vec2 vAt; uniform float uTime, uCalm, uPale[7];
float shoreOff(vec2 p) {
  float a = atan(p.y, p.x);
  return length(p) - ${shore.toFixed(1)} - 26. * sin(3. * a + .6) - 14. * sin(5. * a + 2.);
}
vec2 swell(vec2 p) {
  float t = uTime * mix(.8, .3, uCalm);
  vec2 g = vec2(0.);
  g += .9 * vec2(.8, .6) * cos(dot(p, vec2(.8, .6)) * .021 + t * 1.1);
  g += .8 * vec2(-.5, .86) * cos(dot(p, vec2(-.5, .86)) * .028 + t * 1.4 + 1.3 * sin(p.x * .007));
  g += .5 * vec2(.98, -.2) * cos(dot(p, vec2(.98, -.2)) * .049 - t * 1.9 + 1.1 * sin(p.y * .012));
  g += .35 * vec2(.3, .95) * cos(dot(p, vec2(.3, .95)) * .083 + t * 2.3);
  return g;
}`,
          color_fragment: `
  float off = shoreOff(vAt);
  vec2 waves = swell(vAt);
  float deep = smoothstep(0., 210., off + 16. * waves.x);
  vec3 sea = mix(vec3(.02, .72, .66), vec3(.0, .30, .70), deep);
  sea = mix(sea, vec3(.0, .20, .60), smoothstep(150., 800., off));
  sea = mix(sea, vec3(.16, .56, .82), smoothstep(900., 3000., off));
  // Light goes through where a wave stands up.
  sea += vec3(.0, .10, .09) * smoothstep(.6, 2., waves.y + waves.x);
  sea = mix(sea, vec3(.80, .83, .86) - .12 * deep, uPale[6] * .9);
  // Two lips of foam, the outer one on its way in.
  float t = uTime * mix(.32, .12, uCalm);
  float ragged = 5. * sin(atan(vAt.y, vAt.x) * 31. + sin(uTime * .5) * 2.) + 3.5 * sin(atan(vAt.y, vAt.x) * 53. - uTime * .8);
  float beat = fract(t);
  float edge = 1. - smoothstep(9., 13., abs(off + 3. + ragged * .5 - 7. * sin(t * 6.28)));
  float line = 44. * (1. - beat) + 6.;
  float second = (1. - smoothstep(3., 6., abs(off - line - ragged))) * smoothstep(0., .3, beat) * (1. - beat * .6);
  float foam = max(edge, second * .8);
  diffuseColor.rgb = mix(sea, vec3(1., .985, .95), foam);
  // Far out it goes over into the air.
  diffuseColor.a = max(mix(.55, 1., smoothstep(-4., 130., off)), foam) * (1. - smoothstep(2700., 4500., length(vViewPosition)));`,
          normal_fragment_maps: `
  { vec2 g = swell(vAt) * .075 / (1. + length(vViewPosition) * .00035);
    normal = normalize(normal + (viewMatrix * vec4(-g.x, 0., -g.y, 0.)).xyz); }`,
        },
      },
    });
    const sea = new THREE.Mesh(shape, wet);
    sea.position.y = SEA_LEVEL;
    sea.receiveShadow = true;
    scene.add(sea);
  }

  update({ calm }: Frame): void {
    this.uCalm.value = calm ? 1 : 0;
  }
}
