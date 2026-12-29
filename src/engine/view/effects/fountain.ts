// All the colour a hollow had stored up: when it is yours it shoots out of the middle in two gulps, a rainbow of fat wet
// blobs that rain down over the whole bowl. And when a spring throws you, five stripes of paint follow you over the hills.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { Vec } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { TINTS, heightAt } from '../../model/index.ts';
import { TINT_COLORS, awake } from '../materials.ts';
import type { Frame, Part } from '../part.ts';

const BLOBS = 130;
const FALL = 1250;
/** Seconds a blob lies flat before it is gone. */
const SPLAT = 0.35;
/** How many places of the way back the stripes remember, and how wide they are together. */
const LONG = 40;
const WIDE = 82;
const STRIDE = 20;

interface Blob {
  /** Seconds since it left the ground. Below 0 it is still to come, and Infinity is none. */
  age: number;
  /** When it landed, or -1. */
  landed: number;
  size: number;
  at: THREE.Vector3;
  speed: THREE.Vector3;
}

const RAINBOW = TINTS.map((tint) => new THREE.Color(TINT_COLORS[tint]));

/** A drop with its tail behind it, flying towards +y. */
function dropGeometry(): THREE.BufferGeometry {
  const profile = [new THREE.Vector2(0.001, -1.7)];
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    profile.push(new THREE.Vector2(Math.sin(Math.PI * t ** 1.7) * 0.86 + 0.001, -1.7 + 2.5 * t));
  }
  return new THREE.LatheGeometry(profile, 12);
}

/** Never dull, whichever side the light is on. */
const wet = (): THREE.MeshPhysicalMaterial =>
  patchShader(awake('#ffffff'), {
    name: 'white-fountain',
    fragment: {
      after: { lights_fragment_end: '  reflectedLight.indirectDiffuse += diffuseColor.rgb * 0.45;' },
    },
  });

export class Fountain implements Part {
  private readonly blobs: Blob[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly ribbon: THREE.Mesh;
  private readonly fade = { value: 0 };
  /** Where you were, newest first. */
  private readonly way: THREE.Vector3[] = [];
  private readonly place = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly along = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(dropGeometry(), wet(), BLOBS);
    for (let i = 0; i < BLOBS; i++) {
      this.blobs.push({
        age: Infinity,
        landed: -1,
        size: 0,
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
      });
      this.mesh.setColorAt(i, RAINBOW[i % 5]!);
    }
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = this.mesh.visible = false;
    this.ribbon = this.makeRibbon();
    scene.add(this.mesh, this.ribbon);
  }

  update({ world, events, dt, calm }: Frame): void {
    for (const { type, x, y, size = 400 } of events) if (type === 'hollow') this.erupt(x, y, size, calm);
    let isBusy = false;
    this.blobs.forEach((blob, i) => {
      if (blob.age === Infinity) return;
      isBusy = true;
      this.move(blob, dt);
      this.mesh.setMatrixAt(i, this.place);
    });
    this.mesh.visible = isBusy;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.trail(
      world.thrown >= 0 && world.flight.lasts < 2.5,
      world.top,
      world.thrown / world.flight.lasts,
      dt,
    );
  }

  private erupt(x: number, y: number, r: number, calm: boolean): void {
    const many = calm ? BLOBS / 2 : BLOBS;
    for (let i = 0; i < many; i++) {
      const blob = this.blobs[i]!;
      // A tall jet, then a wide crown; each colour keeps to its own side, so that it comes down as a rainbow.
      const isCrown = i % 5 > 1 || i > many * 0.6;
      const angle = ((i % 5) + Math.random() * 0.9) * (TAU / 5) + (isCrown ? 0.6 : 0);
      const lasts = isCrown ? 0.7 + 0.45 * Math.random() : 1 + 0.35 * Math.random();
      const out = (r * (isCrown ? 0.45 + 0.55 * Math.random() : 0.06 + 0.24 * Math.random())) / lasts;
      Object.assign(blob, {
        age: -(isCrown ? 0.22 : 0) - 0.4 * Math.random(),
        landed: -1,
        size: 9 + 13 * Math.random() ** 2,
      });
      blob.at.set(x, heightAt(x, y) + 10, y);
      blob.speed.set(Math.cos(angle) * out, (FALL * lasts) / 2, Math.sin(angle) * out);
    }
  }

  /** On its way by one frame: long as it flies, flat where it lands. */
  private move(blob: Blob, dt: number): void {
    const { at, speed, size } = blob;
    blob.age += dt;
    if (blob.age < 0) {
      this.place.makeScale(0, 0, 0);
      return;
    }
    if (blob.landed >= 0) {
      const t = (blob.age - blob.landed) / SPLAT;
      if (t >= 1) {
        blob.age = Infinity;
        this.place.makeScale(0, 0, 0);
        return;
      }
      const wide = size * (1.2 + 1.5 * Math.sqrt(t)) * (t > 0.6 ? (1 - t) / 0.4 : 1);
      this.place.compose(at, this.turn.identity(), this.size.set(wide, size * 0.28 * (1 - t), wide));
      return;
    }
    speed.y -= FALL * dt;
    at.addScaledVector(speed, dt);
    const floor = heightAt(at.x, at.z);
    if (at.y < floor && speed.y < 0) {
      at.y = floor + 1;
      blob.landed = blob.age;
    }
    const pace = speed.length();
    const long = 1 + clamp(pace / 900, 0, 1.1);
    this.turn.setFromUnitVectors(this.up, this.along.copy(speed).divideScalar(pace || 1));
    const born = clamp(blob.age * 9, 0, 1) * size;
    this.place.compose(
      at,
      this.turn,
      this.size.set(born / Math.sqrt(long), born * long, born / Math.sqrt(long)),
    );
  }

