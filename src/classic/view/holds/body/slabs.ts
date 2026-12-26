import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { Bend } from '../../geometry/index.ts';
import { InstancedDraw, bentShadow, boxTemplate } from '../../geometry/index.ts';
import type { MatteOptions } from '../../materials/index.ts';
import type { Mood } from './flesh.ts';
import { flesh } from './flesh.ts';
import { cracksThrough } from './flesh.glsl.ts';

/** A bevel never takes more than this share of any side. */
const WIDEST_BEVEL = 0.46;

/** aBox: length, thickness, height, radius of the arc it follows. aSoft: bevel, heat, cracks, seed. */
const SLAB: Omit<Bend, 'uniforms'> = {
  name: 'slab',
  grain: 'bentPoint + vec3(aSoft.w * 211., 0., aSoft.w * 97.)',
  vertex: /* glsl */ `
attribute vec4 aBox;
attribute vec4 aSoft;
varying vec4 vSoft;
varying vec3 vRaw;
varying float vTop;
void bend(inout vec3 point, inout vec3 normal) {
  vSoft = aSoft;
  float bevel = aSoft.x;
  vec3 extent = vec3(aBox.x * .5, aBox.z * .5, aBox.y * .5);
  vec3 p = point * (extent - bevel) + normal * bevel;
  p.y += extent.y;
  p.y += aSoft.x * .35 * (1. - point.x * point.x) * step(.5, normal.y);
  vTop = smoothstep(.2, 1., normal.y);
  vRaw = p + vec3(aSoft.w * 91., 0., aSoft.w * 37.);
  if (aBox.w > 1.) {
    float turn = p.x / aBox.w, outward = aBox.w - p.z;
    p.x = sin(turn) * outward;
    p.z = aBox.w - cos(turn) * outward;
    normal = vec3(cos(turn) * normal.x - sin(turn) * normal.z, normal.y, sin(turn) * normal.x + cos(turn) * normal.z);
  }
  point = p;
}
`,
  fragment:
    'varying vec4 vSoft; varying vec3 vRaw; varying float vTop; uniform vec3 uWarn; uniform vec3 uRaw;',
  paint: /* glsl */ `${cracksThrough('vSoft.z', 'vRaw * .075')}
totalEmissiveRadiance += uWarn * vSoft.y * (.16 + .5 * pow(1. - abs(normal.z), 1.5) + .16 * vTop);`,
};

export interface Slab {
  /** Along the arc. */
  length: number;
  thickness: number;
  height: number;
  /** The radius of the arc it follows. */
  radius: number;
  /** Shows as light from inside, 0..1. */
  heat?: number;
  /** 0..1. */
  cracks?: number;
  /** Gives each its own grain and cracks. */
  seed: number;
  bevel: number;
}

/** Bevelled rubber blocks, curved to any radius. */
export class Slabs extends InstancedDraw {
  private readonly box = this.addInput('aBox', 4);
  private readonly soft = this.addInput('aSoft', 4);

  constructor(
    parent: THREE.Object3D,
    capacity: number,
    skin: Omit<MatteOptions, 'color'>,
    raw: THREE.Color,
    mood: Mood,
  ) {
    const slab: Bend = {
      ...SLAB,
      uniforms: { uWarn: { value: new THREE.Color(ROLE_COLOR.warn) }, uRaw: { value: raw } },
    };
    super(parent, boxTemplate(false), flesh({ ...skin, color: '#ffffff' }, mood, slab), capacity, {
      isTinted: true,
      distantGeometry: boxTemplate(true),
    });
    this.mesh.customDepthMaterial = bentShadow(slab);
  }

  /** It stands on its origin. */
  add(matrix: THREE.Matrix4, color: THREE.Color, slab: Slab): void {
    const i = this.place(matrix);
    if (i < 0) return;
    const { length, thickness, height, radius, heat = 0, cracks = 0, seed } = slab;
    const bevel = Math.min(
      slab.bevel,
      height * WIDEST_BEVEL,
      thickness * WIDEST_BEVEL,
      length * WIDEST_BEVEL,
    );
    this.tint(i, color.r, color.g, color.b);
    this.box.setXYZW(i, length, thickness, height, radius);
    this.soft.setXYZW(i, bevel, heat, cracks, seed);
  }
}
