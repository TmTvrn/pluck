// Two charms on little glazed stands beside the spring. They pop up like toadstools, turn slowly for you to see, lean
// toward you when you come near; the one you take jumps after you, and the other sighs and sinks.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Gift } from '../../model/index.ts';
import { heightAt } from '../../model/index.ts';
import { charmOf } from '../../sim/index.ts';
import { INK, awake, porcelain } from '../materials.ts';
import type { Frame, Part } from '../part.ts';
import { IN_SIGHT } from '../part.ts';
import { charmToy } from './models.ts';
import type { Outline } from '../shapes/index.ts';
import { turnedSoft } from '../shapes/index.ts';

/** How big a toy is while it waits for you. */
const SIZE = 1.95;
const HIGH = 84;

interface Stand {
  gift: Gift;
  body: THREE.Group;
  toy: THREE.Mesh;
  halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
}

export class Gifts implements Part {
  private readonly scene: THREE.Scene;
  private readonly stands: Stand[] = [];
  private readonly foot: THREE.BufferGeometry;
  private readonly rim = new THREE.TorusGeometry(31, 4.6, 12, 44).rotateX(Math.PI / 2);
  private readonly ring = new THREE.RingGeometry(47, 54, 56).rotateX(-Math.PI / 2);
  private readonly clay = porcelain('#fff6e6');

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const outline: Outline = [
      [0, -2],
      [22, 0],
      [11, 8],
      [13, 16],
      [27, 24],
      [31, 31],
      [22, 34],
      [0, 34],
    ];
    this.foot = turnedSoft(outline, 36, 40);
  }

  update(frame: Frame): void {
    const { world, focus } = frame;
    for (const gift of world.gifts)
      if (!this.stands.some((stand) => stand.gift === gift) && isThere(gift)) this.put(gift);
    for (const stand of [...this.stands]) {
      if (isThere(stand.gift)) {
        const { x, y } = stand.gift;
        stand.body.visible = Math.hypot(x - focus.x, y - focus.y) < IN_SIGHT;
        if (stand.body.visible) this.show(stand, frame);
        continue;
      }
      stand.halo.material.dispose();
      this.scene.remove(stand.body);
      this.stands.splice(this.stands.indexOf(stand), 1);
    }
  }

  private put(gift: Gift): void {
    const body = new THREE.Group();
    const colour = charmOf(gift.charm)?.colour ?? '#ffffff';
    const foot = new THREE.Mesh(this.foot, this.clay);
    const rim = new THREE.Mesh(this.rim, awake(colour === '#3a2350' ? INK : colour));
    rim.position.y = 32;
    const toy = charmToy(gift.charm);
    toy.castShadow = foot.castShadow = foot.receiveShadow = true;
    const halo = new THREE.Mesh(
      this.ring,
      new THREE.MeshBasicMaterial({ color: colour, transparent: true, depthWrite: false }),
    );
    body.add(foot, rim, toy, halo);
    body.position.set(gift.x, heightAt(gift.x, gift.y), gift.y);
    this.scene.add(body);
    this.stands.push({ gift, body, toy, halo });
  }

  private show({ gift, body, toy, halo }: Stand, { world, time, calm }: Frame): void {
    const { top } = world;
    const [dx, dy] = [top.x - gift.x, top.y - gift.y];
    const away = Math.hypot(dx, dy) || 1;
    const beat = calm ? 0 : 1;
    const side = gift === world.gifts.find(({ which }) => which === gift.which) ? 0 : 1;
    // Up with a wobble, one a moment after the other.
    const t = clamp((gift.age - side * 0.14) / 0.6, 0, 1);
    const up = t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(12 * t);
    const gone = gift.taken >= 0 ? gift.taken : gift.sunk;
    const isLeaving = gone >= 0;
    // The one left behind shakes its head once, then goes down.
    const drop = isLeaving ? clamp((gone - 0.16) / 0.5, 0, 1) ** 2 : 0;
    const shake = gift.sunk >= 0 ? Math.sin(gone * 38) * 0.16 * Math.max(0, 1 - gone * 4) : 0;
    body.position.y = heightAt(gift.x, gift.y) - 130 * (1 - up) - 130 * drop;
    const near = clamp(1 - (away - 60) / 260, 0, 1);
    const bob = 4 * Math.sin(time * 2.6 + side * 2) * beat;
    if (gift.taken >= 0) {
      // It hops up, turns over, and is drawn to you.
      const far = clamp(gift.taken / 0.42, 0, 1);
      const pull = far * far;
      toy.position.set(
        dx * pull,
        130 * drop + HIGH + 90 * Math.sin(far * Math.PI) * (1 - pull * 0.4),
        dy * pull,
      );
      toy.rotation.set(0, time * 2 + far * 9 * beat, 0);
      toy.scale.setScalar(SIZE * (1 - 0.72 * pull) * (far < 1 ? 1 : 0.001));
    } else {
      toy.position.set(0, HIGH + bob + 10 * near, 0);
      // Slowly to and fro, so that its face is always toward you.
      toy.rotation.set(0.12 * near, 0.55 * Math.sin(time * 1.3 + side) * (calm ? 0.3 : 1) + shake * 3, shake);
      toy.scale.setScalar(SIZE * Math.max(0.01, up) * (1 + 0.16 * near));
    }
    halo.position.y = 5;
    halo.scale.setScalar((1 + 0.05 * Math.sin(time * 5) * beat) * (1 + drop * 0.6));
    halo.material.opacity = (0.45 + 0.4 * near) * clamp(up, 0, 1) * (1 - drop);
  }
}

const isThere = ({ taken, sunk }: Gift): boolean => Math.max(taken, sunk) < 0.8;
