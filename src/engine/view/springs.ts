// The spring that rises in a hollow once it is yours: a fat glazed cap on a coil, light climbing out of it, and a string
// of beads through the air that shows where it will throw you.
import * as THREE from 'three';
import { patchShader } from '../../shaders/index.ts';
import { HOLLOWS, heightAt } from '../model/index.ts';
import { HOLLOW } from '../sim/index.ts';
import { INK, awake, glow } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { IN_SIGHT } from './part.ts';
import type { Outline } from './shapes/index.ts';
import { turnedSoft } from './shapes/index.ts';

const CAPS = ['#ff2f55', '#ffb000', '#17b85c'];
const HIGH = 34;
const BEADS = 16;
const RINGS = 3;

class Coil extends THREE.Curve<THREE.Vector3> {
  override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * Math.PI * 2 * 3.5;
    return target.set(Math.cos(angle) * 27, t * HIGH, Math.sin(angle) * 27);
  }
}

export class Springs implements Part {
  private readonly body = new THREE.Group();
  private readonly coil: THREE.Mesh;
  private readonly cap: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly rings: THREE.InstancedMesh;
  private readonly beads: THREE.InstancedMesh;
  private readonly place = new THREE.Object3D();
  private squash = 0;
  private squashSpeed = 0;
  /** 0..1: how far it has come up. */
  private up = 0;

  constructor(scene: THREE.Scene) {
    this.coil = new THREE.Mesh(new THREE.TubeGeometry(new Coil(), 90, 5.5, 8), awake(INK));
    // A cushion with a rolled hem and a dimple to sit in.
    const outline: Outline = [
      [0, -8],
      [44, -8],
      [57, -5],
      [61, 2],
      [56, 10],
      [44, 15],
      [28, 12],
      [14, 8],
      [0, 9],
    ];
    const glaze = patchShader(awake('#ffffff'), {
      name: 'white-spring',
      vertex: { after: { common: 'varying vec3 vCap;', begin_vertex: 'vCap = position;' } },
      fragment: {
        after: {
          common: 'varying vec3 vCap;',
          // Three cream arrows' worth of stripes, winding in to the dimple.
          color_fragment: `
  float capR = length(vCap.xz);
  float wind = fract(atan(vCap.z, vCap.x) / 6.2831853 * 6. + capR * .012);
  float stripe = smoothstep(.5, .53, wind) * (1. - smoothstep(.97, 1., wind));
  stripe *= smoothstep(15., 17., capR) * step(0., vCap.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .95, .84), max(stripe, 1. - smoothstep(12., 14., capR)));`,
        },
      },
    });
    this.cap = new THREE.Mesh(turnedSoft(outline, 40, 48), glaze);
    this.cap.castShadow = this.coil.castShadow = true;
    this.body.add(this.coil, this.cap);

    this.rings = new THREE.InstancedMesh(
      new THREE.TorusGeometry(1, 0.045, 6, 48).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
      RINGS,
    );
    this.beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), glow('#ffffff', 1.3), BEADS);
    for (let i = 0; i < BEADS; i++) this.beads.setColorAt(i, new THREE.Color('#ffffff'));
    for (const mesh of [this.rings, this.beads]) mesh.frustumCulled = false;
    this.body.add(this.rings);
    scene.add(this.body, this.beads);
  }

  update({ world, events, dt, focus, calm }: Frame): void {
    // Only the nearest is ever in sight.
    let near = -1;
    let least = IN_SIGHT;
    HOLLOWS.forEach(({ x, y }, i) => {
      const away = Math.hypot(x - focus.x, y - focus.y);
      if (world.clearedAt[i]! >= 0 && away < least) [near, least] = [i, away];
    });
    this.body.visible = this.beads.visible = near >= 0;
    if (near < 0) return;
    const { x, y, to } = HOLLOWS[near]!;
    for (const { type } of events) if (type === 'spring') [this.squash, this.squashSpeed] = [-0.75, 16];
    this.squashSpeed += (-this.squash * 300 - this.squashSpeed * 7) * Math.min(dt, 0.03);
    this.squash += this.squashSpeed * Math.min(dt, 0.03);

    const since = world.time - world.clearedAt[near]!;
    // Never up under you while there is a charm to choose: it comes as you roll off.
    const { top, gifts } = world;
    const isUnder =
      Math.hypot(top.x - x, top.y - y) < HOLLOW.pad &&
      gifts.some(({ which, taken, sunk, isPassed }) => which === near && taken < 0 && sunk < 0 && !isPassed);
    if (since < HOLLOW.rises - 0.7 || isUnder) this.up = 0;
    else this.up = since > HOLLOW.rises + 2 && !gifts.length ? 1 : Math.min(1, this.up + dt / 0.7);
    const t = this.up;
    const rise = t <= 0 ? 0 : 1 - Math.exp(-7 * t) * Math.cos(11 * t);
    const floor = heightAt(x, y);
    this.body.position.set(x, floor, y);
    const breath = calm ? 0 : 0.07 * Math.sin(world.time * 3.4);
    const high = Math.max(0.04, rise * (1 + breath + this.squash));
    this.coil.scale.set(1, high, 1);
    this.cap.position.y = HIGH * high + 6;
    this.cap.scale
      .set(1 - 0.18 * this.squash, 1, 1 - 0.18 * this.squash)
      .multiplyScalar(Math.max(0.01, rise));
    this.cap.rotation.y = calm ? 0 : world.time * 0.7;
    this.cap.material.color.set(CAPS[near % CAPS.length]!);
    (this.beads.material as THREE.MeshBasicMaterial).color.set(near === 1 ? '#fff6c8' : '#ffe14a');
    (this.rings.material as THREE.MeshBasicMaterial).color.set(CAPS[near % CAPS.length]!);

    const { place } = this;
    place.rotation.set(0, 0, 0);
    for (let i = 0; i < RINGS; i++) {
      const up = (((calm ? 0 : world.time * 0.55) + i / RINGS) % 1) as number;
      place.position.set(0, HIGH + 12 + up * 120, 0);
      place.scale.set((62 - 34 * up) * t, 18 * (1 - up) + 1, (62 - 34 * up) * t);
      place.updateMatrix();
      this.rings.setMatrixAt(i, place.matrix);
    }
    this.rings.instanceMatrix.needsUpdate = true;

    // The first stretch of the flight, with a light running along it.
    for (let i = 0; i < BEADS; i++) {
      const along = 0.03 + (i / BEADS) * 0.42;
      const run = calm ? 0.5 : (((world.time * 1.1 - i / BEADS) % 1) + 1) % 1;
      const eased = along * along * (3 - 2 * along);
      place.position.set(
        x + (to.x - x) * eased,
        floor + 45 + HOLLOW_ARC * 4 * along * (1 - along),
        y + (to.y - y) * eased,
      );
      place.scale.setScalar(
        t * (world.thrown >= 0 ? 0 : 1) * (7 + 8 * (1 - run) ** 4) * (1 - i / BEADS / 1.6),
      );
      place.updateMatrix();
      this.beads.setMatrixAt(i, place.matrix);
    }
    this.beads.instanceMatrix.needsUpdate = true;
  }
}
/** How high a spring throws you: the hero's own arc. */
export const HOLLOW_ARC = 300;
