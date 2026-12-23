import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { Bend } from '../../geometry/index.ts';
import { InstancedDraw } from '../../geometry/index.ts';
import type { MatteOptions } from '../../materials/index.ts';
import type { Mood } from './flesh.ts';
import { flesh } from './flesh.ts';
import { cracksThrough } from './flesh.glsl.ts';

/** aSoft: size, heat, cracks, seed. */
const COPY: Omit<Bend, 'uniforms'> = {
  name: 'many',
  grain: 'position + vec3(aSoft.w * 41., 0., aSoft.w * 73.)',
  vertex: /* glsl */ `
attribute vec4 aSoft;
varying vec4 vSoft;
varying vec3 vRaw;
void bend(inout vec3 point, inout vec3 normal) {
  vSoft = aSoft;
  vRaw = point * aSoft.x + aSoft.w * 53.;
}
`,
  fragment: 'varying vec4 vSoft; varying vec3 vRaw; uniform vec3 uWarn; uniform vec3 uRaw;',
  paint: /* glsl */ `${cracksThrough('vSoft.z', 'vRaw * .085')}
totalEmissiveRadiance += uWarn * vSoft.y * (.14 + .55 * pow(1. - abs(normal.z), 1.5));`,
};

/** A shape, and perhaps a simpler one for far away. */
export interface ToyShape {
  near: THREE.BufferGeometry;
  far?: THREE.BufferGeometry;
}

/** One fleshy shape drawn many times: put together with fuse() for several colours, or plain. */
export class FleshPool extends InstancedDraw {
  private readonly soft = this.addInput('aSoft', 4);

  constructor(
    parent: THREE.Object3D,
    capacity: number,
    shape: ToyShape,
    skin: MatteOptions,
    raw: THREE.Color,
    mood: Mood,
  ) {
    const copy: Bend = {
      ...COPY,
      uniforms: { uWarn: { value: new THREE.Color(ROLE_COLOR.warn) }, uRaw: { value: raw } },
    };
    super(parent, shape.near, flesh(skin, mood, copy), capacity, {
      isTinted: true,
      ...(shape.far && { distantGeometry: shape.far }),
    });
  }

  /** Heat and cracks are 0..1. `size` is only for the grain of the cracks; the matrix does the scaling. */
  add(matrix: THREE.Matrix4, color: THREE.Color, heat = 0, cracks = 0, seed = 0, size = 1): void {
    const i = this.place(matrix);
    if (i < 0) return;
    this.tint(i, color.r, color.g, color.b);
    this.soft.setXYZW(i, size, heat, cracks, seed);
  }
}
