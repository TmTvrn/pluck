// The one light that throws shadows. Its shadow box follows the view.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';

/** Toward the light. */
export const KEY_DIRECTION = new THREE.Vector3(-420, 900, -260).normalize();
const RIGHT = new THREE.Vector3(0, 1, 0).cross(KEY_DIRECTION).normalize();
const UP = KEY_DIRECTION.clone().cross(RIGHT);

export class KeyLight {
  readonly light = new THREE.DirectionalLight('#fff', 3);
  private readonly middle = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const { light } = this;
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.radius = 3.2;
    light.shadow.intensity = 0.86;
    scene.add(light, light.target);
  }

  /** Pixels along one side of the shadow map. */
  setSharpness(size: number): void {
    const { shadow } = this.light;
    if (shadow.mapSize.x === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
  }

  /** Lights what a camera sees that looks at (x, z) from `distance`, tilted by `tilt`. */
  follow(x: number, z: number, distance: number, tilt: number, aspect: number): void {
    const halfWidth = Math.ceil((distance * 0.66 * clamp(aspect * 0.72, 0.9, 1.25)) / 100) * 100;
    this.fitShadowBox(halfWidth);

    // The box moves in whole texels, so that edges never crawl.
    const texel = (2 * halfWidth) / this.light.shadow.mapSize.x;
    const { middle } = this;
    middle.set(x, 0, z - distance * 0.09 * Math.sin(tilt));
    const across = Math.round(middle.dot(RIGHT) / texel) * texel;
    const up = Math.round(middle.dot(UP) / texel) * texel;
    const toward = middle.dot(KEY_DIRECTION);
    middle
      .set(0, 0, 0)
      .addScaledVector(RIGHT, across)
      .addScaledVector(UP, up)
      .addScaledVector(KEY_DIRECTION, toward);
    this.light.target.position.copy(middle);
    this.light.position.copy(middle).addScaledVector(KEY_DIRECTION, halfWidth + 1200);
  }

  private fitShadowBox(halfWidth: number): void {
    const { shadow } = this.light;
    const { camera } = shadow;
    if (camera.right === halfWidth) return;
    camera.left = camera.bottom = -halfWidth;
    camera.right = camera.top = halfWidth;
    camera.near = 50;
    camera.far = halfWidth * 2 + 2400;
    camera.updateProjectionMatrix();
    shadow.normalBias = halfWidth / 520;
  }
}
