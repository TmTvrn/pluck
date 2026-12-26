// The Music Box's own thieves, both of tin. The drummer has a drum for a body and cannot stop looking pleased with itself.
// The spinner is a little top with a windmill round its middle, and very sure that it is the fastest there is.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { Foe } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, Stock, awake, tintColor } from '../../../engine/view/index.ts';
import { DRUMMER, SPINNER } from '../sim/index.ts';

interface Shown {
  kind: string;
  group: THREE.Group;
  /** What turns by itself: the sails of a spinner. The arms of a drummer. */
  moving: THREE.Object3D[];
  eyes: THREE.Mesh[];
  life: number;
  jolt: number;
}

export class BoxThieves implements Part {
  private readonly scene: THREE.Scene;
  private readonly shown = new Map<number, Shown>();
  private readonly stock = new Stock();
  private readonly white = awake('#fffaf0');
  private readonly ink = awake(INK);
  private readonly gold = awake('#ffc24a');
  private readonly cream = awake('#fff0d6');

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.gold.metalness = 0.35;
  }

  *rehearse(): Iterable<THREE.Object3D> {
    yield this.drummer(new THREE.Color()).group;
    yield this.spinner(new THREE.Color()).group;
  }

  update({ world, time, dt, focus }: Frame): void {
    const live = new Set<number>();
    for (const foe of world.foes) {
      if (foe.kind !== 'drummer' && foe.kind !== 'spinner') continue;
      live.add(foe.id);
      let shown = this.shown.get(foe.id);
      if (Math.hypot(foe.x - focus.x, foe.y - focus.y) > 1700) {
        if (shown) shown.group.visible = false;
        continue;
      }
      if (!shown) {
        const tint = tintColor(foe.home.x, foe.home.y);
        shown = foe.kind === 'drummer' ? this.drummer(tint) : this.spinner(tint);
        this.shown.set(foe.id, shown);
        this.scene.add(shown.group);
      }
      this.pose(shown, foe, time, dt);
    }
    for (const [id, { group }] of this.shown) {
      if (live.has(id)) continue;
      this.scene.remove(group);
      this.shown.delete(id);
    }
  }

  private pose(shown: Shown, foe: Foe, time: number, dt: number): void {
    const { group, moving, eyes } = shown;
    if (foe.life < shown.life) shown.jolt = 1;
    shown.life = foe.life;
    shown.jolt *= Math.exp(-7 * dt);
    const isDizzy = foe.mood === 'dizzy';
    const isWarning = foe.mood === 'warning';
    const rise = foe.mood === 'rising' ? clamp(foe.since / 0.7, 0, 1) : 1;
    const from = foe.mood === 'rising' ? -90 * Math.exp(-6 * rise) * Math.cos(8 * rise) : 0;
    const squash = 0.2 * shown.jolt * Math.cos(shown.jolt * 9);
    group.visible = true;
    group.scale.set(1 + squash, 1 - squash, 1 + squash);
    group.position.set(foe.x, 5 + from, foe.y);
    eyes.forEach((eye, i) => {
      const roll = time * 12 + i;
      eye.children[0]!.position.set(5.5, isDizzy ? 3 * Math.sin(roll) : 0, isDizzy ? 3 * Math.cos(roll) : 0);
      eye.scale.y = Math.sin(time * 1.3 + foe.id) > 0.975 ? 0.15 : 1;
    });
    if (shown.kind === 'drummer') {
      group.rotation.set(
        isDizzy ? 0.25 * Math.sin(time * 9) : 0,
        -foe.angle,
        isDizzy ? 0.25 * Math.cos(time * 8) : 0,
      );
      const isBeating = foe.mood === 'charging';
      const lift = isWarning ? clamp(foe.since / DRUMMER.warn, 0, 1) : 0;
      const beat = isBeating ? (foe.since % DRUMMER.beat) / DRUMMER.beat : 1;
      if (isBeating) group.position.y += 12 * Math.exp(-7 * beat);
      moving.forEach((arm, i) => {
        // Both up high, then down together. In between it taps, very softly, because it cannot leave it alone.
        const tap = 0.12 * Math.max(0, Math.sin(time * 6 + i * Math.PI));
        arm.rotation.z = isDizzy ? 1.2 : isBeating ? 1.25 * beat ** 0.6 : tap + 1.35 * lift;
      });
      return;
    }
    const speed = Math.hypot(foe.vx, foe.vy);
    const lean = isDizzy ? 0.5 : 0.0006 * speed;
    const wobble = isDizzy ? time * 7 : foe.angle;
    group.rotation.set(Math.sin(wobble) * lean, 0, -Math.cos(wobble) * lean);
    moving[0]!.rotation.y += (isDizzy ? 2 : isWarning ? 34 : 16) * dt;
    moving[1]!.rotation.y = -foe.angle;
    if (isWarning) group.position.x += 2 * Math.sin(time * 70);
  }

  private eye(x: number, y: number, z: number, r: number): THREE.Mesh {
    const ball = new THREE.Mesh(
      this.stock.shape(`eye${r}`, () => new THREE.SphereGeometry(r, 18, 14)),
      this.white,
    );
    ball.position.set(x, y, z);
    ball.add(
      new THREE.Mesh(
        this.stock.shape(`dark${r}`, () => new THREE.SphereGeometry(r * 0.58, 14, 12)),
        this.ink,
      ),
    );
    return ball;
  }

  private drummer(tint: THREE.Color): Shown {
    const group = new THREE.Group();
    const glaze = awake(tint);
    const drum = new THREE.Mesh(
      this.stock.shape('3', () => new THREE.CylinderGeometry(29, 29, 32, 40)),
      glaze,
    );
    drum.position.y = 20;
    const skin = new THREE.Mesh(
      this.stock.shape('4', () => new THREE.CylinderGeometry(27, 27, 4, 40)),
      this.cream,
    );
    skin.position.y = 37;
    group.add(drum, skin);
    for (const y of [5, 36]) {
      const hoop = new THREE.Mesh(
        this.stock.shape('5', () => new THREE.TorusGeometry(29.5, 3.6, 10, 44).rotateX(Math.PI / 2)),
        this.gold,
      );
      hoop.position.y = y;
      group.add(hoop);
    }
    // Zigzag cords round it.
    for (let i = 0; i < 14; i++) {
      const cord = new THREE.Mesh(
        this.stock.shape('6', () => new THREE.CapsuleGeometry(1.5, 27, 3, 6)),
        this.cream,
      );
      const angle = (i / 14) * TAU;
      cord.position.set(Math.cos(angle) * 30, 20.5, Math.sin(angle) * 30);
      cord.rotation.set(0, -angle, 0);
      cord.rotateX(i % 2 ? 0.42 : -0.42);
      group.add(cord);
    }
    // A head behind the drum, with a hat.
    const head = new THREE.Mesh(
      this.stock.shape('7', () => new THREE.SphereGeometry(20, 28, 20)),
      this.cream,
    );
    head.position.set(-12, 58, 0);
    const hat = new THREE.Mesh(
      this.stock.shape('8', () => new THREE.CylinderGeometry(15, 13, 18, 28)),
      glaze,
    );
    hat.position.set(-13, 82, 0);
    const brim = new THREE.Mesh(
      this.stock.shape('9', () => new THREE.CylinderGeometry(20, 20, 3, 28)),
      this.gold,
    );
    brim.position.set(-12, 73, 0);
    const plume = new THREE.Mesh(
      this.stock.shape('10', () => new THREE.SphereGeometry(6, 14, 10).scale(1, 1.7, 1)),
      this.gold,
    );
    plume.position.set(-13, 98, 0);
    const eyes = [-1, 1].map((side) => this.eye(4, 61, side * 8.5, 7));
    const blush = awake('#ff6f74');
    const cheeks = [-1, 1].map((side) => {
      const cheek = new THREE.Mesh(
        this.stock.shape('11', () => new THREE.SphereGeometry(4.2, 12, 10)),
        blush,
      );
      cheek.position.set(4, 51, side * 12);
      return cheek;
    });
    const moving = [-1, 1].map((side) => {
      const arm = new THREE.Group();
      const stick = new THREE.Mesh(
        this.stock.shape('12', () => new THREE.CapsuleGeometry(2.4, 30, 4, 8).rotateZ(-Math.PI / 2)),
        this.cream,
      );
      stick.position.x = 17;
      const knob = new THREE.Mesh(
        this.stock.shape('13', () => new THREE.SphereGeometry(6, 14, 10)),
        glaze,
      );
      knob.position.x = 35;
      const hand = new THREE.Mesh(
        this.stock.shape('14', () => new THREE.SphereGeometry(6.5, 14, 10)),
        this.white,
      );
      arm.add(stick, knob, hand);
      arm.position.set(-14, 45, side * 25);
      arm.rotation.y = side * 0.45;
      return arm;
    });
    group.add(head, hat, brim, plume, ...eyes, ...cheeks, ...moving);
    group.traverse((part) => (part.castShadow = true));
    this.stock.fuse('drummer', group, [...eyes, ...moving]);
    return { kind: 'drummer', group, moving, eyes, life: 99, jolt: 0 };
  }

  private spinner(tint: THREE.Color): Shown {
    const group = new THREE.Group();
    const glaze = awake(tint);
    const body = new THREE.Mesh(
      this.stock.shape(
        '15',
        () =>
          new THREE.LatheGeometry(
            new THREE.SplineCurve(
              [
                [0.1, 0],
                [4, 5],
                [20, 21],
                [SPINNER.r - 2, 33],
                [21, 47],
                [8, 55],
                [5, 64],
                [0.1, 66],
              ].map(([x, y]) => new THREE.Vector2(x, y)),
            ).getPoints(26),
            36,
          ),
      ),
      this.cream,
    );
    const belt = new THREE.Mesh(
      this.stock.shape('16', () => new THREE.TorusGeometry(24, 4, 12, 40).rotateX(Math.PI / 2)),
      glaze,
    );
    belt.position.y = 33;
    const cap = new THREE.Mesh(
      this.stock.shape('17', () => new THREE.SphereGeometry(6.5, 16, 12)),
      glaze,
    );
    cap.position.y = 67;
    const sails = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const sail = new THREE.Mesh(
        this.stock.shape('18', () => new THREE.SphereGeometry(1, 18, 12).scale(13, 3.2, 8)),
        i % 2 ? glaze : this.gold,
      );
      const angle = (i / 5) * TAU;
      sail.position.set(Math.cos(angle) * 33, 26, Math.sin(angle) * 33);
      sail.rotation.set(0.5, -angle - 0.4, 0);
      sails.add(sail);
    }
    const face = new THREE.Group();
    const eyes = [-1, 1].map((side) => this.eye(18, 46, side * 8.5, 7.5));
    face.add(...eyes);
    group.add(body, belt, cap, sails, face);
    group.traverse((part) => (part.castShadow = true));
    this.stock.fuse('spinner', group, [sails, face, ...eyes]);
    return { kind: 'spinner', group, moving: [sails, face], eyes, life: 99, jolt: 0 };
  }
}
