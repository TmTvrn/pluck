// Lump itself: a heap of wet clay that would like to be a pot. It has thumb prints, a floppy brim, two stubby hands and no
// idea why everybody is so excited. Dizzy, its eyes go round. Free, it is glazed at last, and a flower stands in it.
import * as THREE from 'three';
import { TAU, clamp, shortestTurn } from '../../../math/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, TINT_COLORS, awake } from '../../../engine/view/index.ts';
import type { Lump, Works } from '../sim/index.ts';
import { LUMP, lumpsWheel } from '../sim/index.ts';
import { DISC } from './discs.ts';

const CLAY = '#ffdcbf';
const WET = '#ff8f6b';
const SIZE = 1.1;

export class LumpBody implements Part {
  private readonly lump: Lump;
  private readonly works: Works;
  private readonly whole = new THREE.Group();
  private readonly face = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly brim: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
  private readonly eyes: { ball: THREE.Mesh; dark: THREE.Mesh; lid: THREE.Mesh }[];
  private readonly mouth: THREE.Mesh;
  private readonly smile: THREE.Mesh;
  private readonly hands: THREE.Group[];
  private readonly flower = new THREE.Group();
  private readonly wave: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly raw = new THREE.Color(CLAY);
  private readonly glazed = new THREE.Color('#1fb7a6');
  private facing = Math.PI / 2;
  private squeeze = 0;
  private wobble = 0;
  private lids = 1;
  private gape = 0;
  private free = 0;

