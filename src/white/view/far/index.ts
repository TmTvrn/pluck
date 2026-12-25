// Broken porcelain ring arches perched right on the northern bank crests so you really see them in the fight,
// never on the play floor and never hiding a threat. They wake with the land, last of all.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { TINTS, heightAt } from '../../model/index.ts';
import { PORCELAIN, TINT_COLORS, porcelain } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

export class Far implements Part {
  private readonly arches: THREE.InstancedMesh;
  private readonly archTints: THREE.Color[];
  private readonly blank = new THREE.Color(PORCELAIN);
  private readonly tempColor = new THREE.Color();
  private lastWake = -1;

  constructor(scene: THREE.Scene) {
    const tints = TINTS.map((t) => new THREE.Color(TINT_COLORS[t]));
    // Sweeping broken porcelain ring segments resting atop the upper northern banks of the Still's hollow.
    const archGeo = new THREE.TorusGeometry(1, 0.095, 14, 32, Math.PI * 0.68);
    const archMat = porcelain('#ffffff');

    const specs = [
      // Left upper bank crest of the Still's hollow (clearly visible in fight, well outside the play floor).
      { x: -860, z: -420, r: 220, rx: 0.24, ry: 0.65, rz: -0.26, tint: 4 },
      // Right upper bank crest, broken at a complementary tilt.
      { x: 880, z: -400, r: 210, rx: 0.28, ry: -0.68, rz: 0.32, tint: 3 },
      // Nested hoops on the outside bank mark the hidden route from the shore.
      { x: -1360, z: 1780, r: 196, rx: 0.25, ry: 1.06, rz: -0.44, tint: 0 },
      { x: -1380, z: 1750, r: 139, rx: 0.07, ry: 1.15, rz: 0.48, tint: 1 },
      // Leaning porcelain rib on the western bank of the pass.
      { x: -1120, z: 540, r: 175, rx: 0.18, ry: 1.15, rz: -0.24, tint: 2 },
    ];

    this.arches = new THREE.InstancedMesh(archGeo, archMat, specs.length);
    this.arches.castShadow = true;
    this.arches.receiveShadow = true;
    this.arches.frustumCulled = false;

    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const mat = new THREE.Matrix4();
    this.archTints = [];

    specs.forEach((s, i) => {
      const groundY = heightAt(s.x, s.z);
      pos.set(s.x, groundY - 35, s.z);
      quat.setFromEuler(new THREE.Euler(s.rx, s.ry, s.rz));
      scale.setScalar(s.r);
      mat.compose(pos, quat, scale);
      this.arches.setMatrixAt(i, mat);
      this.arches.setColorAt(i, this.blank);
      this.archTints.push(tints[s.tint]!.clone().lerp(new THREE.Color('#fffaf2'), 0.45));
    });
    this.arches.instanceMatrix.needsUpdate = true;
    scene.add(this.arches);
  }

  update({ world }: Frame): void {
    const wake = world.boss.mood === 'freed' ? 1 : clamp((world.paint.share - 0.5) / 0.5, 0, 1);
    if (Math.abs(wake - this.lastWake) > 0.01) {
      this.lastWake = wake;
      for (let i = 0; i < this.archTints.length; i++) {
        this.tempColor.copy(this.blank).lerp(this.archTints[i]!, wake * 0.85);
        this.arches.setColorAt(i, this.tempColor);
      }
      if (this.arches.instanceColor) this.arches.instanceColor.needsUpdate = true;
    }
  }
}
