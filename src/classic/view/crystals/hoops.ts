import * as THREE from 'three';
import type { Bend } from '../geometry/index.ts';
import { InstancedDraw, bendMaterial, bentShadow } from '../geometry/index.ts';
import type { MatteOptions } from '../materials/index.ts';
import { matte } from '../materials/index.ts';

/** The ring as modelled: this thick for a radius of one. */
const MODEL_THICKNESS = 0.25;

/** aHoop: radius, thickness, heat. */
const HOOP: Bend = {
  name: 'hoop',
  grain: 'bentPoint',
  vertex: /* glsl */ `
attribute vec3 aHoop;
varying float vHeat;
void bend(inout vec3 point, inout vec3 normal) {
  vec3 middle = normalize(vec3(point.x, 0., point.z));
  vec3 fromMiddle = (point - middle) * 4.;
  point = middle * aHoop.x + fromMiddle * aHoop.y;
  vHeat = aHoop.z;
}
`,
  fragment: 'varying float vHeat;',
  paint: 'totalEmissiveRadiance += diffuseColor.rgb * vHeat;',
};

interface HoopsOptions extends Omit<MatteOptions, 'color'> {
  castsShadow?: boolean;
  /** Sides round the ring, and round its thickness. */
  segments?: number;
  sides?: number;
}

/** Rubber rings of any size and thickness: the collars of crystals, the trail of a surge. */
export class Hoops extends InstancedDraw {
  private readonly shape = this.addInput('aHoop', 3);

  constructor(parent: THREE.Object3D, capacity: number, options: HoopsOptions = {}) {
    const { castsShadow = true, segments = 48, sides = 9, ...rubber } = options;
    const geometry = new THREE.TorusGeometry(1, MODEL_THICKNESS, sides, segments).rotateX(Math.PI / 2);
    const material = bendMaterial(matte({ ...rubber, color: '#ffffff' }), HOOP);
    super(parent, geometry, material, capacity, { castsShadow, isTinted: true });
    this.mesh.customDepthMaterial = bentShadow(HOOP);
  }

  add(matrix: THREE.Matrix4, radius: number, thickness: number, color: THREE.Color, heat = 0): void {
    const i = this.place(matrix);
    if (i < 0) return;
    this.tint(i, color.r, color.g, color.b);
    this.shape.setXYZ(i, radius, thickness, heat);
  }
}
