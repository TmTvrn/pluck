// What hides inside: a small round shy thing. It peeps, startles, squeezes its eyes shut when hit, and beams once it is free.
import * as THREE from 'three';
import { clamp, shortestTurn } from '../../../math/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, MINT, awake, porcelain } from '../../../engine/view/index.ts';
import type { Flower } from '../sim/index.ts';
import { BUD } from '../sim/index.ts';

const R = 84;
/** The bed it sits in ends where the innermost petals are hinged. */
const BED = 128;

export class Heart implements Part {
  private readonly flower: Flower;
  private readonly whole = new THREE.Group();
  private readonly eyes: THREE.Mesh[];
  private readonly mouth: THREE.Mesh;
  private readonly sprout = new THREE.Group();
  private facing = Math.PI / 2;
  private squeeze = 0;
  private lids = 0;
  private chest = 0;
  private height = 0;

  constructor(scene: THREE.Scene, flower: Flower) {
    this.flower = flower;
    const body = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), porcelain('#fff4ea'));
    body.scale.set(1, 0.92, 1);
    const ink = awake(INK);
    const coral = awake('#ff7a5c');
    const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    // Everything on its face lies on the sphere: a turn to the side, and a rise.
    const onFace = (mesh: THREE.Mesh, side: number, rise: number, out = 0.97): THREE.Mesh => {
      mesh.position.set(
        Math.cos(rise) * Math.cos(side),
        Math.sin(rise) * 0.92,
        Math.cos(rise) * Math.sin(side),
      );
      mesh.position.multiplyScalar(R * out);
      return mesh;
    };
    this.eyes = [-1, 1].map((side) => {
      const eye = onFace(new THREE.Mesh(new THREE.SphereGeometry(15, 24, 18), ink), side * 0.38, 0.5);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), shine);
      glint.position.set(10, 8, -4);
      eye.add(glint);
      return eye;
    });
    const cheeks = [-1, 1].map((side) => {
      const cheek = onFace(
        new THREE.Mesh(new THREE.SphereGeometry(13, 20, 14), coral),
        side * 0.72,
        0.24,
        0.93,
      );
      cheek.scale.set(0.7, 0.62, 1);
      return cheek;
    });
    this.mouth = onFace(new THREE.Mesh(new THREE.TorusGeometry(9, 2.7, 10, 24, Math.PI), ink), 0, 0.26, 0.99);
    this.mouth.rotation.set(0, Math.PI / 2, Math.PI);
    const stem = new THREE.CatmullRomCurve3(
      [
        [0, 0, 0],
        [-3, 20, 0],
        [4, 36, 0],
        [18, 42, 0],
        [23, 32, 0],
        [15, 27, 0],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    );
    const green = awake(MINT);
    this.sprout.add(new THREE.Mesh(new THREE.TubeGeometry(stem, 30, 4.6, 10), green));
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 12), green);
    leaf.scale.set(1.25, 0.28, 0.62);
    leaf.position.set(-14, 15, 0);
    leaf.rotation.z = -0.5;
    this.sprout.add(leaf);
    this.sprout.position.y = R * 0.9;
    this.whole.add(body, ...this.eyes, ...cheeks, this.mouth, this.sprout);
    this.whole.traverse((part) => (part.castShadow = part.receiveShadow = true));
    scene.add(this.whole, bed(), stamens());
  }

  update({ world, events, dt, time, calm }: Frame): void {
    const { boss, top } = world;
    const { mood } = this.flower;
    for (const { type } of events) if (type === 'boss-hit' || type === 'boss-wound') this.squeeze = 1;
    this.squeeze *= Math.exp(-6 * dt);
    const isFree = mood === 'freed';
    const isHiding = mood === 'shut' || mood === 'asleep' || mood === 'folding';
    // It looks where it aims; otherwise at you, and shyly away for a moment now and then.
    const isAway = Math.sin(time * 0.9) > 0.8 && boss.mood !== 'warning' && !isFree;
    const wanted = boss.isLocked ? boss.gaze : Math.atan2(top.y, top.x) + (isAway ? 0.7 : 0);
    this.facing += shortestTurn(this.facing, wanted) * (1 - Math.exp(-7 * dt));
    this.whole.rotation.y = -this.facing;
    const blink = Math.sin(time * 1.3 + 2) > 0.985 ? 1 : 0;
    const lids = Math.max(isHiding ? 0.75 : 0, this.squeeze > 0.3 ? 1 : 0, blink);
    this.lids += (lids - this.lids) * (1 - Math.exp(-22 * dt));
    for (const eye of this.eyes)
      eye.scale.set(1, clamp(1 - this.lids * 0.88, 0.12, 1) * (isFree ? 1.1 : 1), 1);
    // Frightened it is a small o; free, a wide smile.
    this.mouth.position.x = R * (isFree ? 0.985 : 0.955);
    this.mouth.scale.set(isFree ? 1.8 : 1, isFree ? 1.7 : boss.mood === 'warning' ? 0.4 : 0.8, 1);
    const rise = isFree ? 60 + 34 * Math.abs(Math.sin(time * 3.4)) * (calm ? 0.3 : 1) : isHiding ? -26 : 0;
    this.height += (rise - this.height) * (1 - Math.exp(-(isFree ? 14 : 8) * dt));
    // Before its great sigh it fills up till it nearly bursts; then all of it goes out at once.
    const { sigh } = this.flower;
    const chest =
      sigh < 0
        ? 0
        : sigh < BUD.sighWarn
          ? 0.3 * (sigh / BUD.sighWarn) ** 0.6
          : -0.16 * Math.exp(-3 * (sigh - BUD.sighWarn));
    this.chest += (chest - this.chest) * (1 - Math.exp(-14 * dt));
    const puff =
      1 +
      this.chest +
      0.02 * Math.sin(time * 2.1) +
      (boss.mood === 'warning' ? 0.05 * Math.min(1, boss.since) : 0);
    this.whole.scale.set(puff + this.squeeze * 0.13, puff - this.squeeze * 0.2, puff + this.squeeze * 0.13);
    this.whole.position.y = R * 0.78 + this.height;
    this.sprout.rotation.z = 0.16 * Math.sin(time * 2.3) + this.squeeze * 0.9 * Math.sin(time * 34);
  }
}

