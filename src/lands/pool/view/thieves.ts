// The Moon Pool's own thieves. A clam is a stone until it opens, and then two worried eyes look out over a pearl. A jelly
// drifts about like a lamp that somebody has let go of, and the ring on the ground shows how far it tingles.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { Foe } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, Stock, TIME, awake, porcelain, tintColor } from '../../../engine/view/index.ts';
import { CLAM, JELLY } from '../sim/index.ts';

interface Shown {
  group: THREE.Group;
  upper?: THREE.Group;
  pearl?: THREE.Mesh;
  bell?: THREE.Mesh;
  arms: THREE.Mesh[];
  eyes: THREE.Mesh[];
  ring?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  gape: number;
  life: number;
  jolt: number;
}

export class PoolThieves implements Part {
  private readonly scene: THREE.Scene;
  private readonly shown = new Map<number, Shown>();
  private readonly stock = new Stock();
  private readonly white = awake('#fffaf0');
  private readonly ink = awake(INK);
  private readonly shell = shellShape();
  private readonly outside_ = porcelain('#eef3ff');

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  *rehearse(): Iterable<THREE.Object3D> {
    yield this.clam(new THREE.Color()).group;
    const { group, ring } = this.jelly(new THREE.Color());
    yield group;
    if (ring) yield ring;
  }

  update({ world, time, dt, focus }: Frame): void {
    const live = new Set<number>();
    for (const foe of world.foes) {
      if (foe.kind !== 'clam' && foe.kind !== 'jelly') continue;
      live.add(foe.id);
      let shown = this.shown.get(foe.id);
      if (Math.hypot(foe.x - focus.x, foe.y - focus.y) > 1700) {
        if (shown) shown.group.visible = false;
        if (shown?.ring) shown.ring.visible = false;
        continue;
      }
      if (!shown) {
        const tint = tintColor(foe.home.x, foe.home.y);
        shown = foe.kind === 'clam' ? this.clam(tint) : this.jelly(tint);
        this.shown.set(foe.id, shown);
        this.scene.add(shown.group);
        if (shown.ring) this.scene.add(shown.ring);
      }
      this.pose(shown, foe, time, dt);
    }
    for (const [id, { group, ring }] of this.shown) {
      if (live.has(id)) continue;
      this.scene.remove(group);
      if (ring) this.scene.remove(ring);
      this.shown.delete(id);
    }
  }

