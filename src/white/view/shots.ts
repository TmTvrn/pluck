// Everything in flight. Theirs are hot and round; yours are cool and thin.
import * as THREE from 'three';
import type { Shot } from '../model/index.ts';
import { MINT, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const MOST = 160;

export class Shots implements Part {
  private readonly draws: Record<Shot['kind'], THREE.InstancedMesh>;

  constructor(scene: THREE.Scene) {
    const make = (
      geometry: THREE.BufferGeometry,
      color: string,
      strength: number,
      look: THREE.Material = glow(color, strength),
    ): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, look, MOST);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    const skin = porcelain('#8a2bff');
    skin.emissive.set('#6a10ff');
    skin.emissiveIntensity = 0.55;
    const dart = new THREE.CapsuleGeometry(4.5, 26, 6, 12).rotateZ(Math.PI / 2);
    this.draws = {
      bolt: make(dart, MINT, 1.7),
      thrown: make(new THREE.CapsuleGeometry(9, 30, 8, 16).rotateZ(Math.PI / 2), '#ffb52e', 1.8),
      pellet: make(new THREE.IcosahedronGeometry(13, 2), '#ff5a3d', 1.7),
      mote: make(new THREE.OctahedronGeometry(20, 0), '#ff2f7d', 1.8),
      chip: make(new THREE.CapsuleGeometry(3, 12, 4, 8).rotateZ(Math.PI / 2), '#ffd23e', 1.9),
      comet: make(new THREE.IcosahedronGeometry(1, 4), '#8a2bff', 1, skin),
    };
  }

  update({ world, time }: Frame): void {
    for (const draw of Object.values(this.draws)) draw.count = 0;
    const place = new THREE.Matrix4();
    const size = new THREE.Vector3();
    for (const shot of world.shots) {
      const draw = this.draws[shot.kind];
      if (draw.count >= MOST) continue;
      place.makeRotationY(shot.kind === 'mote' ? time * 6 : -Math.atan2(shot.vy, shot.vx));
      if (shot.kind === 'comet') {
        // It wobbles like something full of water, and shrinks as it is shot.
        const beat = 1 + 0.07 * Math.sin(time * 14);
        place.scale(size.set(shot.r * 1.12 * beat, shot.r / beat, shot.r / beat));
      }
      place.setPosition(shot.x, shot.kind === 'comet' ? 40 : 28, shot.y);
      draw.setMatrixAt(draw.count++, place);
    }
    for (const draw of Object.values(this.draws)) draw.instanceMatrix.needsUpdate = true;
  }
}
