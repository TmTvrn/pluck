// The turning rings round the Still. It makes them out of the colour it stole.
import * as THREE from 'three';
import { TAU } from '../../math/index.ts';
import type { Boss, Ring } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { TINTS } from '../model/index.ts';
import { TINT_COLORS, glow, porcelain } from './materials.ts';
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

/** Shoots up past its height and settles. */
const spring = (t: number): number => 1 - Math.exp(-6 * t) * Math.cos(9 * t);

export class Shield implements Part {
  /** For each colour: cracked and leaking, then whole. */
  private readonly looks = TINTS.map((tint) =>
    [0.62, 0.06].map((pale) =>
      porcelain(new THREE.Color(TINT_COLORS[tint]).lerp(new THREE.Color('#fff'), pale)),
    ),
  );
  private readonly flash = glow('#fff3dd', 1.5);
  private readonly buds: THREE.Mesh[];
  private readonly shapes = BOSS.ringRadii.map(arcGeometry);
  private readonly rings = new Map<number, THREE.Mesh[]>();
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.buds = [0, 1, 2, 3].map(
      () => new THREE.Mesh(new THREE.OctahedronGeometry(20, 0), glow('#ff2f7d', 1.8)),
    );
    scene.add(...this.buds);
  }

  update({ world: { boss }, time }: Frame): void {
    this.showBuds(boss, time);
    for (const [id, arcs] of this.rings)
      if (!boss.rings.some((ring) => ring.id === id)) {
        this.scene.remove(...arcs);
        this.rings.delete(id);
      }
    boss.rings.forEach((ring, place) => this.show(boss, ring, place));
  }

  /** Motes about to let go sit on the outermost ring and swell. */
  private showBuds(boss: Boss, time: number): void {
    const ring = boss.rings.at(-1);
    this.buds.forEach((bud, i) => {
      const slot = boss.buds[i];
      bud.visible = slot !== undefined && ring !== undefined;
      if (slot === undefined || !ring) return;
      const angle = ring.turn + (slot + 0.5) * ARC;
      const t = Math.min(1, boss.since / BOSS.warn.motes);
      bud.position.set(
        boss.x + Math.cos(angle) * ring.r,
        HEIGHT + 6 + 14 * t,
        boss.y + Math.sin(angle) * ring.r,
      );
      bud.rotation.y = time * (4 + 14 * t);
      bud.scale.setScalar(0.2 + t * (1 + 0.25 * Math.sin(time * 40)));
    });
  }

  private show(boss: { x: number; y: number; mood: string }, ring: Ring, place: number): void {
    let arcs = this.rings.get(ring.id);
    if (!arcs) {
      arcs = ring.arcs.map(() => new THREE.Mesh(this.shapes[place]!, this.looks[ring.tint]![1]));
      for (const arc of arcs) arc.castShadow = arc.receiveShadow = true;
      this.rings.set(ring.id, arcs);
      this.scene.add(...arcs);
    }
    arcs.forEach((mesh, slot) => {
      const arc = ring.arcs[slot]!;
      mesh.visible = arc.life > 0 && arc.grown > 0 && boss.mood !== 'freed';
      mesh.geometry = this.shapes[place]!;
      const look = arc.life >= BOSS.arcLife ? 1 : 0;
      mesh.material = arc.sinceHit < 0.05 ? this.flash : this.looks[ring.tint]![look]!;
      const angle = ring.turn + (slot + 0.5) * ARC;
      const out = ring.r - BOSS.ringRadii[place]! + arc.push;
      mesh.rotation.set(0, -angle, 0);
      mesh.position.set(
        boss.x + Math.cos(angle) * out,
        (Math.min(1, spring(arc.grown)) - 1) * HEIGHT + 60 * Math.max(0, spring(arc.grown) - 1),
        boss.y + Math.sin(angle) * out,
      );
    });
  }
}
