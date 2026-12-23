// Cast plastic set in the ground, lit from under: amber when dark, burning when on. It rides whatever wave runs through the ground.
import * as THREE from 'three';
import { rippleHeightAt } from '../../ground/index.ts';
import { tint } from './colors.ts';
import { addInstances, sendFirst, showInstances, writeColor } from './instances.ts';
import { patchShader } from './shader-patch.ts';

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const pose = new THREE.Quaternion();
const scale = new THREE.Vector3();

/** Filled afresh every frame: begin(), put() each lamp, end(). */
export class LampPool {
  private readonly mesh: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedBufferAttribute;
  private count = 0;
  private colorsChanged = false;

  constructor(
    scene: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    private readonly capacity: number,
    castsShadow = false,
  ) {
    this.glows = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    this.glows.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aGlow', this.glows);
    this.mesh = addInstances(scene, geometry, sharedLampStuff(), capacity, castsShadow);
  }

  begin(): void {
    this.count = 0;
    this.colorsChanged = false;
  }

  /** `angle` is 0 up the screen, clockwise. `glow` is 0 when dark. */
  put(
    x: number,
    height: number,
    y: number,
    angle: number,
    width: number,
    thickness: number,
    length: number,
    color: string,
    glow: number,
  ): void {
    if (this.count >= this.capacity) return;
    const index = this.count++;
    position.set(x, height + rippleHeightAt(x, y), y);
    pose.set(0, Math.sin(-angle / 2), 0, Math.cos(-angle / 2));
    scale.set(width, thickness, length);
    matrix.compose(position, pose, scale).toArray(this.mesh.instanceMatrix.array, index * 16);
    const { r, g, b } = tint(color);
    if (writeColor(this.mesh, index, r, g, b)) this.colorsChanged = true;
    this.glows.setX(index, glow);
  }

  end(): void {
    showInstances(this.mesh, this.count, this.colorsChanged);
    if (this.count) sendFirst(this.glows, this.count);
  }
}

let lampStuff: THREE.Material | undefined;
/** One material for every lamp there is. Colour and glow are per lamp. */
const sharedLampStuff = (): THREE.Material => (lampStuff ??= makeLampStuff());

function makeLampStuff(): THREE.Material {
  const material = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.42,
    clearcoat: 0.7,
    clearcoatRoughness: 0.22,
    envMapIntensity: 0.7,
  });
  return patchShader(material, 'lamp', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute float aGlow;
        varying float vGlow;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vGlow = aGlow;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        varying float vGlow;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `#include <emissivemap_fragment>
        {
          float facing = saturate(dot(normal, normalize(vViewPosition)));
          totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * vGlow * (.18 + .7 * facing * facing);
          diffuseColor.rgb *= mix(.3, .72, min(vGlow, 1.));
        }`,
      );
  });
}
