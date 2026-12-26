// The Wheelhouse's own thieves. A spout is a teapot with a temper: its lid rattles before it pours, and flies off when its
// wheel has been whirled. A clinger is a limpet with a worried face, holding on with everything it has.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { Foe } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, Stock, TIME, awake, porcelain, tintColor } from '../../../engine/view/index.ts';
import type { Works } from '../sim/index.ts';
import { SPOUT, isOn } from '../sim/index.ts';
import { DISC } from './discs.ts';

interface Shown {
  group: THREE.Group;
  lid?: THREE.Object3D;
  mark?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  eyes: THREE.Object3D[];
  fingers: THREE.Object3D[];
  life: number;
  jolt: number;
}

export class WheelThieves implements Part {
  private readonly scene: THREE.Scene;
  private readonly works: Works;
  private readonly shown = new Map<number, Shown>();
  private readonly stock = new Stock();
  private readonly shell = porcelain('#fff4e6');
  private readonly ink = awake(INK);
  private readonly white = awake('#fffaf0');

  constructor(scene: THREE.Scene, works: Works) {
    this.scene = scene;
    this.works = works;
  }

  *rehearse(): Iterable<THREE.Object3D> {
    const { group, mark } = this.teapot(new THREE.Color());
    yield group;
    if (mark) yield mark;
    yield this.limpet(new THREE.Color()).group;
  }

  update({ world, dt, time, focus }: Frame): void {
    const live = new Set<number>();
    for (const foe of world.foes) {
      if (foe.kind !== 'spout' && foe.kind !== 'clinger') continue;
      live.add(foe.id);
      let shown = this.shown.get(foe.id);
      const isNear = Math.hypot(foe.x - focus.x, foe.y - focus.y) < 1700;
      if (!isNear) {
        if (shown) shown.group.visible = false;
        if (shown?.mark) shown.mark.visible = false;
        continue;
      }
      if (!shown) {
        const tint = tintColor(foe.home.x, foe.home.y);
        shown = foe.kind === 'spout' ? this.teapot(tint) : this.limpet(tint);
        this.shown.set(foe.id, shown);
        this.scene.add(shown.group);
        if (shown.mark) this.scene.add(shown.mark);
      }
      this.pose(shown, foe, time, dt);
    }
    for (const [id, { group, mark }] of this.shown) {
      if (live.has(id)) continue;
      this.scene.remove(group);
      if (mark) this.scene.remove(mark);
      this.shown.delete(id);
    }
  }

  private pose(shown: Shown, foe: Foe, time: number, dt: number): void {
    const { group, lid, mark, eyes, fingers } = shown;
    if (foe.life < shown.life) shown.jolt = 1;
    shown.life = foe.life;
    shown.jolt *= Math.exp(-8 * dt);
    const on = this.works.wheels.some((wheel) => isOn(wheel, foe.x, foe.y));
    const isDizzy = foe.mood === 'dizzy';
    const rise = foe.mood === 'rising' ? clamp(foe.since / 0.7, 0, 1) : 1;
    const out = foe.mood === 'rising' ? -90 * Math.exp(-6 * rise) * Math.cos(8 * rise) : 0;
    group.visible = true;
    group.position.set(foe.x, (on ? DISC : 2) + out, foe.y);
    group.rotation.set(isDizzy ? 0.2 * Math.sin(time * 9) : 0, -foe.angle, 0, 'YXZ');
    const squash = 0.2 * shown.jolt * Math.cos(shown.jolt * 9);
    if (lid && mark) {
      const wind = foe.mood === 'warning' ? clamp(foe.since / SPOUT.warn, 0, 1) : 0;
      const isPouring = foe.mood === 'charging';
      const swell = 0.12 * wind + (isPouring ? 0.05 * Math.sin(time * 50) : 0);
      group.scale.set(1 + swell + squash, 1 + swell - squash, 1 + swell + squash);
      // Popped off, the lid spins in the air above it and comes back down at the last moment.
      const up = isDizzy ? 78 * Math.sin(Math.PI * clamp(foe.since / SPOUT.popped, 0, 1)) ** 0.6 : 0;
      const rattle = (wind + (isPouring ? 1 : 0)) * 4 * Math.abs(Math.sin(time * 38));
      lid.position.y = 56 + rattle + up;
      lid.rotation.set(up ? 0.5 * Math.sin(time * 7) : rattle * 0.03, time * (up ? 11 : 0), rattle * 0.03);
      mark.visible = wind > 0 || isPouring;
      if (mark.visible) {
        const { uFrom, uTo, uFill, uLock } = mark.material.uniforms;
        const way = (this.works.wheels.find((wheel) => isOn(wheel, foe.x, foe.y))?.speed ?? 1) < 0 ? -1 : 1;
        const left = isPouring ? SPOUT.pours - foe.since : SPOUT.pours;
        mark.position.set(foe.x, 17, foe.y);
        uFrom!.value = foe.angle;
        uTo!.value = way * SPOUT.turns * left;
        uFill!.value = isPouring ? 1 : wind;
        uLock!.value = isPouring ? 1 : 0;
      }
    } else {
      const grip = 1 + 0.05 * Math.sin(time * 6 + foe.id);
      group.scale.set(grip + squash, (isDizzy ? 1.5 : 1 / grip) - squash, grip + squash);
      fingers.forEach((finger, i) => (finger.rotation.y = 0.12 * Math.sin(time * 9 + i * 2)));
    }
    for (const eye of eyes) {
      const blink = Math.sin(time * 1.4 + foe.id) > 0.97 ? 0.15 : 1;
      eye.scale.y = isDizzy ? 1.25 : blink;
      eye.children[0]!.position.set(
        7,
        isDizzy ? 3 * Math.sin(time * 12) : 1,
        isDizzy ? 3 * Math.cos(time * 12) : 0,
      );
    }
  }

