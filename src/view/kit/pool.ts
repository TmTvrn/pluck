// OWNER: Maker. Many of one thing in a single draw, filled afresh each frame: begin(), put() each, end().
import * as THREE from 'three';
const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const E = new THREE.Euler(0, 0, 0, 'YXZ');
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const PLAIN = new THREE.Color(1, 1, 1);
export class Pool {
  readonly mesh: THREE.InstancedMesh;
  /** Whether it casts at play distance. */ readonly casts: boolean;
  private n = 0;
  private lit: THREE.InstancedBufferAttribute;
  private bend?: THREE.InstancedBufferAttribute;
  private fine: THREE.BufferGeometry;
  private rough?: THREE.BufferGeometry;
  constructor(
    scene: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    private max: number,
    o: {
      shadow?: boolean;
      receive?: boolean;
      bend?: boolean;
      plain?: boolean;
      /** The same toy with far fewer sides, for when the lens is far back. */ rough?: THREE.BufferGeometry;
    } = {},
  ) {
    const g = (this.fine = geometry.clone());
    g.setAttribute(
      'aLit',
      (this.lit = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(
        THREE.DynamicDrawUsage,
      )),
    );
    if (o.bend)
      g.setAttribute(
        'aBend',
        (this.bend = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(
          THREE.DynamicDrawUsage,
        )),
      );
    if (o.rough) {
      this.rough = o.rough.clone();
      for (const k of ['aLit', 'aBend']) if (g.attributes[k]) this.rough.setAttribute(k, g.attributes[k]!);
    }
    const mesh = (this.mesh = new THREE.InstancedMesh(g, material, max));
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (!o.plain) {
      mesh.setColorAt(0, PLAIN);
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    }
    mesh.castShadow = this.casts = o.shadow ?? true;
    mesh.receiveShadow = o.receive ?? true;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    scene.add(mesh);
  }
  begin(): void {
    this.n = 0;
  }
  /** Far back: fewer sides, and no shadow unless `keep`. */
  back(far: boolean, keep: boolean): void {
    this.mesh.castShadow = this.casts && (!far || keep);
    if (this.rough) this.mesh.geometry = far ? this.rough : this.fine;
  }
  /** x, z on the ground, y its height, `turn` the simulation angle it faces, pitch and roll after that. */
  put(
    x: number,
    y: number,
    z: number,
    turn: number,
    sx = 1,
    sy = sx,
    sz = sx,
    tint: THREE.Color = PLAIN,
    lit = 0,
    pitch = 0,
    roll = 0,
    bend = 0,
  ): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(pitch, -turn, roll)), S.set(sx, sy, sz));
    this.mesh.setMatrixAt(i, M);
    if (this.mesh.instanceColor) this.mesh.setColorAt(i, tint);
    this.lit.array[i] = lit;
    if (this.bend) this.bend.array[i] = bend;
  }
  end(): void {
    const mesh = this.mesh;
    mesh.count = this.n;
    mesh.visible = this.n > 0;
    if (!this.n) return;
    const send = (a: THREE.InstancedBufferAttribute | null | undefined, k: number): void => {
      if (!a) return;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * k);
      a.needsUpdate = true;
    };
    send(mesh.instanceMatrix, 16);
    send(mesh.instanceColor, 3);
    send(this.lit, 1);
    send(this.bend, 1);
  }
}
/** Lets a material bow along its own x (-0.5..0.5) by the instanced aBend, in units along z. */
export function bows<T extends THREE.Material>(m: T): T {
  const was = m.onBeforeCompile;
  const key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, renderer) => {
    was.call(m, s, renderer);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBend;')
      .replace(
        '#include <project_vertex>',
        'transformed.z+=aBend*(1.-4.*position.x*position.x);\n#include <project_vertex>',
      );
  };
  m.customProgramCacheKey = () => `${key.call(m)}+bow`;
  return m;
}
