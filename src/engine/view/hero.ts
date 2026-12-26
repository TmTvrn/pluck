// You: an ivory, ink and mint porcelain top with six bold curved blades — a jewel you want to pick up.
// Shows torn bisque sockets where blades are lost, spin blur at high speed, and groove drop-in + velodrome banking.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import { GROOVES, heightAt } from '../model/index.ts';
import { GROOVE, MOVE } from '../sim/index.ts';
import { INK, MINT, awake, broken, glow, porcelain } from './materials.ts';
import { Charge } from './charge.ts';
import type { Frame, Part } from './part.ts';
import type { Outline } from './shapes/index.ts';
import { turnedSoft } from './shapes/index.ts';

export function bladeGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(17, -9);
  shape.quadraticCurveTo(46, -15, 51, 14);
  shape.quadraticCurveTo(37, 5, 17, 8);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 3.4,
    bevelEnabled: true,
    bevelSize: 2.35,
    bevelThickness: 1.85,
    bevelSegments: 3,
    curveSegments: 14,
  });
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

const STEPS = 8;

function flightShadow() {
  const geometry = new THREE.CircleGeometry(43, 32);
  const fade = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position!.count * 4), 4);
  for (let i = 0; i < fade.count; i++) fade.setXYZW(i, 1, 1, 1, i === 0 ? 1 : 0);
  geometry.setAttribute('color', fade);
  const shadow = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      color: INK,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.name = 'flight shadow';
  shadow.rotation.x = -Math.PI / 2;
  shadow.visible = false;
  return shadow;
}

/** All six tapered afterimages share a single dynamic buffer and draw call. */
function bladeTrails() {
  const geometry = new THREE.BufferGeometry();
  const count = 6 * (STEPS + 1) * 2;
  const xyz = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const colors = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  const indices: number[] = [];
  for (let i = 0; i < count; i += 2) {
    const step = (i / 2) % (STEPS + 1);
    const alpha = 1 - step / STEPS;
    colors.setXYZW(i, 0.23, 1, 0.81, alpha);
    colors.setXYZW(i + 1, 1, 1, 0.92, alpha);
    if (step < STEPS) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('color', colors);
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
  );
  mesh.frustumCulled = false;
  mesh.name = 'blade trails';
  return { mesh, xyz };
}

export class Hero implements Part {
  private readonly shadow = flightShadow();
  private readonly ivory: THREE.Mesh;
  private landed = 1;
  private readonly trails = bladeTrails();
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
  private readonly gem: THREE.Mesh;
  private spring = 0;
  private grooveDip = 0;
  private snapPop = 0;

  private readonly charge: Charge;

  constructor(scene: THREE.Scene) {
    this.charge = new Charge(scene);
    const profile: Outline = [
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
    ];

    const ivory = new THREE.Mesh(turnedSoft(profile, 56, 56), porcelain('#fff4e2'));
    this.ivory = ivory;
    ivory.castShadow = true;
    ivory.receiveShadow = true;

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(5, 8, 16),
      new THREE.MeshStandardMaterial({ color: '#f5d27a', metalness: 0.72, roughness: 0.2 }),
    );
    tip.rotation.x = Math.PI;
    tip.position.y = 4;

    const belt = new THREE.Mesh(new THREE.TorusGeometry(30, 5.2, 14, 56), awake(INK));
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 26;

    const collar = new THREE.Mesh(new THREE.TorusGeometry(14, 4.5, 12, 40), awake(INK));
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 40;

    // Broad facets above a dark setting stay legible even at the far edge of the bowl.
    this.gem = new THREE.Mesh(new THREE.OctahedronGeometry(15), awake(MINT));
    this.gem.position.y = 49;
    const glint = new THREE.Mesh(new THREE.OctahedronGeometry(4), glow('#efffff', 1.6));
    glint.position.set(0, 13, 0);
    this.gem.add(glint);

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
    // ExtrudeGeometry separates flat faces from the bevel and cut edge.
    const bladeGlaze = [awake(MINT), glow('#fff5cf', 1.15)];
    const bladeGeo = bladeGeometry();
    this.attached = new THREE.InstancedMesh(bladeGeo, bladeGlaze, 6);
    this.attached.castShadow = true;
    this.attached.frustumCulled = false;

    const socketGeo = new THREE.DodecahedronGeometry(7).scale(0.85, 0.65, 1.2);
    this.sockets = new THREE.InstancedMesh(socketGeo, broken('#ffbb7b'), 6);
    this.sockets.frustumCulled = false;

    this.spinning.add(ivory, tip, belt, collar, this.gem, this.spinDisc, this.attached, this.sockets);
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

