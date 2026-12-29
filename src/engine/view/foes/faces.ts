// The eyes of all the common thieves, drawn at once.
import * as THREE from 'three';
import type { Foe } from '../../model/index.ts';
import { INK, awake } from '../materials.ts';
import type { Figure } from './figures.ts';

/** How far out the eyes sit, how high, and how far to either side. */
const EYES: Record<string, { ring: number; high: number; apart: number }> = {
  rival: { ring: 17, high: 37, apart: 0.6 },
  pod: { ring: 17, high: 27, apart: 0.72 },
  bearer: { ring: 14, high: 58, apart: 0.66 },
};

export class Faces {
  private readonly most: number;
  private readonly whites: THREE.InstancedMesh;
  private readonly darks: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  constructor(scene: THREE.Scene, thieves: number) {
    this.most = thieves * 2;
    this.whites = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), awake('#fffaf0'), this.most);
    this.darks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), awake(INK), this.most);
    for (const mesh of [this.whites, this.darks]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
  }

  begin(): void {
    this.whites.count = this.darks.count = 0;
  }

  /** They ride above the liquid, and pinch shut with each long gulp. */
  put({ group, belly }: Figure, foe: Foe, top: { x: number; y: number }, time: number): void {
    if (this.darks.count + 2 > this.most) return;
    const { ring, high, apart } = EYES[foe.kind]!;
    const isDizzy = foe.mood === 'dizzy';
    const isWide = foe.fright > 0 || foe.mood === 'stuffed' || (foe.alert >= 0 && foe.alert < 0.6);
    const blink = isWide ? 0 : Math.max(0, Math.cos(time * 3 + foe.id)) ** 38;
    // They watch you. A dizzy one's go round and round.
    const watches = Math.atan2(top.y - foe.y, top.x - foe.x);
    const aim = isDizzy ? time * 9 : foe.kind === 'rival' ? watches : 0;
    const { x: puff, y: tall } = belly.scale;
    // An angry brow pulls the whites down to a slit from above; fright opens them wide.
    const isAngry = foe.mood === 'warning' || foe.mood === 'charging';
    const open = isWide ? 1.25 : (1 - 0.9 * blink) * (isAngry ? 0.72 : isDizzy ? 0.85 : 1);
    for (const side of [-1, 1]) {
      const angle = aim + side * apart;
      this.quat.setFromEuler(this.euler.set(0, -aim, side * (isAngry ? 0.55 : 0), 'YXZ'));
      this.pos.set(
        Math.cos(angle) * ring * puff,
        belly.position.y + high * tall,
        Math.sin(angle) * ring * puff,
      );
      this.set(this.whites, group, this.scale.set(9.5, 11 * open, 10));
      // The dark of it looks where the thief looks, a little cross-eyed. A dizzy one's roll.
      const look = isDizzy ? time * 11 + side : aim + side * 0.12;
      this.pos.x += Math.cos(look) * 5.6;
      this.pos.z += Math.sin(look) * 5.6;
      this.pos.y += isDizzy ? 3 * Math.sin(time * 11 + side) : 1.5;
      this.scale.set(5.2, (isWide ? 4.4 : 6.6) * Math.min(1, open), isWide ? 4.4 : 5.4);
      this.set(this.darks, group, this.scale);
    }
  }

  private set(mesh: THREE.InstancedMesh, group: THREE.Group, scale: THREE.Vector3): void {
    this.local.compose(this.pos, this.quat, scale);
    mesh.setMatrixAt(mesh.count++, this.matrix.multiplyMatrices(group.matrixWorld, this.local));
  }

  end(): void {
    this.whites.instanceMatrix.needsUpdate = this.darks.instanceMatrix.needsUpdate = true;
  }
}