  private makeRibbon(): THREE.Mesh {
    // Five stripes, each with its own corners, so that the colours stay clean at the seams.
    const [places, shares, colours, sides, index]: number[][] = [[], [], [], [], []];
    for (let k = 0; k < LONG; k++)
      for (let stripe = 0; stripe < 5; stripe++)
        for (const side of [0, 1]) {
          places!.push(0, 0, 0);
          shares!.push(k / (LONG - 1));
          sides!.push(side * 2 - 1);
          colours!.push(...RAINBOW[stripe]!.toArray());
          if (side || k === LONG - 1) continue;
          const a = (k * 5 + stripe) * 2;
          index!.push(a, a + 10, a + 1, a + 1, a + 10, a + 11);
        }
    const geo = new THREE.BufferGeometry()
      .setAttribute('position', new THREE.Float32BufferAttribute(places!, 3))
      .setAttribute('share', new THREE.Float32BufferAttribute(shares!, 1))
      .setAttribute('side', new THREE.Float32BufferAttribute(sides!, 1))
      .setAttribute('color', new THREE.Float32BufferAttribute(colours!, 3))
      .setIndex(index!);
    const material = new THREE.ShaderMaterial({
      uniforms: { uFade: this.fade },
      vertexShader: /* glsl */ `
attribute float share;
attribute float side;
attribute vec3 color;
varying float vSide;
varying vec3 vColor;
varying float vShare;
void main() {
  vColor = color;
  vShare = share;
  vSide = side;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: /* glsl */ `
uniform float uFade;
varying vec3 vColor;
varying float vShare;
varying float vSide;
void main() {
  // Every stripe is a fat squeezed line of wet paint: round, darker where it meets the next, with the sky lying on it.
  float rise = sqrt(max(0.0, 1.0 - vSide * vSide));
  float beads = 0.5 + 0.5 * sin(vShare * 46.0 + vSide * 1.4);
  float shine = smoothstep(0.2, 0.0, abs(vSide + 0.38 + 0.1 * sin(vShare * 31.0))) * (0.35 + 0.65 * beads);
  vec3 col = vColor * (0.42 + 0.72 * rise) + vColor * vColor * 0.18 * smoothstep(0.0, 0.8, vSide);
  col = mix(col, vec3(1.0, 0.98, 0.95), 0.72 * shine);
  // It tears into drops at the end.
  float torn = smoothstep(0.62, 1.0, vShare) * (0.55 + 0.6 * abs(vSide)) - 0.35 * beads * step(0.62, vShare);
  if (torn > 0.42) discard;
  gl_FragColor = vec4(col, uFade * smoothstep(1.0, 0.8, vShare));
  #include <colorspace_fragment>
}`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = mesh.visible = false;
    return mesh;
  }

  private trail(isFlying: boolean, top: Vec, share: number, dt: number): void {
    const { way, fade, ribbon } = this;
    if (isFlying) {
      if (!fade.value) way.length = 0;
      // As high as hero.ts lifts you, and over any hill.
      const high = Math.max(20 + 1200 * share * (1 - share), heightAt(top.x, top.y) + 12);
      const here = new THREE.Vector3(top.x, high, top.y);
      // By the distance, not by the frame, so that it is as long on every screen.
      if (way.length > 1 && here.distanceTo(way[1]!) < STRIDE) way[0] = here;
      else way.unshift(here);
      way.length = Math.min(way.length, LONG);
      fade.value = Math.min(1, fade.value + dt * 6);
    } else fade.value = Math.max(0, fade.value - dt * 2.2);
    ribbon.visible = fade.value > 0 && way.length > 1;
    if (!ribbon.visible) return;
    const at = ribbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < LONG; k++) {
      const here = way[Math.min(k, way.length - 1)]!;
      const [next, last] = [way[Math.max(0, k - 1)] ?? here, way[Math.min(k + 1, way.length - 1)]!];
      const [dx, dz] = [next.x - last.x, next.z - last.z];
      const away = Math.hypot(dx, dz) || 1;
      // Narrow at your heel, and it sways a little further back.
      const wide = WIDE * clamp(k / 7, 0.25, 1);
      const sway = Math.sin(k * 0.5 + share * 14) * Math.min(9, k * 0.5);
      for (let i = 0; i < 10; i++) {
        const off = (Math.ceil(i / 2) / 5 - 0.5) * wide + sway;
        at.setXYZ(k * 10 + i, here.x - (dz / away) * off, here.y, here.z + (dx / away) * off);
      }
    }
    at.needsUpdate = true;
  }
}