    this.loose = new THREE.InstancedMesh(bladeGeo, bladeGlaze, 12);
    this.loose.castShadow = true;
    this.loose.frustumCulled = false;
    this.loose.count = 0;

    scene.add(this.body, this.held, this.field, this.loose, this.trails.mesh, this.shadow);
  }

  update({ world, events, time, dt, calm }: Frame): void {
    const { top } = world;
    this.charge.update(top, time, dt, calm);
    for (const { type, size } of events) {
      if (type === 'groove-in') this.grooveDip = Math.max(this.grooveDip, 0.7 + 0.5 * (size ?? 0.5));
      if (type === 'rise') this.spring = 1;
      if (type === 'blade-back') this.snapPop = 1;
    }
    this.grooveDip *= Math.exp(-8 * dt);
    this.spring = Math.max(0, this.spring - dt * 2.5);
    this.snapPop *= Math.exp(-10 * dt);

    const speed = Math.hypot(top.vx, top.vy);
    const rush = clamp((speed - MOVE.cruise * 0.42) / (MOVE.dash - MOVE.cruise * 0.42), 0, 1);
    const share = 1 - Math.exp(-(10 + rush * 8) * dt);
    const ax = dt > 0.001 ? (top.vx - this.prevVel.x) / dt : 0;
    const ay = dt > 0.001 ? (top.vy - this.prevVel.y) / dt : 0;
    this.prevVel.set(top.vx, top.vy);

    // Lean into turns and dig in slightly when braking.
    const pitch = ((calm ? 0.65 : 1) * (1 + 0.33 * rush)) / Math.max(1550, speed * 2.65);
    const wantLeanX = clamp(top.vx * pitch + ax / 18000, -0.5, 0.5);
    const wantLeanY = clamp(top.vy * pitch + ay / 18000, -0.5, 0.5);
    this.lean.x += (wantLeanX - this.lean.x) * share;
    this.lean.y += (wantLeanY - this.lean.y) * share;

    // P1 groove feel: bank inward toward the groove centre like a velodrome rider.
    let wantBankX = 0;
    let wantBankY = 0;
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
    const motion = calm ? 0.28 : 1;
    const lastShiver = bladesLeft === 1 ? Math.sin(time * 48) * 0.095 : 0;
    const wobble = (0.09 * (1 - top.spin) + (6 - bladesLeft) * 0.03 + (speed < 35 ? 0.045 : 0)) * motion;
    // The imbalance follows the spinning sockets, not the world axes.
    const u = Math.cos(top.turn);
    const v = Math.sin(top.turn);
    const twist = motion * 0.044;
    const dropY = (top.groove >= 0 ? -6 : 0) - this.grooveDip * 6.5;
    const bounce = Math.sin(Math.PI * this.spring) * motion;
    this.body.position.set(top.x, 2 + dropY + bounce * 31, top.y);
    const flying = world.thrown >= 0;
    // A land may toss you up as well: lower, and still upright.
    const isLifted = top.lift > 0 && !flying;
    if (this.shadow.visible && !flying && !isLifted) {
      this.landed = 0;
      this.lean.set(0, 0);
    } else this.landed = Math.min(1, this.landed + dt);
    this.shadow.visible = flying || isLifted;
    this.ivory.castShadow = this.attached.castShadow = !flying && !isLifted;
    this.spinning.position.y = flying ? -25 : 0;
    if (flying) {
      // End-over-end about the belt, not the point. Ease out upright before impact.
      const t = clamp(world.thrown / world.flight.lasts, 0, 1);
      const arc = 4 * t * (1 - t);
      this.body.position.y = 27 + 300 * arc;
      const roll = calm ? 0.15 * arc : 6 * Math.PI * t * t * (3 - 2 * t);
      this.body.rotation.set(roll, 0, 0.32 * motion * Math.sin(t * Math.PI * 2));
      this.shadow.position.set(top.x, heightAt(top.x, top.y) + 3, top.y);
      this.shadow.scale.setScalar(1 - 0.46 * arc);
      this.shadow.material.opacity = 0.72 - 0.28 * arc;
    } else if (isLifted) {
      const high = clamp(top.lift / 235, 0, 1);
      this.body.position.y = 8 + top.lift;
      const ahead = Math.atan2(top.vy, top.vx);
      const lean = calm ? 0.1 : 0.42 * high;
      this.body.rotation.set(Math.sin(ahead) * lean, 0, -Math.cos(ahead) * lean);
      this.shadow.position.set(top.x, heightAt(top.x, top.y) + 4, top.y);
      this.shadow.scale.setScalar(1 - 0.4 * high);
      this.shadow.material.opacity = 0.75 - 0.25 * high;
    } else if (isDown) {
      // Roll onto the belt and rock twice around the contact patch.
      const fall = Math.min(1, top.down / 0.32);
      const after = Math.max(0, top.down - 0.32);
      const tilt = fall * fall * 1.5 - Math.abs(Math.sin(after * 17)) * Math.exp(-after * 4) * motion * 0.6;
      this.body.rotation.set(0, 0, tilt);
      this.body.position.y += Math.max(0, 35 * Math.sin(tilt) - 26 * Math.cos(tilt));
    } else {
      this.body.rotation.set(
        this.lean.y +
          this.bank.y +
          Math.sin(time * 7.5) * wobble +
          (v * missX - u * missZ) * twist +
          lastShiver * motion,
        0,
        -(this.lean.x + this.bank.x) + Math.cos(time * 7.5) * wobble - (u * missX + v * missZ) * twist,
      );
    }

    const dashStretch = top.dashing > 0 ? 0.14 : 0;
    const pop = this.snapPop * 0.16;
    const width = 1 + dashStretch + pop - bounce * 0.09;
    this.body.scale.set(width, 1 - dashStretch * 0.5 + pop + bounce * 0.24, width);
    if (this.landed < 1) {
      const t = this.landed;
      const squash = motion * Math.exp(-11 * t) * Math.cos(25 * t);
      this.body.scale.multiply(this.scale.set(1 + 0.18 * squash, 1 - 0.3 * squash, 1 + 0.18 * squash));
      this.body.rotation.z += motion * 0.36 * Math.sin(t * 29) * Math.exp(-6 * t);
    }
    // Under water, on the way from one eye to another.
    const isUnder = isLifted && top.lift < 0.05;
    if (isUnder) this.body.scale.setScalar(0.001);
    this.shadow.visible = (flying || isLifted) && !isUnder;
    // Flash the stone during invulnerability without ever losing the player.
    const pulse = top.safe > 0 ? motion * (1 + Math.sin(time * 24)) * 0.14 : 0;
    this.gem.scale.setScalar(1 + pulse + pop);

    this.spinning.rotation.y = -top.turn;

    // Spin blur disc fades in smoothly above 45% spin.
    const discAlpha = clamp((top.spin - 0.42) / 0.58, 0, 1) * 0.35 * (bladesLeft / 6);
    this.spinDisc.visible = discAlpha > 0.01 && !isDown && bladesLeft > 0;
    this.spinDisc.material.opacity = discAlpha;

    // Trace a short exposure backwards in time, combining spin with travel.
    // Keeping it local to this frame prevents a teleport streak when rising.
    const { mesh, xyz } = this.trails;
    mesh.visible = !flying && rush > 0 && !calm && !isDown && bladesLeft > 0;
    mesh.material.opacity = rush * 0.85;
    let vertex = 0;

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
        if (mesh.visible) {
          for (let step = 0; step <= STEPS; step++) {
            const t = step / STEPS;
            const age = t * (0.023 + 0.046 * rush);
            const a = top.turn - angle + 0.24 - (9 + 26 * top.spin) * age;
            const x = Math.cos(a),
              z = Math.sin(a);
            for (let edge = 0; edge < 2; edge++) {
              const r = 52 - edge * 10 * (1 - t);
              this.pos
                .set(x * r, 22, z * r)
                .multiply(this.body.scale)
                .applyQuaternion(this.body.quaternion);
              xyz.setXYZ(vertex++, this.pos.x - age * top.vx, this.pos.y, this.pos.z - age * top.vy);
            }
          }
        }
      } else {
        this.pos.set(Math.cos(angle) * 34, 25, -Math.sin(angle) * 34);
        this.scale.set(1, 1, 1);
        this.matrix.compose(this.pos, this.quat, this.scale);
        this.sockets.setMatrixAt(socketCount++, this.matrix);
      }
    }
    mesh.position.copy(this.body.position);
    mesh.geometry.setDrawRange(0, mesh.visible ? bladeCount * STEPS * 6 : 0);
    if (mesh.visible) xyz.needsUpdate = true;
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

    this.field.visible = top.isOpen || (top.dashing > 0 && world.charms.includes('ladle'));
    this.field.position.set(top.x, 8, top.y);
    this.field.scale.setScalar(1 + 0.03 * Math.sin(time * 18));

    // Loose blades spin and glint on the ground until fetched.
    const looseCount = Math.min(12, world.loose.length);
    for (let i = 0; i < looseCount; i++) {
      const blade = world.loose[i]!;
      const isGoing = blade.age > (blade.lasts ?? 10) - 2.2 && Math.sin(time * 26) > 0;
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
