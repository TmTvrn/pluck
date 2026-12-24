// You: an ivory top with six mint blades. A blade that is off is really off.
import * as THREE from 'three';
import type { Frame, Part } from './part.ts';
import { INK, MINT, glow, porcelain } from './materials.ts';

export function bladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(17, -9);
  shape.quadraticCurveTo(40, -12, 47, 12);
  shape.quadraticCurveTo(36, 2, 17, 5);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 3,
    bevelEnabled: true,
    bevelSize: 1.4,
    bevelThickness: 1.4,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

export class Hero implements Part {
  private readonly body = new THREE.Group();
  private readonly spinning = new THREE.Group();
  private readonly blades: THREE.Mesh[] = [];
  private readonly held: THREE.Mesh[] = [];
  private readonly field: THREE.Mesh;
  private readonly loose: THREE.InstancedMesh;
  private lean = new THREE.Vector2();

  constructor(scene: THREE.Scene) {
    const profile = [
      [0, 2],
      [5, 6],
      [9, 12],
      [24, 19],
      [30, 25],
      [30, 30],
      [22, 35],
      [10, 37],
      [7, 44],
      [9, 48],
      [7, 52],
      [0, 53],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const ivory = new THREE.Mesh(
      new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(60), 72),
      porcelain('#fff3df'),
    );
    const belt = new THREE.Mesh(new THREE.TorusGeometry(29.5, 3.4, 14, 72), porcelain(INK));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 26;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(15, 2.6, 12, 48), porcelain(MINT));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 36.5;
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(5.5, 1), glow(MINT, 1.8));
    gem.position.y = 54;
    this.spinning.add(ivory, belt, collar, gem);
    const mint = porcelain(MINT);
    for (let i = 0; i < 6; i++) {
      const blade = new THREE.Mesh(bladeGeometry(), mint);
      blade.position.y = 24;
      blade.rotation.y = (i * Math.PI) / 3;
      this.blades.push(blade);
      this.spinning.add(blade);
    }
    this.body.add(this.spinning);
    for (let i = 0; i < 8; i++) {
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(9, 2), glow('#ffb52e', 1.6));
      this.held.push(orb);
      scene.add(orb);
    }
    this.field = new THREE.Mesh(
      new THREE.RingGeometry(126, 134, 72),
      new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0.6, depthWrite: false }),
    );
    this.field.rotation.x = -Math.PI / 2;
    this.loose = new THREE.InstancedMesh(bladeGeometry(), mint, 12);
    this.loose.frustumCulled = false;
    scene.add(this.body, this.field, this.loose);
    for (const root of [this.body, this.loose])
      root.traverse((item) => {
        item.castShadow = true;
      });
  }

  update({ world, time, dt }: Frame): void {
    const { top } = world;
    const share = 1 - Math.exp(-9 * dt);
    this.lean.x += (top.vx / 1700 - this.lean.x) * share;
    this.lean.y += (top.vy / 1700 - this.lean.y) * share;
    const isDown = top.down >= 0;
    const wobble = isDown ? 0.5 + 0.9 * Math.min(1, top.down) : 0.1 * (1 - top.spin);
    this.body.position.set(top.x, 2, top.y);
    this.body.rotation.set(
      this.lean.y + Math.sin(time * 7) * wobble,
      0,
      -this.lean.x + Math.cos(time * 7) * wobble,
    );
    this.body.visible = top.safe <= 0 || top.dashing > 0 || Math.sin(time * 42) > -0.5;
    this.spinning.rotation.y = -top.turn;
    this.blades.forEach((blade, i) => (blade.visible = top.blades[i]!));
    this.held.forEach((orb, i) => {
      orb.visible = i < top.held;
      const angle = time * 5 + (i / Math.max(1, top.held)) * Math.PI * 2;
      orb.position.set(top.x + Math.cos(angle) * 62, 30, top.y + Math.sin(angle) * 62);
    });
    this.field.visible = top.isOpen;
    this.field.position.set(top.x, 8, top.y);
    this.field.scale.setScalar(1 + 0.03 * Math.sin(time * 18));

    const place = new THREE.Matrix4();
    this.loose.count = Math.min(12, world.loose.length);
    world.loose.slice(0, 12).forEach((blade, i) => {
      const isGoing = blade.age > 7 && Math.sin(time * 26) > 0;
      place.makeRotationY(-blade.turn);
      place.scale(new THREE.Vector3().setScalar(isGoing ? 0.7 : 1.15));
      place.setPosition(blade.x, 14 + 6 * Math.sin(time * 5 + i), blade.y);
      this.loose.setMatrixAt(i, place);
    });
    this.loose.instanceMatrix.needsUpdate = true;
  }
}