  constructor(scene: THREE.Scene, lump: Lump) {
    this.lump = lump;
    this.works = lump.works;
    this.body = new THREE.Mesh(heap(), awake(CLAY));
    this.brim = new THREE.Mesh(new THREE.TorusGeometry(46, 15, 16, 48).rotateX(Math.PI / 2), awake(WET));
    this.brim.position.y = 143;
    const [white, ink] = [awake('#fffaf0'), awake(INK)];
    const hood = awake(WET);
    this.eyes = [-1, 1].map((side) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(28, 28, 20), white);
      ball.position.set(64, 104, side * 30);
      const dark = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 16), ink);
      const glint = new THREE.Mesh(
        new THREE.SphereGeometry(3.6, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      glint.position.set(8, 6, -3);
      dark.add(glint);
      ball.add(dark);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(30, 28, 14, 0, TAU, 0, Math.PI / 2), hood);
      ball.add(lid);
      this.face.add(ball);
      return { ball, dark, lid };
    });
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), awake('#5c1630'));
    this.mouth.position.set(90, 62, 0);
    this.smile = new THREE.Mesh(new THREE.TorusGeometry(24, 4.6, 12, 32, Math.PI), ink);
    this.smile.position.set(92, 66, 0);
    this.smile.rotation.set(0, Math.PI / 2, Math.PI);
    this.hands = [-1, 1].map((side) => {
      const hand = mitten(this.body.material);
      hand.scale.z = side;
      this.whole.add(hand);
      return hand;
    });
    this.grow();
    this.face.add(this.mouth, this.smile);
    this.whole.add(this.body, this.brim, this.face, this.flower);
    this.whole.traverse((part) => (part.castShadow = part.receiveShadow = true));
    scene.add(this.whole);
    this.wave = [0, 1].map(() => {
      const mesh = new THREE.Mesh(waveGeometry(), waveStuff());
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = 3;
      scene.add(mesh);
      return mesh;
    });
  }

  update({ world, events, dt, time, calm }: Frame): void {
    const { boss, top } = world;
    const { lump, works } = this;
    const { mood, since } = lump;
    for (const { type, size = 1 } of events)
      if (type === 'boss-hit') this.squeeze = Math.max(this.squeeze, 0.35 + 0.65 * size);
      else if (type === 'boss-wound' || type === 'slam' || type === 'boss-counter') this.squeeze = 1.3;
    this.squeeze *= Math.exp(-5.5 * dt);
    const isDizzy = mood === 'dizzy' || mood === 'reeling';
    const isFree = mood === 'freed';
    this.free += ((isFree ? 1 : 0) - this.free) * (1 - Math.exp(-1.6 * dt));
    this.wobble += ((isDizzy ? 1 : 0) - this.wobble) * (1 - Math.exp(-6 * dt));

    // It turns to you slowly, like something heavy; dizzy, it goes round with its wheel.
    if (isDizzy) this.facing += lumpsWheel(works).speed * dt + 2.2 * dt * Math.max(0, 1 - since);
    else {
      const wanted = isFree ? Math.PI / 2 : boss.isLocked ? boss.gaze : Math.atan2(top.y, top.x);
      this.facing += shortestTurn(this.facing, wanted) * (1 - Math.exp(-6 * dt));
    }
    const { whole } = this;
    const jolt = this.squeeze * Math.sin(this.squeeze * 11) * (calm ? 0.4 : 1);
    const breath = 0.022 * Math.sin(time * 2);
    const wind = mood === 'winding' ? clamp(since / LUMP.warn[lump.act], 0, 1) : 0;
    const pour = mood === 'pouring' ? 1 : 0;
    // Down before it leaps, long as it goes up, flat as it lands.
    const crouch = lump.act === 'slam' ? wind * (1 - works.hop) * 0.25 : 0.1 * wind + 0.05 * pour;
    const wide = 1 + breath + crouch * 0.7 + jolt * 0.2 - works.hop * 0.14;
    const tall = 1 - breath - crouch - jolt * 0.24 + works.hop * 0.22;
    whole.scale.set(wide * SIZE, tall * SIZE, wide * SIZE);
    whole.position.y = DISC - 4 + works.hop * 190 + (isFree ? 26 * Math.abs(Math.sin(time * 3.2)) : 0);
    whole.rotation.set(0, -this.facing, 0);
    const sway = this.wobble * (calm ? 0.05 : 0.15);
    whole.rotation.x = sway * Math.sin(time * 5.2);
    whole.rotation.z = sway * Math.cos(time * 4.1) + (pour ? 0.05 * Math.sin(time * 40) : 0);
    this.brim.rotation.set(0.12 * Math.sin(time * 2.6) + jolt * 0.3, 0, 0.1 * Math.cos(time * 2.1));
    this.brim.scale.set(1 + jolt * 0.25, 1, 1 + jolt * 0.25);

    this.look(time, isDizzy, isFree, wind, dt);
    this.wring(time, isDizzy, isFree, wind);
    this.body.material.color.copy(this.raw).lerp(this.glazed, this.free);
    this.brim.material.color.set(WET).lerp(new THREE.Color('#fff2d8'), this.free);
    this.flower.scale.setScalar(Math.max(0.001, this.free));
    this.flower.rotation.y = time * 0.7;
    this.flower.position.y = 118 + 26 * this.free;

    this.wave.forEach((mesh, i) => {
      const at = works.waves[i];
      mesh.visible = at !== undefined;
      if (!at) return;
      mesh.scale.set(at.r, 1, at.r);
      mesh.material.uniforms.uR!.value = at.r;
      mesh.material.uniforms.uFade!.value = clamp((LUMP.waveTo - at.r) / 130, 0, 1);
    });
  }

  private look(time: number, isDizzy: boolean, isFree: boolean, wind: number, dt: number): void {
    const { mood } = this.lump;
    const blink = Math.sin(time * 1.1) > 0.985 ? 1 : 0;
    const wanted =
      mood === 'asleep'
        ? 1
        : this.squeeze > 0.75
          ? 0.95
          : isFree
            ? 0.1
            : isDizzy
              ? 0.15
              : wind
                ? 0.5
                : Math.max(0.34, blink);
    this.lids += (wanted - this.lids) * (1 - Math.exp(-18 * dt));
    this.eyes.forEach(({ ball, dark, lid }, i) => {
      const side = i ? 1 : -1;
      // Dizzy eyes go round, each its own way.
      const roll = isDizzy ? time * 9 * side + i : 0;
      dark.position.set(17.5, isDizzy ? Math.sin(roll) * 9 : 1, isDizzy ? Math.cos(roll) * 9 : -side * 3);
      lid.rotation.set(
        side * (wind ? 0.45 : 0.12),
        0,
        1.1 - this.lids * 1.1 - Math.max(0, this.lids - 0.6) * 2,
      );
      ball.scale.setScalar(1 + (isDizzy ? 0.12 : 0) + (isFree ? 0.1 : 0));
    });
    const open =
      mood === 'panting'
        ? 0.75 + 0.25 * Math.sin(time * 11)
        : isDizzy
          ? 0.7
          : mood === 'pouring'
            ? 1
            : wind
              ? 0.25
              : 0;
    this.gape += (open - this.gape) * (1 - Math.exp(-16 * dt));
    this.mouth.visible = this.gape > 0.04 && !isFree;
    this.mouth.scale.set(9, 4 + 17 * this.gape, 8 + 14 * this.gape);
    this.smile.visible = !this.mouth.visible;
    // Grumpy is a smile the wrong way up.
    this.smile.rotation.z = isFree ? Math.PI : 0;
    this.smile.position.y = isFree ? 74 : 54;
    this.smile.scale.setScalar(isFree ? 1.1 : 0.72);
  }

  /** It hides its face, pats its clay, throws its hands up. */
  private wring(time: number, isDizzy: boolean, isFree: boolean, wind: number): void {
    const { mood } = this.lump;
    this.hands.forEach((hand, i) => {
      const side = i ? 1 : -1;
      const swing = Math.sin(time * (mood === 'turning' ? 5 : 2.4) + i * Math.PI);
      let [x, y, z] = [34, 56 + 7 * swing, side * 104];
      if (mood === 'turning') [x, y] = [48, 40 + 13 * swing];
      if (wind) [x, y, z] = [10 - 30 * wind, 60 + 90 * wind, side * (104 + 16 * wind)];
      if (mood === 'pouring') [x, y] = [0, 84 + 8 * swing];
      if (isDizzy) [x, y, z] = [16 * swing, 78 + 26 * Math.sin(time * 6 + i), side * 118];
      if (isFree) [x, y, z] = [14, 142 + 18 * swing, side * 98];
      if (mood === 'asleep') [x, y, z] = [72, 34, side * 42];
      hand.position.lerp(new THREE.Vector3(x, y, z), 0.2);
      hand.rotation.set(side * (isFree || wind ? -0.9 : 0.2) * -1, 0, isFree ? 0.5 * swing : 0.2 * swing);
    });
  }

  private grow(): void {
    const green = awake('#0fa84c');
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 60, 12).translate(0, 30, 0), green);
    this.flower.add(stem);
    const petal = new THREE.SphereGeometry(1, 20, 14).scale(24, 7, 14).translate(27, 0, 0);
    Object.values(TINT_COLORS).forEach((tint, i) => {
      const mesh = new THREE.Mesh(petal, awake(tint));
      mesh.position.y = 66;
      mesh.rotation.set(0, (i / 5) * TAU, 0.28, 'YXZ');
      this.flower.add(mesh);
    });
    const eye = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 14), awake('#ffd23a'));
    eye.position.y = 71;
    this.flower.add(eye);
  }
}

