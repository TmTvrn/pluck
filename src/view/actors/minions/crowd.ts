import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { Bend } from '../../geometry/index.ts';
import { InstancedDraw, bendMaterial } from '../../geometry/index.ts';
import { matte } from '../../materials/index.ts';
import type { MinionLook } from './minion-kind.ts';

const CAPACITY = 40;

/** aMood: how hot, how swollen with warning, how flashed by a blow. */
const TOY: Bend = {
  name: 'toy',
  grain: 'position',
  uniforms: { uWarn: { value: new THREE.Color(ROLE_COLOR.warn) } },
  vertex: /* glsl */ `
attribute vec3 aMood;
attribute vec3 color;
attribute float hot;
varying vec3 vMood;
varying vec3 vTone;
varying float vHot;
void bend(inout vec3 point, inout vec3 normal) {
  vMood = aMood;
  vTone = color;
  vHot = hot;
}
`,
  fragment: 'varying vec3 vMood; varying vec3 vTone; varying float vHot; uniform vec3 uWarn;',
  paint: /* glsl */ `
diffuseColor.rgb = mix(vTone, vec3(1.), vMood.z);
totalEmissiveRadiance += vec3(1., .07, .03) * vHot * (.12 + 1.7 * vMood.x)
  + uWarn * vMood.y * .55 * (1. - vHot) * (.4 + .6 * pow(1. - abs(normal.z), 1.5))
  + vec3(.8) * vMood.z;`,
};

/** All the minions of one kind: their soft bodies in one draw, their thorns in another. */
export class Crowd extends InstancedDraw {
  private readonly mood = this.addInput('aMood', 3);
  private readonly thorns: THREE.InstancedMesh;

  constructor(
    scene: THREE.Scene,
    readonly look: MinionLook,
    glass: THREE.Material,
  ) {
    const skin = matte({ ...look.skin, color: '#ffffff', glow: '#ffc4b0' });
    super(scene, look.body(), bendMaterial(skin, TOY), CAPACITY);
    this.thorns = new THREE.InstancedMesh(look.thorns(), glass, CAPACITY);
    // Thorns are always where the body is.
    this.thorns.instanceMatrix = this.mesh.instanceMatrix;
    this.thorns.castShadow = this.thorns.receiveShadow = true;
    this.thorns.frustumCulled = false;
    scene.add(this.thorns);
  }

  add(matrix: THREE.Matrix4, heat: number, warning: number, flash: number): void {
    const i = this.place(matrix);
    if (i >= 0) this.mood.setXYZ(i, heat, warning, flash);
  }

  override end(): void {
    super.end();
    this.thorns.count = this.mesh.count;
    this.thorns.visible = this.mesh.visible;
  }
}
