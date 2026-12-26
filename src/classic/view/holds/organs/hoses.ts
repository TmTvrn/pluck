import * as THREE from 'three';
import type { Bend } from '../../geometry/index.ts';
import { InstancedDraw, bentShadow } from '../../geometry/index.ts';
import type { MatteOptions } from '../../materials/index.ts';
import type { Mood } from '../body/index.ts';
import { flesh } from '../body/index.ts';

/** aTube: where it ends, how far a swelling has come in, how limp it lies, where it starts. */
const HOSE: Omit<Bend, 'uniforms'> = {
  name: 'tube',
  grain: 'bentPoint',
  vertex: /* glsl */ `
attribute vec4 aTube;
varying float vAlong;
varying float vSwelling;
vec3 middleAt(float along) {
  float start = aTube.w, end = aTube.x, limp = aTube.z;
  return vec3(
    sin(along * 9.42) * 4. * limp,
    mix(15., 14., along) + sin(along * 3.14159) * mix(28., -4., limp),
    -(start + (end - start) * along)
  );
}
vec3 form(vec3 point) {
  float along = point.y;
  vec3 middle = middleAt(along);
  vec3 forward = normalize(middleAt(along + .02) - middleAt(along - .02));
  vec3 side = normalize(cross(forward, vec3(0., 1., 0.)));
  vec3 up = cross(side, forward);
  float swellingAt = 1. - aTube.y;
  float swelling = smoothstep(0., .25, aTube.y) * exp(-pow((along - swellingAt) / .13, 2.));
  float ribs = 1. + .085 * sin(along * 66.);
  float cuffs = 1. + .25 * pow(abs(along - .5) * 2., 6.);
  float radius = mix(12., 8.5, aTube.z) * ribs * cuffs + swelling * 9.;
  return middle + (side * point.x + up * point.z * mix(1., .6, aTube.z)) * radius;
}
void bend(inout vec3 point, inout vec3 normal) {
  vec3 p = point;
  vAlong = p.y;
  float swellingAt = 1. - aTube.y;
  vSwelling = smoothstep(0., .25, aTube.y) * exp(-pow((p.y - swellingAt) / .15, 2.));
  point = form(p);
  vec3 across = form(p + vec3(-p.z, 0., p.x) * .1) - point;
  vec3 along = form(p + vec3(0., .008, 0.)) - point;
  normal = normalize(cross(along, across));
}
`,
  fragment: 'varying float vAlong; varying float vSwelling; uniform vec3 uHotTube;',
  paint: /* glsl */ `
diffuseColor.rgb *= .82 + .18 * sin(vAlong * 66.);
diffuseColor.rgb = mix(diffuseColor.rgb, uHotTube, vSwelling * .85);
totalEmissiveRadiance += uHotTube * vSwelling * .35;`,
};

interface Hose {
  /** How far out it starts and ends. */
  start: number;
  end: number;
  /** A swelling on its way in, 0 at the far end, 1 arrived. */
  swelling: number;
  /** Lets it lie down, 0..1. */
  limp: number;
}

/** Fat hoses with something going down them. */
export class Hoses extends InstancedDraw {
  private readonly tube = this.addInput('aTube', 4);

  constructor(parent: THREE.Object3D, capacity: number, skin: MatteOptions, hot: THREE.Color, mood: Mood) {
    const hose: Bend = { ...HOSE, uniforms: { uHotTube: { value: hot } } };
    const geometry = new THREE.CylinderGeometry(1, 1, 1, 16, 44, true).translate(0, 0.5, 0);
    super(parent, geometry, flesh(skin, mood, hose), capacity);
    this.mesh.customDepthMaterial = bentShadow(hose);
  }

  add(matrix: THREE.Matrix4, { start, end, swelling, limp }: Hose): void {
    const i = this.place(matrix);
    if (i >= 0) this.tube.setXYZW(i, end, swelling, limp, start);
  }
}
