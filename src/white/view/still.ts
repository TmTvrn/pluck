// The Still itself: a sleeper of blank porcelain, all eye, with a warm heart under it.
import * as THREE from 'three';
import { BOSS } from '../sim/index.ts';
import { TINTS } from '../model/index.ts';
import { INK, TINT_COLORS, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

export class Still implements Part {
  private readonly body = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly lid: THREE.Mesh;
  private readonly heart: THREE.Mesh;
  private readonly skin = porcelain();
  /** What it stole shows in its eye. */
  private readonly iris = porcelain('#8d8aa0');
  private flinch = 0;
  private open = 0;

  constructor(scene: THREE.Scene) {
    const { r } = { r: BOSS.r };
    const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 40), this.skin);
    shell.scale.y = 0.86;
    const white = new THREE.Mesh(new THREE.SphereGeometry(r * 0.56, 48, 32), porcelain('#fffaf4'));
    white.position.set(r * 0.52, r * 0.42, 0);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(r * 0.33, 40, 24), this.iris);
    iris.position.set(r * 0.8, r * 0.52, 0);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(r * 0.19, 32, 20), porcelain(INK));
    pupil.position.set(r * 0.98, r * 0.58, 0);
    this.lid = new THREE.Mesh(
      new THREE.SphereGeometry(r * 0.64, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
      this.skin,
    );
    this.lid.position.copy(white.position);
    this.heart = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 32, 20), glow('#ff5a4d', 2.2));
    this.heart.position.set(r * 0.92, r * 0.02, 0);
    this.head.add(shell, white, iris, pupil, this.lid, this.heart);
    this.head.position.y = r * 0.55;
    this.body.add(this.head);
    this.body.traverse((item) => {
      item.castShadow = true;
    });
    scene.add(this.body);
  }

  update({ world: { boss }, events, dt, time }: Frame): void {
    for (const { type } of events) if (type === 'boss-hit') this.flinch = 1;
    this.flinch *= Math.exp(-9 * dt);
    const isAsleep = boss.mood === 'asleep';
    this.open +=
      ((isAsleep ? 0 : boss.mood === 'freed' ? 0.55 : boss.isBare || boss.mood === 'drinking' ? 1.15 : 0.85) -
        this.open) *
      (1 - Math.exp(-8 * dt));
    this.body.position.set(boss.x, 0, boss.y);
    this.body.rotation.y = -boss.gaze;
    this.lid.rotation.z = 0.35 - this.open * 1.25 * -1;
    const wind = boss.mood === 'warning' ? Math.min(1, boss.since / BOSS.warn[boss.act]) : 0;
    const gulp = boss.mood === 'drinking' ? Math.min(1, boss.since / BOSS.drinkFor) : 0;
    const at = (time * (gulp ? 5 : 0.35)) % TINTS.length;
    const low = Math.floor(at);
    this.iris.color
      .set(TINT_COLORS[TINTS[low]!])
      .lerp(new THREE.Color(TINT_COLORS[TINTS[(low + 1) % TINTS.length]!]), at - low)
      .lerp(new THREE.Color('#8d8aa0'), 1 - boss.full);
    const breath = 1 + 0.02 * Math.sin(time * (isAsleep ? 1.1 : 2.4));
    this.head.scale.set(
      (1 - 0.12 * wind + 0.16 * gulp) * breath + 0.1 * this.flinch,
      breath + 0.14 * wind - 0.12 * this.flinch + (0.16 + 0.03 * Math.sin(time * 50)) * gulp,
      breath + 0.1 * wind + 0.16 * gulp,
    );
    this.heart.scale.setScalar(boss.isBare ? 1.25 + 0.2 * Math.sin(time * 20) : 0.55);
  }
}