  private pose(shown: Shown, foe: Foe, time: number, dt: number): void {
    const { group, upper, pearl, bell, arms, eyes, ring } = shown;
    if (foe.life < shown.life) shown.jolt = 1;
    shown.life = foe.life;
    shown.jolt *= Math.exp(-7 * dt);
    const isDizzy = foe.mood === 'dizzy';
    const rise = foe.mood === 'rising' ? clamp(foe.since / 0.7, 0, 1) : 1;
    const from = foe.mood === 'rising' ? -90 * Math.exp(-6 * rise) * Math.cos(8 * rise) : 0;
    const squash = 0.22 * shown.jolt * Math.cos(shown.jolt * 9);
    group.visible = true;
    group.rotation.set(0, -foe.angle, 0);
    if (upper && pearl) {
      const isWarning = foe.mood === 'warning';
      const wants = foe.mood === 'charging' ? 1 : isWarning ? 0.5 + 0.12 * Math.sin(time * 46) : 0.1;
      shown.gape += (wants - shown.gape) * (1 - Math.exp(-(wants > shown.gape ? 20 : 11) * dt));
      const shiver = isWarning ? 1.6 * Math.sin(time * 60) : 0;
      group.position.set(foe.x + shiver, 5 + from + (isDizzy ? 3 : 0), foe.y);
      group.scale.set(1 + squash, 1 - squash, 1 + squash);
      upper.rotation.z = shown.gape * 0.95;
      pearl.visible = isWarning || foe.mood === 'idle';
      eyes.forEach((eye, i) => {
        eye.position.y = 15 + 25 * shown.gape;
        eye.visible = shown.gape > 0.06;
        eye.children[0]!.position.set(
          7,
          isDizzy ? 3 * Math.sin(time * 12 + i) : 0,
          isDizzy ? 3 * Math.cos(time * 12 + i) : 0,
        );
      });
      return;
    }
    if (!bell || !ring) return;
    // It swims in the air: pumps, and sinks a little.
    const pump = Math.sin(time * (foe.mood === 'warning' ? 17 : 4.2) + foe.id);
    const wind = foe.mood === 'warning' ? clamp(foe.since / JELLY.warn, 0, 1) : 0;
    const shock = foe.mood === 'charging' ? 1 : 0;
    group.position.set(foe.x, 40 + 7 * pump + from + (isDizzy ? -16 : 0) + 14 * wind, foe.y);
    if (isDizzy) group.rotation.set(0.4 * Math.sin(time * 9), -foe.angle, 0.4 * Math.cos(time * 8));
    const swell = 1 + 0.2 * wind + 0.25 * shock;
    bell.scale.set(
      (1 + 0.09 * pump + squash) * swell,
      (1 - 0.13 * pump - squash) * swell,
      (1 + 0.09 * pump + squash) * swell,
    );
    (bell.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.42 + 0.9 * wind + 1.6 * shock;
    arms.forEach((arm, i) => {
      arm.rotation.x = 0.3 * Math.sin(time * 4 + i * 1.3 + foe.id);
      arm.rotation.z = 0.3 * Math.cos(time * 3.6 + i * 1.7);
      arm.scale.y = 1 + 0.18 * Math.sin(time * 4.2 + i);
    });
    eyes.forEach((eye, i) => {
      eye.scale.y = Math.sin(time * 1.2 + foe.id) > 0.97 ? 0.15 : 1;
      eye.children[0]!.position.set(6, isDizzy ? 3 * Math.sin(time * 12 + i) : 0, 0);
    });
    ring.visible = wind > 0 || shock > 0;
    ring.position.set(foe.x, 18, foe.y);
    ring.material.uniforms.uFill!.value = shock ? 1 : wind;
    ring.material.uniforms.uShock!.value = shock ? 1 - foe.since / JELLY.lasts : 0;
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

  private clam(tint: THREE.Color): Shown {
    const group = new THREE.Group();
    const glaze = awake(tint);
    const lower = new THREE.Mesh(this.shell, this.outside_);
    lower.scale.y = -0.55;
    lower.position.y = 11;
    const flesh = new THREE.Mesh(
      this.stock.shape('3', () => new THREE.SphereGeometry(27, 24, 14)),
      glaze,
    );
    flesh.scale.y = 0.42;
    flesh.position.y = 13;
    const upper = new THREE.Group();
    const cap = new THREE.Mesh(this.shell, this.outside_);
    cap.position.x = 30;
    const band = new THREE.Mesh(
      this.stock.shape('4', () => new THREE.SphereGeometry(8, 16, 12)),
      glaze,
    );
    band.position.set(28, 27, 0);
    band.scale.y = 0.5;
    upper.add(cap, band);
    upper.position.set(-30, 13, 0);
    const pearl = new THREE.Mesh(
      this.stock.shape('5', () => new THREE.SphereGeometry(12, 22, 16)),
      awake('#fff6ff'),
    );
    pearl.position.set(12, 23, 0);
    const eyes = [-1, 1].map((side) => this.eye(17, 20, side * 12, 8.5));
    group.add(lower, flesh, upper, pearl, ...eyes);
    group.traverse((part) => (part.castShadow = true));
    this.stock.fuse('clam', group, [upper, pearl, ...eyes]);
    group.scale.setScalar(CLAM.r / 32);
    return { group, upper, pearl, arms: [], eyes, gape: 0, life: 99, jolt: 0 };
  }

  private jelly(tint: THREE.Color): Shown {
    const group = new THREE.Group();
    const stuff = awake(tint);
    stuff.transparent = true;
    stuff.opacity = 0.86;
    stuff.emissive = tint.clone();
    const bell = new THREE.Mesh(this.stock.shape('bell', bellShape), stuff);
    const cream = awake('#f2fdff');
    const arms = Array.from({ length: 6 }, (_, i) => {
      const long = 25 + 8 * (i % 2);
      const arm = new THREE.Mesh(
        this.stock.shape(`arm${long}`, () =>
          new THREE.CapsuleGeometry(3.4, long, 4, 10).translate(0, -long / 2 - 3, 0),
        ),
        cream,
      );
      const angle = (i / 6) * TAU;
      arm.position.set(Math.cos(angle) * 15, 0, Math.sin(angle) * 15);
      return arm;
    });
    const eyes = [-1, 1].map((side) => this.eye(25, 11, side * 11, 8));
    group.add(bell, ...arms, ...eyes);
    group.traverse((part) => (part.castShadow = true));
    this.stock.fuse('jelly', group, [bell, ...arms, ...eyes]);
    const ring = new THREE.Mesh(
      this.stock.shape('8', () => new THREE.CircleGeometry(JELLY.shock, 64).rotateX(-Math.PI / 2)),
      tingleStuff(),
    );
    ring.renderOrder = 2;
    ring.visible = false;
    return { group, bell, arms, eyes, ring, gape: 0, life: 99, jolt: 0 };
  }
}

function bellShape(): THREE.BufferGeometry {
  const shape = new THREE.LatheGeometry(
    new THREE.SplineCurve(
      [
        [24, -6],
        [31, -3],
        [32, 6],
        [27, 21],
        [14, 32],
        [0.1, 35],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    ).getPoints(24),
    36,
  );
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    // A scalloped hem.
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const low = clamp((8 - y) / 14, 0, 1);
    at.setY(i, y - 4 * low * Math.cos(Math.atan2(z, x) * 8));
  }
  shape.computeVertexNormals();
  return shape;
}

/** Half a scallop, with ribs that run out to a wavy edge. */
function shellShape(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(33, 56, 14, 0, TAU, 0, Math.PI / 2);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    // All ribs start at the hinge.
    const angle = Math.atan2(z, x + 36);
    const far = Math.hypot(x, z) / 33;
    const rib = Math.cos(angle * 19) * 1.7 * far;
    at.setXYZ(
      i,
      x * (1 + 0.05 * far * Math.cos(angle * 19)),
      y * 0.86 + rib,
      z * (1 + 0.05 * far * Math.cos(angle * 19)),
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

function tingleStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uFill: { value: 0 }, uShock: { value: 0 }, uTime: TIME },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xz / ${JELLY.shock.toFixed(1)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uFill, uShock, uTime;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float turn = atan(vAt.y, vAt.x);
  float rim = smoothstep(.93, .95, r) * (1. - smoothstep(.985, 1., r));
  float filled = 1. - smoothstep(uFill - .03, uFill, r);
  float front = 1. - smoothstep(0., .05, abs(r - uFill));
  float zig = abs(fract(turn * 2.546 + floor(uTime * 24.) * .37) - .5) * .25;
  float spark = (1. - smoothstep(.0, .05, abs(fract(r * 2.2 + zig) - .5))) * uShock;
  vec3 col = mix(vec3(1., .38, .12), vec3(1., .97, .8), max(front * .6, max(rim * .4, spark)));
  float alpha = max(max(.1, filled * .32), max(rim * .95, max(front * .6, spark)));
  gl_FragColor = vec4(col, max(alpha, uShock * .55));
  #include <colorspace_fragment>
}`,
  });
}