  private eye(x: number, y: number, z: number, r: number): THREE.Mesh {
    const ball = new THREE.Mesh(
      this.stock.shape(`eye${r}`, () => new THREE.SphereGeometry(r, 18, 14)),
      this.white,
    );
    ball.position.set(x, y, z);
    const dark = new THREE.Mesh(
      this.stock.shape(`dark${r}`, () => new THREE.SphereGeometry(r * 0.56, 14, 12)),
      this.ink,
    );
    ball.add(dark);
    return ball;
  }

  private teapot(tint: THREE.Color): Shown {
    const group = new THREE.Group();
    const glaze = awake(tint);
    const body = new THREE.Mesh(
      this.stock.shape(
        '3',
        () =>
          new THREE.LatheGeometry(
            new THREE.SplineCurve(
              [
                [0.1, 0],
                [22, 0],
                [26, 4],
                [38, 20],
                [39, 34],
                [30, 48],
                [21, 54],
                [20, 57],
              ].map(([x, y]) => new THREE.Vector2(x, y)),
            ).getPoints(28),
            40,
          ),
      ),
      this.shell,
    );
    // A band of what it has stolen round its belly.
    const band = new THREE.Mesh(
      this.stock.shape('4', () => new THREE.TorusGeometry(38.4, 5, 12, 44).rotateX(Math.PI / 2)),
      glaze,
    );
    band.position.y = 25;
    const nose = new THREE.Mesh(
      this.stock.shape(
        '5',
        () =>
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(
              [
                [30, 20, 0],
                [46, 22, 0],
                [54, 36, 0],
                [66, 44, 0],
              ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
            ),
            18,
            9,
            14,
          ),
      ),
      this.shell,
    );
    const lip = new THREE.Mesh(
      this.stock.shape('6', () => new THREE.TorusGeometry(9.4, 3.4, 10, 22)),
      glaze,
    );
    lip.position.set(66, 44, 0);
    lip.rotation.set(0, Math.PI / 2, 0.55, 'YXZ');
    const handle = new THREE.Mesh(
      this.stock.shape('7', () => new THREE.TorusGeometry(17, 5.2, 12, 26, Math.PI * 1.15)),
      glaze,
    );
    handle.position.set(-38, 29, 0);
    handle.rotation.z = Math.PI / 2 - 0.2;
    const lid = new THREE.Group();
    const cap = new THREE.Mesh(
      this.stock.shape(
        '8',
        () =>
          new THREE.LatheGeometry(
            [
              [24, -3],
              [25, 0],
              [18, 7],
              [6, 11],
              [5, 13],
              [9, 18],
              [7, 23],
              [0.1, 25],
            ].map(([x, y]) => new THREE.Vector2(x, y)),
            32,
          ),
      ),
      glaze,
    );
    lid.add(cap);
    const eyes = [-1, 1].map((side) => this.eye(28, 46, side * 15, 10.5));
    group.add(body, band, nose, lip, handle, lid, ...eyes);
    group.traverse((part) => (part.castShadow = true));
    this.stock.fuse('teapot', group, [lid, ...eyes]);
    const mark = new THREE.Mesh(
      this.stock.shape('9', () => new THREE.PlaneGeometry(1, 1, 40, 1)),
      sweepStuff(),
    );
    mark.frustumCulled = mark.visible = false;
    mark.renderOrder = 2;
    return { group, lid, mark, eyes, fingers: [], life: 99, jolt: 0 };
  }

