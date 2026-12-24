// The three turning rings round the Still.
import * as THREE from 'three';
import { TAU } from '../../math/index.ts';
import type { Ring } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const HEIGHT = 46;
const ARC = TAU / BOSS.arcs;

/** One arc of a ring, middle at angle 0, with room left beside the next. */
function arcGeometry(r: number): THREE.BufferGeometry {
  const half = ARC / 2 - 0.022 - 5 / r;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r + BOSS.arcHalf - 6, -half, half, false);
  shape.absarc(0, 0, r - BOSS.arcHalf + 6, half, -half, true);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: HEIGHT - 12,
    bevelEnabled: true,
    bevelSize: 6,
    bevelThickness: 6,
    bevelSegments: 4,
    curveSegments: 14,
  });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, HEIGHT - 6, 0);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 160, uv.getY(i) / 160);
  return geometry;
}

export class Shield implements Part {
  private readonly looks = [porcelain('#ff9a8f'), porcelain()];
  private readonly shapes = BOSS.ringRadii.map(arcGeometry);
  private readonly rings = new Map<number, THREE.Mesh[]>();
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  update({ world: { boss } }: Frame): void {
    for (const [id, arcs] of this.rings)
      if (!boss.rings.some((ring) => ring.id === id)) {
        this.scene.remove(...arcs);
        this.rings.delete(id);
      }
    boss.rings.forEach((ring, place) => this.show(boss, ring, place));
  }

  private show(boss: { x: number; y: number; mood: string }, ring: Ring, place: number): void {
    let arcs = this.rings.get(ring.id);
    if (!arcs) {
      arcs = ring.arcs.map(() => new THREE.Mesh(this.shapes[place]!, this.looks[1]));
      for (const arc of arcs) arc.castShadow = arc.receiveShadow = true;
      this.rings.set(ring.id, arcs);
      this.scene.add(...arcs);
    }
    arcs.forEach((mesh, slot) => {
      const arc = ring.arcs[slot]!;
      mesh.visible = arc.life > 0 && boss.mood !== 'freed';
      mesh.geometry = this.shapes[place]!;
      mesh.material = this.looks[Math.max(0, arc.life - 1)]!;
      const angle = ring.turn + (slot + 0.5) * ARC;
      const out = ring.r - BOSS.ringRadii[place]! + arc.push;
      mesh.rotation.set(0, -angle, 0);
      mesh.position.set(
        boss.x + Math.cos(angle) * out,
        (arc.grown - 1) * HEIGHT,
        boss.y + Math.sin(angle) * out,
      );
    });
  }
}
