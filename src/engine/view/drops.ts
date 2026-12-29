// The spilled drops of colour: fat glossy beads that hover and nod, and leap to you when you come by.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import { patchShader } from '../../shaders/index.ts';
import { heightAt, tintAt } from '../model/index.ts';
import { awake } from './materials.ts';
import type { Frame, Part } from './part.ts';

const MOST = 176;
const R = 18;
/** Seconds a taken one needs to reach you. */
const LEAP = 0.24;

/**
 * Always one pure colour: halfway between two they turn to mud. What is shot at you is a round orange ball, so these are
 * lemon and rose where the ground is gold and red, and pointed.
 */
const COLORS = ['#ff4f86', '#ffd21c', '#2fd06c', '#2f9cff', '#b45cff'].map((color) => new THREE.Color(color));

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0);

export class Drops implements Part {
  private readonly beads: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedMesh;
  private readonly place = new THREE.Object3D();
  /** How many already have their colour. More come when a hollow is cleared. */
  private tinted = 0;
  /** Where each lay when its floor was last worked out, and how high that is: x, y, height. */
  private readonly floors = new Float64Array(MOST * 3).fill(NaN);
  /** Those that are put away already. */
  private readonly isGone = new Uint8Array(MOST);

  constructor(scene: THREE.Scene) {
    // A bead drawn up to a soft point.
    const outline = Array.from({ length: 13 }, (_, i) => {
      const angle = (i / 12) * Math.PI;
      const up = -Math.cos(angle);
      const tip = Math.max(0, up);
      return new THREE.Vector2(Math.sin(angle) * R * (1.06 - 0.17 * tip * tip), up * R * 0.9 + tip ** 6 * 9);
    });
    const bead = patchShader(awake('#ffffff'), {
      name: 'white-drop',
      fragment: {
        after: {
          lights_fragment_end: `
  // Light from the far side gathers low in the bead, as in a boiled sweet.
  float through = pow(clamp(1. - dot(geometryNormal, geometryViewDir) * .8, 0., 1.), 1.4);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (.34 + .5 * through);`,
        },
      },
    });
    bead.normalMap = bead.roughnessMap = null;
    bead.clearcoat = 0.35;
    this.beads = new THREE.InstancedMesh(new THREE.LatheGeometry(outline, 16), bead, MOST);
    this.beads.castShadow = true;
    // The light it throws on the pale floor.
    const pool = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    this.glows = new THREE.InstancedMesh(
      pool,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `
varying vec2 vAt;
varying vec3 vTint;
void main() {
  vAt = position.xz;
  vTint = instanceColor;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.);
}`,
        fragmentShader: `
varying vec2 vAt;
varying vec3 vTint;
void main() {
  float away = length(vAt);
  float ring = smoothstep(.62, .78, away) * (1. - smoothstep(.84, 1., away));
  // A pale ring, never a red one: red rings on the floor mean danger.
  gl_FragColor = vec4(mix(vTint, vec3(1.), ring * .55), .55 * pow(1. - min(away, 1.), 1.2) + .34 * ring);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
      }),
      MOST,
    );
    for (const mesh of [this.beads, this.glows]) {
      // Before the first drawing, or the shader is made without colours.
      for (let i = 0; i < MOST; i++) mesh.setColorAt(i, COLORS[0]!);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
  }

  update({ world, time, focus, calm }: Frame): void {
    const { drops, top } = world;
    const count = Math.min(MOST, world.phase === 'title' ? 0 : drops.length);
    this.beads.count = this.glows.count = count;
    if (!count) return;
    const { place } = this;
    for (let i = 0; i < count; i++) {
      const drop = drops[i]!;
      if (i >= this.tinted) {
        const tint = COLORS[Math.round(tintAt(drop.x, drop.y))]!;
        this.beads.setColorAt(i, tint);
        this.glows.setColorAt(i, tint);
      }
      const since = drop.takenAt < 0 ? 0 : (world.time - drop.takenAt) / LEAP;
      const isHere = since < 1 && Math.abs(drop.y - focus.y) < 2600 && world.boss.mood !== 'freed';
      // Taken, or far up the land: put away once, and then left alone.
      if (!isHere) {
        if (this.isGone[i]) continue;
        this.isGone[i] = 1;
        for (const mesh of [this.beads, this.glows]) mesh.setMatrixAt(i, NOWHERE);
        continue;
      }
      this.isGone[i] = 0;
      // A wave of nods runs along each trail and shows you which way it goes.
      const nod = calm ? 0 : Math.max(0, Math.sin(time * 3.2 - i * 0.62)) ** 3;
      const size = 1 - 0.75 * since * since;
      const [x, y] = [drop.x + (top.x - drop.x) * since * since, drop.y + (top.y - drop.y) * since * since];
      const floor = this.floorAt(i, x, y);
      place.position.set(x, floor + 23 + 13 * nod + 46 * Math.sin(Math.PI * clamp(since, 0, 1)), y);
      place.rotation.set(0.3 * Math.sin(time * 1.7 + i * 0.9), 0, 0.3 * Math.cos(time * 1.4 + i * 0.9));
      // It wobbles as a drop does: round, then long, then flat.
      const squash = 1 + 0.1 * nod + (calm ? 0 : 0.055 * Math.sin(time * 6.5 + i * 1.7));
      place.scale.set(size / squash, size * squash, size / squash);
      place.updateMatrix();
      this.beads.setMatrixAt(i, place.matrix);
      place.position.set(x, floor + 2.5, y);
      place.rotation.set(0, 0, 0);
      const wide = since > 0 ? 34 + 60 * since : 34 - 5 * nod;
      place.scale.set(wide, 1, wide);
      place.updateMatrix();
      this.glows.setMatrixAt(i, place.matrix);
    }
    this.beads.instanceMatrix.needsUpdate = this.glows.instanceMatrix.needsUpdate = true;
    if (this.tinted !== count)
      this.beads.instanceColor!.needsUpdate = this.glows.instanceColor!.needsUpdate = true;
    this.tinted = count;
  }

  /** Drops lie still, but for those a charm draws in. */
  private floorAt(i: number, x: number, y: number): number {
    const { floors } = this;
    const at = i * 3;
    if (floors[at] !== x || floors[at + 1] !== y) floors.set([x, y, heightAt(x, y)], at);
    return floors[at + 2]!;
  }
}