  private limpet(tint: THREE.Color): Shown {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.stock.shape('limpet', limpetShape), this.shell);
    const glaze = awake(tint);
    const crown = new THREE.Mesh(
      this.stock.shape('11', () => new THREE.SphereGeometry(9, 20, 14)),
      glaze,
    );
    crown.position.y = 38;
    crown.scale.y = 0.6;
    const fingers = Array.from({ length: 6 }, (_, i) => {
      const arm = new THREE.Group();
      const finger = new THREE.Mesh(
        this.stock.shape('12', () => new THREE.SphereGeometry(9, 16, 12)),
        glaze,
      );
      const angle = ((i + 0.5) / 6) * TAU;
      finger.scale.set(1.7, 0.62, 0.95);
      finger.position.x = 37;
      arm.rotation.y = -angle;
      arm.add(finger);
      const hold = new THREE.Group();
      hold.add(arm);
      return hold;
    });
    const eyes = [-1, 1].map((side) => this.eye(22, 21, side * 11, 8.5));
    group.add(body, crown, ...fingers, ...eyes);
    group.traverse((part) => (part.castShadow = true));
    this.stock.fuse('limpet', group, [...fingers, ...eyes]);
    return { group, eyes, fingers, life: 99, jolt: 0 };
  }
}

function limpetShape(): THREE.BufferGeometry {
  const shape = new THREE.LatheGeometry(
    new THREE.SplineCurve(
      [
        [33, 0],
        [34, 5],
        [27, 15],
        [17, 29],
        [8, 37],
        [0.1, 39],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    ).getPoints(22),
    36,
  );
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    const rib = 1 + 0.06 * Math.cos(Math.atan2(z, x) * 11);
    at.setXYZ(i, x * rib, at.getY(i), z * rib);
  }
  shape.computeVertexNormals();
  return shape;
}

/** The piece of ground it will sweep, filling the way it will go. */
function sweepStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFrom: { value: 0 },
      uTo: { value: 1 },
      uFill: { value: 0 },
      uLock: { value: 0 },
      uTime: TIME,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
uniform float uFrom, uTo;
varying vec2 vAt;
void main() {
  vAt = uv;
  float angle = uFrom + uv.x * uTo;
  float r = mix(58., 330., uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(angle) * r, 0., sin(angle) * r, 1.);
}`,
    fragmentShader: `
uniform float uFill, uLock, uTime;
varying vec2 vAt;
void main() {
  float r = mix(58., 330., vAt.y);
  float filled = 1. - smoothstep(uFill - .02, uFill, vAt.x);
  float rim = smoothstep(.93, .95, vAt.y);
  // Chevrons that run the way it will turn.
  float run = fract(vAt.x * 7. - uTime * 1.3 + abs(vAt.y - .5) * .7);
  float arrow = smoothstep(.0, .06, run) * (1. - smoothstep(.38, .44, run)) * smoothstep(.3, .4, vAt.y) * (1. - smoothstep(.8, .9, vAt.y));
  float alpha = max(max(.14, filled * .34), max(rim * .9, arrow * mix(.55, .85, filled)));
  alpha *= smoothstep(.0, .12, vAt.y);
  vec3 col = mix(vec3(1., .39, .08), vec3(1., .9, .72), arrow * .35 + rim * .3);
  gl_FragColor = vec4(col, alpha * mix(1., .55, uLock));
  #include <colorspace_fragment>
}`,
  });
}
