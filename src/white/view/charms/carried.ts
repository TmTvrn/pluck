// What you carry, for all to see: your charms ride round above you like a mobile over a cradle. When one does its thing it
// jumps. And what they do to the world: silk, a cutting ring, a golden seventh blade, ice, and the string of the yo-yo.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import type { Top } from '../../model/index.ts';
import { heightAt } from '../../model/index.ts';
import { CHARM, paceOf } from '../../sim/index.ts';
import { bladeGeometry } from '../hero.ts';
import { TIME, awake, glow } from '../materials.ts';
import type { Frame, Part } from '../part.ts';
import { charmToy } from './models.ts';

const MOST_SILK = 260;
const MOST_ICE = 16;
const MOST_STRINGS = 8;

export class Carried implements Part {
  private readonly scene: THREE.Scene;
  private readonly toys = new Map<string, { mesh: THREE.Mesh; jump: number; age: number }>();
  private readonly ring = new THREE.Vector2();
  private readonly silk = silk();
  private readonly saw: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly seventh: THREE.Mesh;
  private grown = 0;
  private readonly ice: THREE.InstancedMesh;
  private readonly strings: THREE.InstancedMesh;
  private readonly hush: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly put = new THREE.Object3D();
  private sawing = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.saw = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), sawMaterial());
    this.seventh = new THREE.Mesh(bladeGeometry(), [awake('#ffb51c'), glow('#fff0a8', 1.5)]);
    this.ice = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshPhysicalMaterial({
        color: '#bfe6ff',
        emissive: '#4fb0ff',
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.55,
        roughness: 0.08,
        clearcoat: 1,
        flatShading: true,
        depthWrite: false,
      }),
      MOST_ICE,
    );
    this.strings = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(1.5, 1.5, 1, 6).rotateZ(Math.PI / 2).translate(0.5, 0, 0),
      new THREE.MeshBasicMaterial({ color: '#fff3dc' }),
      MOST_STRINGS,
    );
    this.hush = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1, 96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffb51c', transparent: true, depthWrite: false }),
    );
    for (const mesh of [this.ice, this.strings, this.silk.mesh]) mesh.frustumCulled = false;
    for (const mesh of [this.saw, this.seventh, this.ice, this.strings, this.hush, this.silk.mesh])
      mesh.visible = false;
    this.ring.set(0, 0);
    scene.add(this.saw, this.seventh, this.ice, this.strings, this.hush, this.silk.mesh);
  }

  update(frame: Frame): void {
    const { world, events, dt, time } = frame;
    for (const { type, charm, n } of events) {
      const toy = charm && this.toys.get(charm);
      if (toy && type !== 'charm') toy.jump = Math.max(toy.jump, charm === 'pinwheel' ? 0.4 : 1);
      if (type === 'seventh' && n) this.grown = 0;
    }
    this.mobile(frame);
    this.showSilk(frame);
    this.showIce(frame);
    this.showStrings(frame);
    const { top, toys } = world;
    const isUp = top.down < 0 && world.thrown < 0;

    const isSawing = isUp && top.held > 0 && world.charms.includes('carousel');
    this.sawing += ((isSawing ? 1 : 0) - this.sawing) * (1 - Math.exp(-14 * dt));
    this.saw.visible = this.sawing > 0.02;
    this.saw.position.set(top.x, 24, top.y);
    this.saw.scale.setScalar(0.7 + 0.3 * this.sawing);
    this.saw.material.uniforms.uShow!.value = this.sawing * (0.6 + 0.05 * top.held);

    this.seventh.visible = toys.hasSeventh && top.down < 0;
    if (this.seventh.visible) {
      this.grown = Math.min(1, this.grown + dt * 2.4);
      const t = this.grown;
      const pop = 1 - Math.exp(-6 * t) * Math.cos(11 * t);
      const high = world.thrown >= 0 ? 30 + 300 * arcOf(world.thrown / world.flight.lasts) : 33;
      this.seventh.position.set(top.x, high, top.y);
      this.seventh.rotation.y = -top.turn * 0.6;
      this.seventh.scale.setScalar(1.36 * pop);
    }

    // The breath the world holds: one clear golden ring that stands still round you.
    const breath = toys.breath / CHARM.hourglass.lasts;
    this.hush.visible = breath > 0;
    this.hush.position.set(top.x, 10, top.y);
    this.hush.scale.setScalar(250 + 60 * breath + (frame.calm ? 0 : 3 * Math.sin(time * 30)));
    this.hush.material.opacity = 0.75 * Math.min(1, breath * 3);
  }

  /** A ring of toys above the jewel. */
  private mobile({ world, dt, time, calm }: Frame): void {
    const { top, charms } = world;
    for (const [id, { mesh }] of this.toys)
      if (!charms.includes(id)) {
        this.scene.remove(mesh);
        this.toys.delete(id);
      }
    const flying = world.thrown >= 0;
    const isShown = world.phase === 'play' && top.down < 0 && !flying;
    const wide = charms.length < 2 ? 0 : 20 + 4.4 * charms.length;
    charms.forEach((id, i) => {
      let toy = this.toys.get(id);
      if (!toy) {
        toy = { mesh: charmToy(id), jump: 0, age: this.toys.size === charms.length - 1 ? -0.4 : 1 };
        this.toys.set(id, toy);
        this.scene.add(toy.mesh);
      }
      const { mesh } = toy;
      toy.age += dt;
      toy.jump *= Math.exp(-6 * dt);
      mesh.visible = isShown && toy.age > 0;
      if (!mesh.visible) return;
      const angle = (i / charms.length) * Math.PI * 2 + (calm ? 0 : time * 0.9);
      const lag = calm ? 0 : 0.022;
      const arrive = 1 + 0.8 * Math.exp(-toy.age * 6);
      mesh.position.set(
        top.x + Math.cos(angle) * wide - top.vx * lag,
        82 + 2.5 * Math.sin(time * 3 + i * 1.7) + 20 * toy.jump,
        top.y + Math.sin(angle) * wide * 0.9 - top.vy * lag,
      );
      mesh.rotation.set(0, Math.sin(time * 1.6 + i) * 0.5 + toy.jump * 5, 0);
      mesh.scale.setScalar(0.54 * arrive * (1 + 0.75 * toy.jump));
    });
  }

  private showSilk({ world }: Frame): void {
    const { mesh, xyz, fade } = this.silk;
    const { ribbon } = world.toys;
    mesh.visible = ribbon.length > 1;
    if (!mesh.visible) return;
    const half = CHARM.ribbon.wide * 0.62;
    const count = Math.min(MOST_SILK, ribbon.length);
    let run = 0;
    for (let i = 0; i < count; i++) {
      const at = ribbon[ribbon.length - count + i]!;
      const next = ribbon[ribbon.length - count + i + 1];
      const before = ribbon[ribbon.length - count + i - 1];
      const joins = (to?: { x: number; y: number }): boolean =>
        !!to && Math.hypot(to.x - at.x, to.y - at.y) < 90;
      const [a, b] = [joins(before) ? before! : at, joins(next) ? next! : at];
      const [dx, dy] = [b.x - a.x, b.y - a.y];
      const long = Math.hypot(dx, dy) || 1;
      if (!joins(before)) run = 0;
      run += 1;
      const [nx, ny] = [(-dy / long) * half, (dx / long) * half];
      const y = heightAt(at.x, at.y) + 7;
      xyz.setXYZ(i * 2, at.x + nx, y, at.y + ny);
      xyz.setXYZ(i * 2 + 1, at.x - nx, y, at.y - ny);
      // Both ends of every length run out to nothing.
      const end = joins(before) && joins(next) ? 1 : 0;
      const light = end * Math.min(1, at.age * 8) * clamp((CHARM.ribbon.lasts - at.age) * 1.6, 0, 1);
      fade.setXYZ(i * 2, 0, light, run);
      fade.setXYZ(i * 2 + 1, 1, light, run);
    }
    mesh.geometry.setDrawRange(0, (count - 1) * 6);
    xyz.needsUpdate = fade.needsUpdate = true;
  }

  private showIce({ world, time }: Frame): void {
    const { ice, put } = this;
    let count = 0;
    const block = (x: number, y: number, r: number, left: number): void => {
      if (count >= MOST_ICE) return;
      // It trembles just before it lets go.
      const tremble = left < 0.35 ? Math.sin(time * 70) * 2.4 : 0;
      put.position.set(x + tremble, r * 0.62, y);
      put.rotation.set(0.3, x * 0.7, 0.2);
      put.scale.set(r * 1.42, r * 1.5, r * 1.42).multiplyScalar(Math.min(1, left * 9));
      put.updateMatrix();
      ice.setMatrixAt(count++, put.matrix);
    };
    for (const { frozen = 0, life, x, y, r } of world.foes)
      if (frozen > 0 && life > 0) block(x, y, r, frozen);
    const { boss, toys } = world;
    if (toys.chill > 0) block(boss.x, boss.y, boss.r, toys.chill);
    ice.count = count;
    ice.visible = count > 0;
    ice.instanceMatrix.needsUpdate = true;
  }

  private showStrings({ world }: Frame): void {
    const { strings, put } = this;
    let count = 0;
    if (world.charms.includes('yoyo'))
      for (const shot of world.shots) {
        if (shot.kind !== 'thrown' || shot.isChild || count >= MOST_STRINGS) continue;
        stretch(put, world.top, shot);
        strings.setMatrixAt(count++, put.matrix);
      }
    strings.count = count;
    strings.visible = count > 0;
    strings.instanceMatrix.needsUpdate = true;
  }
}