/** What a flower holds in its middle: a low cushion, deep wine in the hollow and honey at the rim. */
function bed(): THREE.Mesh {
  const shape = new THREE.LatheGeometry(
    [
      [BED + 14, -4],
      [BED + 10, 9],
      [BED - 4, 19],
      [BED - 22, 21],
      [BED - 44, 14],
      [60, 6],
      [0.01, 5],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    72,
  );
  const [honey, wine] = [new THREE.Color('#ffb21c'), new THREE.Color('#8e1450')];
  const place = shape.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < place.count; i++) {
    const out = Math.hypot(place.getX(i), place.getZ(i));
    colors.push(
      ...wine
        .clone()
        .lerp(honey, clamp((out - 78) / 34, 0, 1))
        .toArray(),
    );
  }
  shape.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const clay = awake('#ffffff');
  clay.vertexColors = true;
  const mesh = new THREE.Mesh(shape, clay);
  mesh.receiveShadow = true;
  return mesh;
}

/** Two rows of golden beads on short stalks round the cushion. */
function stamens(): THREE.InstancedMesh {
  const rows = [
    { many: 26, r: BED - 12, size: 7.5 },
    { many: 20, r: BED - 34, size: 6 },
  ];
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), awake('#ffd23a'), 46);
  mesh.castShadow = mesh.receiveShadow = true;
  let at = 0;
  for (const { many, r, size } of rows)
    for (let i = 0; i < many; i++) {
      const angle = (i / many) * Math.PI * 2;
      const tall = size * (1 + 0.25 * Math.sin(i * 2.4));
      const place = new THREE.Matrix4().makeScale(size, tall, size);
      place.setPosition(Math.cos(angle) * r, 20 + tall * 0.6, Math.sin(angle) * r);
      mesh.setMatrixAt(at++, place);
    }
  return mesh;
}
