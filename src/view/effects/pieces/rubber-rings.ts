// Soft rubber rings: a fat bead that runs out along the ground and thins to nothing.
import * as THREE from 'three';
import { withRipples } from '../../ground/index.ts';
import { matte } from '../../materials/index.ts';
import { addInstances, hideInstances, sendFirst, showInstances, writeColor } from './instances.ts';
import { patchShader } from './shader-patch.ts';
import { tint } from './colors.ts';

const MOST_RINGS = 14;
const SIDES_AROUND = 72;
const SIDES_ACROSS = 6;

export interface RubberRing {
  x: number;
  y: number;
  height: number;
  /** Radius at the start, and at the end. */
  from: number;
  to: number;
  /** How fat the bead is. */
  thickness: number;
  life: number;
  color: string;
  delay?: number;
}

interface RunningRing extends RubberRing {
  age: number;
}

const matrix = new THREE.Matrix4();

export class RubberRings {
  private readonly mesh: THREE.InstancedMesh;
  /** Radius, half width and height of each bead. */
  private readonly beads = new THREE.InstancedBufferAttribute(new Float32Array(MOST_RINGS * 3), 3);
  private readonly rings: RunningRing[] = [];

  constructor(scene: THREE.Object3D) {
    const geometry = flatRibbon();
    geometry.setAttribute('aBead', this.beads);
    this.mesh = addInstances(scene, geometry, beadStuff(), MOST_RINGS);
  }

  clear(): void {
    this.rings.length = 0;
    hideInstances(this.mesh);
  }

  /** When there are too many, the oldest gives way. */
  add(ring: RubberRing): void {
    if (this.rings.length >= MOST_RINGS) this.rings.shift();
    this.rings.push({ ...ring, age: -(ring.delay ?? 0) });
  }

  update(dt: number): void {
    if (!this.rings.length && !this.mesh.visible) return;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i]!;
      ring.age += dt;
      if (ring.age >= ring.life) this.rings.splice(i, 1);
    }
    let shown = 0;
    for (const ring of this.rings) if (ring.age >= 0) this.draw(ring, shown++);
    showInstances(this.mesh, shown);
    if (shown) sendFirst(this.beads, shown);
  }

  private draw(ring: RunningRing, index: number): void {
    const progress = ring.age / ring.life;
    const travelled = 1 - (1 - progress) ** 3;
    const width = ring.thickness * 0.72 * (1 - progress) ** 0.75 * Math.min(1, 0.5 + progress * 8);
    const radius = Math.max(width, ring.from + (ring.to - ring.from) * travelled);
    matrix
      .makeTranslation(ring.x, ring.height + 1.5, ring.y)
      .toArray(this.mesh.instanceMatrix.array, index * 16);
    this.beads.setXYZ(index, radius, width, width * 0.95);
    const { r, g, b } = tint(ring.color);
    writeColor(this.mesh, index, r, g, b);
  }
}

/** A strip whose x is the angle round the ring and whose y (0..1) runs over the bead. The shader bends it into shape. */
function flatRibbon(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const triangles: number[] = [];
  const row = SIDES_ACROSS + 1;
  for (let i = 0; i <= SIDES_AROUND; i++)
    for (let j = 0; j <= SIDES_ACROSS; j++) {
      positions.push((i / SIDES_AROUND) * Math.PI * 2, j / SIDES_ACROSS, 0);
      normals.push(0, 1, 0);
    }
  for (let i = 0; i < SIDES_AROUND; i++)
    for (let j = 0; j < SIDES_ACROSS; j++) {
      const corner = i * row + j;
      triangles.push(corner, corner + row, corner + 1, corner + 1, corner + row, corner + row + 1);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(triangles);
  return geometry;
}

function beadStuff(): THREE.Material {
  const rubber = matte({ color: '#ffffff', feel: 'rubber', scale: 0.5, glow: '#e8c0a8' });
  return patchShader(withRipples(rubber), 'bead', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec3 aBead; // radius, half width, height`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        float around = position.x;
        float across = position.y * 3.14159;
        vec3 outward = vec3(cos(around), 0., sin(around));
        vec3 objectNormal = normalize(-outward * cos(across) * aBead.z + vec3(0., sin(across) * aBead.y, 0.));`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        transformed = outward * (aBead.x - cos(across) * aBead.y) + vec3(0., sin(across) * aBead.z, 0.);`,
      )
      .replace(/vObj\s*=\s*position/, 'vObj = transformed');
  });
}
