// The small things in your way: blank tops, and rooted pods.
import * as THREE from 'three';
import type { Foe } from '../model/index.ts';
import { INK, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

export class Foes implements Part {
  private readonly shown = new Map<number, THREE.Group>();
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  update({ world, time }: Frame): void {
    for (const [id, group] of this.shown)
      if (!world.foes.some((foe) => foe.id === id)) {
        this.scene.remove(group);
        this.shown.delete(id);
      }
    for (const foe of world.foes) {
      let group = this.shown.get(foe.id);
      if (!group) {
        group = foe.kind === 'rival' ? buildRival() : buildPod();
        this.shown.set(foe.id, group);
        this.scene.add(group);
      }
      this.pose(group, foe, time);
    }
  }

  private pose(group: THREE.Group, foe: Foe, time: number): void {
    // Its belly is as bright as what it has drunk.
    const belly = group.getObjectByName('belly') as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshPhysicalMaterial
    >;
    belly.material.color.set('#ece6ee').lerp(tintColor(foe.home.x, foe.home.y), foe.full * 0.95);
    const gulp = foe.isDrinking ? 0.05 * Math.sin(time * 9 + foe.id) : 0;
    belly.scale.set(1 + gulp, 1 - gulp, 1 + gulp);
    const wind = foe.mood === 'warning' ? Math.min(1, foe.since / 0.55) : 0;
    group.position.set(foe.x, 0, foe.y);
    if (foe.kind === 'rival') {
      const lean = foe.mood === 'dizzy' ? 0.35 : 0.1 + 0.25 * wind;
      group.rotation.set(Math.sin(time * 6 + foe.id) * lean, 0, Math.cos(time * 6 + foe.id) * lean);
      group.children[0]!.rotation.y = -foe.turn;
    } else {
      group.rotation.y = -foe.angle;
      group.scale.set(1 - 0.15 * wind, 1 + 0.25 * wind, 1 - 0.15 * wind);
    }
    group.getObjectByName('hot')!.scale.setScalar(1 + 0.9 * wind);
  }
}

function buildRival(): THREE.Group {
  const spinning = new THREE.Group();
  const profile = [
    [0, 2],
    [8, 9],
    [26, 18],
    [27, 26],
    [12, 34],
    [6, 42],
    [0, 43],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const belly = new THREE.Mesh(new THREE.LatheGeometry(profile, 48), porcelain());
  belly.name = 'belly';
  spinning.add(belly);
  for (let i = 0; i < 4; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(7, 24, 5), porcelain('#cfc4d6'));
    const angle = (i * Math.PI) / 2;
    spike.position.set(Math.cos(angle) * 32, 22, Math.sin(angle) * 32);
    spike.rotation.set(0, -angle, -Math.PI / 2 - 0.5, 'YXZ');
    spinning.add(spike);
  }
  return finish([spinning], hot(0, 46));
}

function buildPod(): THREE.Group {
  const pod = new THREE.Mesh(new THREE.SphereGeometry(30, 36, 24), porcelain('#e6dfe8'));
  pod.name = 'belly';
  pod.position.y = 24;
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(12, 5, 12, 28), porcelain(INK));
  mouth.rotation.y = Math.PI / 2;
  mouth.position.set(27, 30, 0);
  return finish([pod, mouth], hot(27, 30));
}

function hot(x: number, y: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(7, 20, 14), glow('#ff6a3d', 2));
  mesh.name = 'hot';
  mesh.position.set(x, y, 0);
  return mesh;
}

function finish(parts: THREE.Object3D[], light: THREE.Mesh): THREE.Group {
  const group = new THREE.Group();
  group.add(...parts, light);
  group.traverse((item) => {
    item.castShadow = true;
  });
  return group;
}
