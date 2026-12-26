// What the thieves of the lands have in common: they are built when they first come into sight, move while they are seen,
// and are cleared away when they are gone. A land says how each of its kinds is built and how it moves.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Foe } from '../../model/index.ts';
import { INK, awake } from '../materials.ts';
import type { Frame, Part } from '../part.ts';
import { IN_SIGHT } from '../part.ts';
import { Stock } from '../shapes/index.ts';
import { tintColor } from '../tints.ts';

export interface ThiefBody {
  group: THREE.Group;
  eyes: THREE.Mesh[];
  /** What it shows on the floor. It lies there by itself, however the body turns. */
  mark?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  life: number;
  /** 1 when it has just been hit, then less and less. */
  jolt: number;
}
/** What a new one starts with. */
export const UNHURT = { life: 99, jolt: 0 };

/** How much a hit squashes it now, from 1 down, back and forth. Call it once for every picture. */
export function joltOf(body: Pick<ThiefBody, 'life' | 'jolt'>, { life }: Foe, dt: number, calms = 7): number {
  if (life < body.life) body.jolt = 1;
  body.life = life;
  body.jolt *= Math.exp(-calms * dt);
  return body.jolt * Math.cos(body.jolt * 9);
}

/** How far it is still under the ground as it comes up out of it, with a little spring at the end. */
export function depthOf({ mood, since }: Foe): number {
  if (mood !== 'rising') return 0;
  const share = clamp(since / 0.7, 0, 1);
  return -90 * Math.exp(-6 * share) * Math.cos(8 * share);
}

export abstract class Thieves<B extends ThiefBody> implements Part {
  private readonly scene: THREE.Scene;
  private readonly kinds: readonly string[];
  private readonly shown = new Map<number, B>();
  protected readonly stock = new Stock();
  protected readonly white = awake('#fffaf0');
  protected readonly ink = awake(INK);

  constructor(scene: THREE.Scene, kinds: readonly string[]) {
    this.scene = scene;
    this.kinds = kinds;
  }

  protected abstract build(kind: string, tint: THREE.Color): B;
  protected abstract pose(body: B, foe: Foe, frame: Frame): void;

  *rehearse(): Iterable<THREE.Object3D> {
    for (const kind of this.kinds) {
      const { group, mark } = this.build(kind, new THREE.Color());
      yield group;
      if (mark) yield mark;
    }
  }

  update(frame: Frame): void {
    const { world, focus } = frame;
    const live = new Set<number>();
    for (const foe of world.foes) {
      if (!this.kinds.includes(foe.kind)) continue;
      live.add(foe.id);
      let body = this.shown.get(foe.id);
      if (Math.hypot(foe.x - focus.x, foe.y - focus.y) > IN_SIGHT) {
        if (body) body.group.visible = false;
        if (body?.mark) body.mark.visible = false;
        continue;
      }
      if (!body) {
        body = this.build(foe.kind, tintColor(foe.home.x, foe.home.y));
        this.shown.set(foe.id, body);
        this.scene.add(body.group);
        if (body.mark) this.scene.add(body.mark);
      }
      body.group.visible = true;
      this.pose(body, foe, frame);
    }
    for (const [id, { group, mark }] of this.shown) {
      if (live.has(id)) continue;
      this.scene.remove(group);
      if (mark) this.scene.remove(mark);
      this.shown.delete(id);
    }
  }

  /** A white ball with a dark one half inside it, which `pose` may roll about. */
  protected eye([x, y, z]: readonly [number, number, number], r: number, dark = 0.58): THREE.Mesh {
    const ball = new THREE.Mesh(
      this.stock.shape(`eye${r}`, () => new THREE.SphereGeometry(r, 18, 14)),
      this.white,
    );
    ball.position.set(x, y, z);
    ball.add(
      new THREE.Mesh(
        this.stock.shape(`dark${r}`, () => new THREE.SphereGeometry(r * dark, 14, 12)),
        this.ink,
      ),
    );
    return ball;
  }
}
