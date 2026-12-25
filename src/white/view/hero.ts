// You: an ivory, ink and mint porcelain top with six bold curved blades — a jewel you want to pick up.
// Shows torn bisque sockets where blades are lost, spin blur at high speed, and groove drop-in + velodrome banking.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import { GROOVES } from '../model/index.ts';
import { GROOVE } from '../sim/index.ts';
import { INK, MINT, awake, broken, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

export function bladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(17, -9);
  shape.quadraticCurveTo(40, -12, 47, 12);
  shape.quadraticCurveTo(36, 2, 17, 5);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 3.4,
    bevelEnabled: true,
    bevelSize: 1.5,
    bevelThickness: 1.5,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

export class Hero implements Part {
  private readonly body = new THREE.Group();
  private readonly spinning = new THREE.Group();
  private readonly attached: THREE.InstancedMesh;
  private readonly sockets: THREE.InstancedMesh;
  private readonly held: THREE.InstancedMesh;
  private readonly spinDisc: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly field: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  private readonly loose: THREE.InstancedMesh;
  private readonly lean = new THREE.Vector2();
  private readonly bank = new THREE.Vector2();
  private readonly prevVel = new THREE.Vector2();
  private readonly matrix = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);
  private grooveDip = 0;
  private snapPop = 0;

  constructor(scene: THREE.Scene) {
    const profile = [
      [0, 1],
      [4.5, 5],
      [9.5, 12],
      [25, 19],
      [31, 25],
      [31, 30.5],
      [22.5, 35.5],
      [10.5, 38],
      [7.5, 44.5],
      [9.5, 48.5],
      [7, 52.5],
      [0, 54],
    ].map(([x, y]) => new THREE.Vector2(x, y));

    const ivory = new THREE.Mesh(
      new THREE.LatheGeometry(new THREE.SplineCurve(profile).getPoints(56), 56),
      porcelain('#fff4e2'),
    );
    ivory.castShadow = true;
    ivory.receiveShadow = true;

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(5, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#f5d27a', metalness: 0.72, roughness: 0.2 }),
    );
    tip.rotation.x = Math.PI;
    tip.position.y = 4;

    const belt = new THREE.Mesh(new THREE.TorusGeometry(30, 3.6, 14, 56), awake(INK));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 26;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(15.5, 2.8, 12, 40), awake(MINT));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 37;

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(6.2, 0), glow(MINT, 1.9));
    gem.position.y = 55;

    // Bright translucent spin-blur disc that appears at high spin.
    this.spinDisc = new THREE.Mesh(
      new THREE.RingGeometry(24, 49, 48),
      new THREE.MeshBasicMaterial({
        color: '#a8ffe6',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.spinDisc.rotation.x = -Math.PI / 2;
    this.spinDisc.position.y = 24;

    // 6 attached blades in 1 InstancedMesh + 6 torn bisque sockets in 1 InstancedMesh.
    const mint = awake(MINT);
    const bladeGeo = bladeGeometry();
    this.attached = new THREE.InstancedMesh(bladeGeo, mint, 6);
    this.attached.castShadow = true;
    this.attached.frustumCulled = false;

    const socketGeo = new THREE.BoxGeometry(9, 5.5, 8);
    this.sockets = new THREE.InstancedMesh(socketGeo, broken('#fff8ea'), 6);
    this.sockets.frustumCulled = false;

    this.spinning.add(ivory, tip, belt, collar, gem, this.spinDisc, this.attached, this.sockets);
    this.body.add(this.spinning);

    // 8 caught orbs in 1 InstancedMesh (down from 8 separate meshes!).
    this.held = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(9, 2), glow('#ffb52e', 1.7), 8);
    this.held.frustumCulled = false;
    this.held.count = 0;

    this.field = new THREE.Mesh(
      new THREE.RingGeometry(126, 134, 64),
      new THREE.MeshBasicMaterial({ color: MINT, transparent: true, opacity: 0.62, depthWrite: false }),
    );
    this.field.rotation.x = -Math.PI / 2;

    this.loose = new THREE.InstancedMesh(bladeGeo, mint, 12);
    this.loose.castShadow = true;
    this.loose.frustumCulled = false;
    this.loose.count = 0;

    scene.add(this.body, this.held, this.field, this.loose);
  }

  update({ world, events, time, dt }: Frame): void {
    const { top } = world;
    for (const { type, size } of events) {
      if (type === 'groove-in') this.grooveDip = Math.max(this.grooveDip, 0.7 + 0.5 * (size ?? 0.5));
      if (type === 'blade-back') this.snapPop = 1;
    }
    this.grooveDip *= Math.exp(-8 * dt);
    this.snapPop *= Math.exp(-10 * dt);

    const share = 1 - Math.exp(-10 * dt);
    const ax = dt > 0.001 ? (top.vx - this.prevVel.x) / dt : 0;
    const ay = dt > 0.001 ? (top.vy - this.prevVel.y) / dt : 0;
    this.prevVel.set(top.vx, top.vy);

    // Lean into turns and dig in slightly when braking.
    const wantLeanX = clamp(top.vx / 1550 + ax / 18000, -0.45, 0.45);
    const wantLeanY = clamp(top.vy / 1550 + ay / 18000, -0.45, 0.45);
    this.lean.x += (wantLeanX - this.lean.x) * share;
    this.lean.y += (wantLeanY - this.lean.y) * share;

    // P1 groove feel: bank inward toward the groove centre like a velodrome rider.
    let wantBankX = 0;
    let wantBankY = 0;
    const speed = Math.hypot(top.vx, top.vy);
    if (top.groove >= 0 && GROOVES[top.groove]) {
      const g = GROOVES[top.groove]!;
      const dx = g.x - top.x;
      const dy = g.y - top.y;
      const dist = Math.hypot(dx, dy) || 1;
      const strength = clamp(speed / GROOVE.run, 0, 1.35) * 0.28;
      wantBankX = (dx / dist) * strength;
      wantBankY = (dy / dist) * strength;
    }
    this.bank.x += (wantBankX - this.bank.x) * share;
    this.bank.y += (wantBankY - this.bank.y) * share;

    // Count remaining blades for uneven wobble and last-blade shiver.
    let bladesLeft = 0;
    let missX = 0;
    let missZ = 0;
    for (let i = 0; i < 6; i++) {
      if (top.blades[i]) bladesLeft++;
      else {
        const a = (i * Math.PI) / 3;
        missX += Math.cos(a);
        missZ += Math.sin(a);
      }
    }

    const isDown = top.down >= 0;
    const uneven = (6 - bladesLeft) * 0.032;
    const lastShiver = bladesLeft === 1 && !isDown ? Math.sin(time * 48) * 0.065 : 0;
    const idleSway = speed < 35 && !isDown ? 0.045 : 0;
    const wobble = isDown ? 0.55 + 0.95 * Math.min(1, top.down) : 0.09 * (1 - top.spin) + uneven + idleSway;

    // P1 groove drop-in: settle ~6 units into the porcelain trough, with a brief springy dip on groove-in.
    const inGroove = top.groove >= 0 ? -6 : 0;
    const dropY = inGroove - this.grooveDip * 6.5;
    this.body.position.set(top.x, 2 + dropY + (isDown ? -4 : 0), top.y);

    this.body.rotation.set(
      this.lean.y + this.bank.y + Math.sin(time * 7.5) * wobble + missZ * 0.025 + lastShiver,
      0,
      -(this.lean.x + this.bank.x) + Math.cos(time * 7.5) * wobble - missX * 0.025,
    );

    // Subtle stretch in a dash + crisp pop when fetching a blade back.
    const dashStretch = top.dashing > 0 ? 0.14 : 0;
    const pop = this.snapPop * 0.14;
    this.body.scale.set(1 + dashStretch + pop, 1 - dashStretch * 0.5 + pop, 1 + dashStretch + pop);

    this.body.visible = top.safe <= 0 || top.dashing > 0 || Math.sin(time * 42) > -0.5;
    this.spinning.rotation.y = -top.turn;

    // Spin blur disc fades in smoothly above 45% spin.
    const discAlpha = clamp((top.spin - 0.42) / 0.58, 0, 1) * 0.42;
    this.spinDisc.visible = discAlpha > 0.01 && !isDown && bladesLeft > 0;
    this.spinDisc.material.opacity = discAlpha;

    // Update instanced attached blades & torn bisque sockets.
    let bladeCount = 0;
    let socketCount = 0;
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      this.quat.setFromAxisAngle(this.yAxis, angle);
      if (top.blades[i]) {
        this.pos.set(0, 24, 0);
        this.scale.set(1, 1, 1);
        this.matrix.compose(this.pos, this.quat, this.scale);
        this.attached.setMatrixAt(bladeCount++, this.matrix);
      } else {
        this.pos.set(Math.cos(angle) * 24, 24, -Math.sin(angle) * 24);
        this.scale.set(1, 1, 1);
        this.matrix.compose(this.pos, this.quat, this.scale);
        this.sockets.setMatrixAt(socketCount++, this.matrix);
      }
    }
    this.attached.count = bladeCount;
    this.sockets.count = socketCount;
    this.attached.instanceMatrix.needsUpdate = true;
    this.sockets.instanceMatrix.needsUpdate = true;

    // Instanced caught orbs circling the top.
    const heldCount = Math.min(8, top.held);
    for (let i = 0; i < heldCount; i++) {
      const angle = time * 5.2 + (i / Math.max(1, heldCount)) * Math.PI * 2;
      this.pos.set(
        top.x + Math.cos(angle) * 62,
        30 + Math.sin(time * 8 + i) * 3,
        top.y + Math.sin(angle) * 62,
      );
      this.quat.setFromAxisAngle(this.yAxis, time * 4 + i);
      this.scale.setScalar(1);
      this.matrix.compose(this.pos, this.quat, this.scale);
      this.held.setMatrixAt(i, this.matrix);
    }
    this.held.count = heldCount;
    this.held.instanceMatrix.needsUpdate = true;

    this.field.visible = top.isOpen;
    this.field.position.set(top.x, 8, top.y);
    this.field.scale.setScalar(1 + 0.03 * Math.sin(time * 18));

    // Loose blades spin and glint on the ground until fetched.
    const looseCount = Math.min(12, world.loose.length);
    for (let i = 0; i < looseCount; i++) {
      const blade = world.loose[i]!;
      const isGoing = blade.age > 7 && Math.sin(time * 26) > 0;
      const glint = 1 + 0.08 * Math.sin(time * 11 + i);
      this.pos.set(blade.x, 14 + 6 * Math.sin(time * 5 + i), blade.y);
      this.quat.setFromAxisAngle(this.yAxis, -blade.turn);
      this.scale.setScalar((isGoing ? 0.7 : 1.15) * glint);
      this.matrix.compose(this.pos, this.quat, this.scale);
      this.loose.setMatrixAt(i, this.matrix);
    }
    this.loose.count = looseCount;
    this.loose.instanceMatrix.needsUpdate = true;
  }
}
