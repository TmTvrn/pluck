// Broken porcelain ring arches perched right on the northern bank crests so you really see them in the fight,
// never on the play floor and never hiding a threat. They wake with the land, last of all.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp } from '../../../math/index.ts';
import { BOUNDS, TINTS, heightAt } from '../../model/index.ts';
import { awake, PORCELAIN, TINT_COLORS, porcelain } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

export class Far implements Part {
  private readonly arches: THREE.InstancedMesh;
  private readonly archTints: THREE.Color[];
  private readonly blank = new THREE.Color(PORCELAIN);
  private readonly tempColor = new THREE.Color();
  private lastWake = -1;
  private readonly flower = new THREE.Group();
  private readonly comb = new THREE.Group();
  private readonly lake = new THREE.Group();
  private readonly petal = awake(PORCELAIN);
  private readonly wax = awake(PORCELAIN);
  private readonly water = awake(PORCELAIN);
  private readonly honey = new THREE.Color('#ffac14');
  private readonly red = new THREE.Color('#eb1741');
  private readonly jade = new THREE.Color('#00af91');
  private open = 0;

  constructor(scene: THREE.Scene) {
    const tints = TINTS.map((t) => new THREE.Color(TINT_COLORS[t]));
    // Sweeping broken porcelain ring segments resting atop the upper northern banks of the Still's hollow.
    // The last stones taper down to a short snapped tooth. Joints stay open to the sky.
    const joints = [-0.54, -0.18, 0.13, 0.39, 0.74, 1.05, 1.33, 1.6, 1.87, 2.05, 2.16];
    const archGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.075);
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

    this.arches = new THREE.InstancedMesh(archGeo, archMat, specs.length * (joints.length - 1));
    this.arches.castShadow = true;
    this.arches.receiveShadow = true;
    this.arches.frustumCulled = false;

    const local = new THREE.Matrix4();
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
      for (let j = 1; j < joints.length; j++) {
        const a = joints[j - 1]!;
        const b = joints[j]!;
        const mid = (a + b) * 0.5;
        const chip = j === joints.length - 1;
        const wear = Math.sin(j * 7.3 + i);
        const radius = 1 + wear * 0.012;
        pos.set(Math.cos(mid) * radius, Math.sin(mid) * radius, 0.024 * wear);
        quat.setFromEuler(new THREE.Euler(0.04 * wear, chip ? 0.21 : 0, mid + wear * 0.026));
        scale.set(chip ? 0.15 : 0.235 + wear * 0.027, (b - a) * 0.91, chip ? 0.12 : 0.24);
        local.compose(pos, quat, scale).premultiply(mat);
        const index = this.archTints.length;
        this.arches.setMatrixAt(index, local);
        this.arches.setColorAt(index, this.blank);
        this.archTints.push(tints[s.tint]!.clone().lerp(new THREE.Color('#fffaf2'), 0.33 + wear * 0.12));
      }
    });
    this.arches.instanceMatrix.needsUpdate = true;
    // Shallow inlays sit below the top and bolts. Each answers the action in its hollow.
    this.flower.position.set(-320, 4, 7410);
    const petal = new THREE.SphereGeometry(1, 18, 9);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      const leaf = new THREE.Mesh(petal, this.petal);
      leaf.scale.set(132, 6, 61);
      leaf.position.set(150 * Math.cos(a), i % 2, 150 * Math.sin(a));
      leaf.rotation.y = -a;
      this.flower.add(leaf);
    }
    const seed = new THREE.Mesh(petal, this.wax);
    seed.scale.set(63, 10, 63);
    this.flower.add(seed);
    this.comb.position.set(465, 4, 5430);
    const cell = new THREE.CylinderGeometry(68, 73, 9, 6);
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI) / 3;
      const tile = new THREE.Mesh(cell, this.wax);
      if (i) tile.position.set(130 * Math.cos(a), 0, 130 * Math.sin(a));
      this.comb.add(tile);
    }
    this.lake.position.set(-370, 3, 3540);
    this.water.roughness = 0.06;
    const pool = new THREE.Mesh(petal, this.water);
    pool.scale.set(350, 5, 350);
    this.lake.add(pool);
    for (let i = 0; i < 3; i++) {
      const ripple = new THREE.Mesh(new THREE.TorusGeometry(1, 0.018, 5, 52), porcelain(PORCELAIN));
      ripple.rotation.x = Math.PI / 2;
      this.lake.add(ripple);
    }
    scene.add(this.arches, this.flower, this.comb, this.lake);
  }

  update({ world, dt, time, calm }: Frame): void {
    const { top, paint } = world;
    const colour = (group: THREE.Group) => {
      const { x, z } = group.position;
      const col = Math.floor((x - BOUNDS.x0) / paint.cell);
      const row = Math.floor((z - BOUNDS.y0) / paint.cell);
      return paint.amount[row * paint.columns + col]!;
    };
    this.petal.color.copy(this.blank).lerp(this.red, colour(this.flower));
    this.water.color.copy(this.blank).lerp(this.jade, colour(this.lake));
    this.wax.color.copy(this.blank).lerp(this.honey, colour(this.comb));
    if (!calm && top.groove >= 0 && Math.abs(top.y - 7410) < 550)
      this.flower.rotation.y += dt * (0.5 + top.spin);
    const broken = !world.foes.some((f) => f.id === -116);
    this.open += ((broken ? 1 : 0) - this.open) * (calm ? 1 : 1 - Math.exp(-5 * dt));
    this.comb.children.forEach((tile, i) => {
      if (!i) return;
      const angle = (i * Math.PI) / 3;
      const reach = 130 + this.open * 145;
      tile.position.set(reach * Math.cos(angle), 0, reach * Math.sin(angle));
      tile.rotation.y = this.open * i;
    });
    this.lake.children.forEach((rim, i) => {
      if (!i) return;
      const radius = 70 + ((i / 3 + (calm ? 0 : time * 0.2)) % 1) * 255;
      rim.scale.set(radius, radius, 54);
      rim.position.y = 5 * Math.sqrt(1 - (radius / 350) ** 2);
    });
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