/** A pot that gave up half way: a wide sunken belly, a narrow neck, and dents where thumbs have been. */
function heap(): THREE.BufferGeometry {
  const outline = [
    [0.1, 0],
    [84, 0],
    [99, 12],
    [103, 34],
    [95, 60],
    [80, 86],
    [66, 108],
    [56, 124],
    [52, 138],
    [44, 146],
    [36, 140],
    [32, 120],
    [0.1, 112],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const smooth = new THREE.SplineCurve(outline).getPoints(46);
  const geometry = new THREE.LatheGeometry(smooth, 72);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const angle = Math.atan2(z, x);
    const lumps = 1 + 0.035 * Math.sin(angle * 3 + y * 0.03) + 0.022 * Math.sin(angle * 5 - y * 0.05);
    const rings = 1 + 0.014 * Math.sin(y * 0.42);
    // Three thumb prints on its back.
    let dent = 0;
    for (const [a, h] of [
      [2.3, 46],
      [3.2, 70],
      [-2.4, 58],
    ] as const) {
      const off = Math.hypot(shortestTurn(a, angle) * 85, y - h) / 21;
      dent += 0.09 * Math.exp(-off * off);
    }
    at.setXYZ(i, x * lumps * rings * (1 - dent), y, z * lumps * rings * (1 - dent));
  }
  geometry.computeVertexNormals();
  return geometry;
}

function mitten(stuff: THREE.MeshPhysicalMaterial): THREE.Group {
  const hand = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(25, 24, 18), stuff);
  palm.scale.set(1.1, 0.82, 0.9);
  palm.scale.multiplyScalar(1.15);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(8, 12, 6, 14), stuff);
  thumb.position.set(10, 22, -8);
  thumb.rotation.z = -0.5;
  hand.add(palm, thumb);
  for (let i = 0; i < 3; i++) {
    const finger = new THREE.Mesh(new THREE.CapsuleGeometry(8.5, 15, 6, 14), stuff);
    finger.position.set(27 - Math.abs(i - 1) * 4, 0, (i - 1) * 16);
    finger.rotation.set(0, (1 - i) * 0.22, Math.PI / 2 - 0.15, 'YXZ');
    hand.add(finger);
  }
  return hand;
}

/** A swell of loose ground, highest just behind its front. */
function waveGeometry(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(1, 1, 128, 8);
}
function waveStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uR: { value: 1 }, uFade: { value: 1 } },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: `
uniform float uR;
varying vec2 vAt;
varying float vHigh;
void main() {
  vAt = uv;
  float angle = uv.x * 6.2831853;
  float across = uv.y * 2. - 1.;
  float r = 1. + across * 30. / uR;
  float bump = pow(max(0., 1. - across * across), 1.2) * (30. + 7. * sin(angle * 23.) + 4. * sin(angle * 41. + uR * .02));
  vHigh = bump / 34.;
  gl_Position = projectionMatrix * viewMatrix * vec4(cos(angle) * r * uR, 14. + bump, sin(angle) * r * uR, 1.);
}`,
    fragmentShader: `
uniform float uFade;
varying vec2 vAt;
varying float vHigh;
void main() {
  float across = vAt.y * 2. - 1.;
  // Dark foot, hot body, light crest: it reads on any colour.
  vec3 col = mix(vec3(.62, .05, .1), vec3(1., .2, .1), smoothstep(.1, .6, vHigh));
  col = mix(col, vec3(1., .9, .62), smoothstep(.72, 1.02, vHigh));
  col = mix(col, vec3(.16, .04, .12), smoothstep(.8, .98, abs(across)));
  gl_FragColor = vec4(col, uFade);
  #include <colorspace_fragment>
}`,
  });
}
