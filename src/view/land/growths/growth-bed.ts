import * as THREE from 'three';
import type { Footprint } from '../../stage/index.ts';
import { isWithin } from '../../stage/index.ts';

/** Widths of the view, in ground units, beyond which plants are drawn with fewer sides, and throw no shadow. */
const THIN_BEYOND = 2700;
const SHADOWS_WITHIN = 4000;
/** No plant reaches further than this from its root, at size 1. */
const REACH = 40;

export interface GrowthOptions {
  shape: THREE.BufferGeometry;
  /** The same with fewer sides, for when the lens is far back. */
  thinShape?: THREE.BufferGeometry;
  material: THREE.Material;
  /** How many can be drawn at once. */
  most: number;
  /** Widths of the view beyond which it is too small to be worth drawing. */
  hiddenBeyond?: number;
  castShadow: boolean;
}

/** Where and how one plant stands. */
export interface Planting {
  x: number;
  y: number;
  height: number;
  size: number;
  turn: number;
  /** Leaning, in radians. */
  pitch: number;
  roll: number;
  tint: THREE.Color;
}

interface Plant {
  x: number;
  y: number;
  reach: number;
  placement: THREE.Matrix4;
  tint: THREE.Color;
}

/** Everything of one kind that grows anywhere in the world, of which only what is near the view is sent to be drawn. */
export class GrowthBed {
  private readonly plants: Plant[] = [];
  private readonly mesh: THREE.InstancedMesh;

  constructor(
    scene: THREE.Object3D,
    private readonly options: GrowthOptions,
  ) {
    this.mesh = new THREE.InstancedMesh(options.shape, options.material, options.most);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  plant({ x, y, height, size, turn, pitch, roll, tint }: Planting): void {
    const placement = new THREE.Matrix4().compose(
      new THREE.Vector3(x, height, y),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, turn, roll, 'YXZ')),
      new THREE.Vector3(size, size, size),
    );
    this.plants.push({ x, y, reach: size * REACH, placement, tint });
  }

  /** Sends the plants near the view, at most `limit` of them. */
  gather(footprint: Footprint, limit: number): void {
    const { options, mesh } = this;
    const width = footprint.x1 - footprint.x0;
    const isHidden = width > (options.hiddenBeyond ?? Infinity);
    const count = isHidden ? 0 : this.place(footprint, Math.min(options.most, limit));
    mesh.count = count;
    mesh.visible = count > 0;
    if (!count) return;
    mesh.castShadow = options.castShadow && width < SHADOWS_WITHIN;
    mesh.geometry = width > THIN_BEYOND ? (options.thinShape ?? options.shape) : options.shape;
    sendFirst(mesh.instanceMatrix, count);
    sendFirst(mesh.instanceColor!, count);
  }

  /** Lines up the plants near the view, and returns how many there are. */
  private place(footprint: Footprint, limit: number): number {
    let count = 0;
    for (const { x, y, reach, placement, tint } of this.plants) {
      if (count >= limit) break;
      if (!isWithin(footprint, x, y, reach)) continue;
      this.mesh.setMatrixAt(count, placement);
      this.mesh.setColorAt(count, tint);
      count++;
    }
    return count;
  }
}

function sendFirst(attribute: THREE.InstancedBufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}