/** Whether everybody else is standing still for you: words and the frame of the picture may want to know. */
export const isHushed = (frame: Frame): boolean => paceOf(frame.world) < 0.5;

const arcOf = (share: number): number => 4 * clamp(share, 0, 1) * (1 - clamp(share, 0, 1));

function stretch(put: THREE.Object3D, top: Top, to: { x: number; y: number }): void {
  const [dx, dy] = [to.x - top.x, to.y - top.y];
  put.position.set(top.x, 30, top.y);
  put.rotation.set(0, -Math.atan2(dy, dx), 0);
  put.scale.set(Math.hypot(dx, dy), 1, 1);
  put.updateMatrix();
}

/** A strip that follows the ribbon: satin, with a bright hem and a shimmer that runs along it. */
function silk() {
  const geometry = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(MOST_SILK * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const fade = new THREE.BufferAttribute(new Float32Array(MOST_SILK * 6), 3).setUsage(THREE.DynamicDrawUsage);
  const indices: number[] = [];
  for (let i = 0; i < MOST_SILK - 1; i++) {
    const k = i * 2;
    indices.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
  }
  geometry.setAttribute('position', xyz);
  geometry.setAttribute('fade', fade);
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME },
    vertexShader: `
attribute vec3 fade;
varying vec3 vFade;
void main() {
  vFade = fade;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float uTime;
varying vec3 vFade;
void main() {
  float across = abs(vFade.x - 0.5) * 2.0;
  float hem = smoothstep(0.76, 0.84, across) * (1.0 - smoothstep(0.93, 1.0, across));
  float sheen = 0.5 + 0.5 * sin(vFade.z * 0.55 - uTime * 7.0 + across * 1.6);
  float fold = 0.5 + 0.5 * sin(vFade.x * 9.0 + sin(vFade.z * 0.22) * 2.0);
  vec3 color = mix(vec3(0.85, 0.12, 0.5), vec3(1.0, 0.45, 0.76), fold * 0.7 + sheen * 0.3);
  color = mix(color, vec3(1.0, 0.93, 0.97), max(hem, pow(sheen, 6.0) * 0.55));
  float alpha = (0.8 + 0.2 * hem) * (1.0 - smoothstep(0.95, 1.0, across)) * vFade.y;
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'silk ribbon';
  return { mesh, xyz, fade };
}

/** Bright crescents chasing each other round the shots you hold. */
function sawMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uShow: { value: 0 } },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float uTime, uShow;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float round = atan(vAt.y, vAt.x) / 6.2831853;
  float blade = fract(round * 5.0 - uTime * 3.4);
  float outer = 92.0 - 24.0 * (1.0 - blade);
  float inner = 62.0;
  float on = smoothstep(inner - 3.0, inner + 2.0, r) * (1.0 - smoothstep(outer - 2.0, outer + 1.0, r));
  float edge = smoothstep(outer - 7.0, outer - 2.0, r) * on;
  vec3 color = mix(vec3(0.95, 0.16, 0.05), vec3(1.0, 0.97, 0.86), step(0.5, fract(blade * 2.0)));
  color = mix(color, vec3(0.23, 0.14, 0.31), edge);
  gl_FragColor = vec4(color, on * (0.2 + 0.8 * blade) * uShow);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
