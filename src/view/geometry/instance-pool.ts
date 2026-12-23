import * as THREE from 'three';
import { InstancedDraw } from './instanced-draw.ts';
import { pose } from './pose.ts';

const PLAIN = new THREE.Color(1, 1, 1);
const matrix = new THREE.Matrix4();

interface InstancePoolOptions {
  shadow?: boolean;
  receive?: boolean;
  /** Each copy can bow in the wind: see swayInWind(). */
  bend?: boolean;
  /** Copies have no colour of their own. */
  plain?: boolean;
  /** The same toy with far fewer sides, for when the lens is far back. */
  rough?: THREE.BufferGeometry;
}

/** Many of one toy, each with its own place, tint, light and bend. */
export class InstancePool extends InstancedDraw {
  private readonly light: THREE.InstancedBufferAttribute;
  private readonly bend: THREE.InstancedBufferAttribute | undefined;

  constructor(
    scene: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number,
    options: InstancePoolOptions = {},
  ) {
    super(scene, geometry.clone(), material, capacity, {
      castsShadow: options.shadow ?? true,
      receivesShadow: options.receive ?? true,
      isTinted: !options.plain,
      ...(options.rough && { distantGeometry: options.rough.clone() }),
    });
    this.light = this.addInput('aLit', 1);
    if (options.bend) this.bend = this.addInput('aBend', 1);
  }

  /** Far back: fewer sides, and no shadow unless `keepsShadow`. */
  back(isDistant: boolean, keepsShadow: boolean): void {
    this.setDistant(isDistant, keepsShadow);
  }

  /** x, z on the ground, y its height, `turn` the simulation angle it faces, pitch and roll after that. */
  put(
    x: number,
    y: number,
    z: number,
    turn: number,
    scaleX = 1,
    scaleY = scaleX,
    scaleZ = scaleX,
    tint: THREE.Color = PLAIN,
    light = 0,
    pitch = 0,
    roll = 0,
    bend = 0,
  ): void {
    const i = this.place(pose(matrix, x, y, z, -turn, scaleX, scaleY, scaleZ, pitch, roll));
    if (i < 0) return;
    if (this.mesh.instanceColor) this.mesh.setColorAt(i, tint);
    this.light.array[i] = light;
    if (this.bend) this.bend.array[i] = bend;
  }
}
