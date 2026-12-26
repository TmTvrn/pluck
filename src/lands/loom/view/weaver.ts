// The Weaver. What you see first is wool: round upon round of it, on eight long legs in striped stockings. What is in it is
// round, plush and shy, has two very large eyes and two small ones, and holds its feet before its face when it is undressed.
import * as THREE from 'three';
import { TAU, clamp, shortestTurn } from '../../../math/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK } from '../../../engine/view/index.ts';
import type { Coat, Weaver } from '../sim/index.ts';
import { WEAVER } from '../sim/index.ts';
import type { Silk } from './silk.ts';
import { HIGH } from './silk.ts';
import type { Ropes } from './wool.ts';
import { CREAM, Many, SILKS, fluff, together, wool } from './wool.ts';

const R = 84;
const FUR = '#ff62b4';
const STOCKINGS: readonly (readonly [THREE.Color, THREE.Color])[] = [
  [SILKS[1]!, new THREE.Color('#7a50dc')],
  [SILKS[0]!, new THREE.Color('#7a50dc')],
];

export class Creature implements Part {
  private readonly weaver: Weaver;
  private readonly body = new THREE.Group();
  private readonly face = new THREE.Group();
  private readonly eyes: THREE.Group[] = [];
  private readonly cheeks: THREE.Mesh[] = [];
  private readonly mouth: THREE.Mesh;
  private readonly rug: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly points = new Float32Array(150 * 3);
  private readonly slippers: Many;
  private facing = Math.PI / 2;
  private squeeze = 0;
  private lids = 1;
  private hide = 0;
  private high = 0;
  private sleepy = 1;

  constructor(scene: THREE.Scene, silk: Silk, weaver: Weaver) {
    this.weaver = weaver;
    const { body, face } = this;
    const fur = new THREE.Mesh(fluff(R * 0.86, 620, 17, '#e8489f', '#ffc4e8', 1.05), wool());
    fur.scale.set(1.04, 0.96, 1.04);
    body.add(fur);
    // A tuft on top, tied up with a bow, because it wanted to look nice.
    const tuft = new THREE.Mesh(fluff(13, 60, 16, '#ff62b4', '#ffe3f4'), wool());
    tuft.position.set(-4, R * 1.02, 0);
    const bow = new THREE.Mesh(
      together([
        [new THREE.SphereGeometry(13, 16, 12).scale(0.55, 0.8, 1.15).translate(0, 0, 13), SILKS[3]],
        [new THREE.SphereGeometry(13, 16, 12).scale(0.55, 0.8, 1.15).translate(0, 0, -13), SILKS[3]],
        [new THREE.SphereGeometry(7, 14, 10), SILKS[1]],
      ]),
      wool(),
    );
    bow.position.set(12, R * 0.96, 0);
    bow.rotation.z = -0.3;
    body.add(tuft, bow);
    const white = new THREE.MeshPhysicalMaterial({
      color: '#fff8f0',
      roughness: 0.2,
      clearcoat: 1,
      emissive: '#ffd9b0',
      emissiveIntensity: 0.12,
    });
    const ink = new THREE.MeshPhysicalMaterial({ color: INK, roughness: 0.08, clearcoat: 1 });
    const shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const onFace = (thing: THREE.Object3D, side: number, rise: number, out: number): void => {
      thing.position
        .set(Math.cos(rise) * Math.cos(side), Math.sin(rise), Math.cos(rise) * Math.sin(side))
        .multiplyScalar(R * out);
      face.add(thing);
    };
    for (const [side, rise, size] of [
      [-0.4, 0.52, 25],
      [0.4, 0.52, 25],
      [-0.86, 0.86, 10.5],
      [0.86, 0.86, 10.5],
    ] as const) {
      const eye = new THREE.Group();
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(size * 0.66, 24, 18), ink);
      pupil.position.set(size * 0.46, size * 0.12, -side * size * 0.3);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(size * 0.2, 12, 10), shine);
      glint.position.set(size * 0.86, size * 0.56, -size * 0.2);
      const small = new THREE.Mesh(new THREE.SphereGeometry(size * 0.1, 10, 8), shine);
      small.position.set(size * 1.02, size * 0.1, size * 0.2);
      eye.add(new THREE.Mesh(new THREE.SphereGeometry(size, 28, 20), white), pupil, glint, small);
      onFace(eye, side, rise, 0.98);
      this.eyes.push(eye);
    }
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(
        new THREE.SphereGeometry(12, 16, 12),
        new THREE.MeshPhysicalMaterial({
          color: '#ff6f8f',
          roughness: 0.9,
          emissive: '#ff4a70',
          emissiveIntensity: 0.25,
        }),
      );
      cheek.scale.set(0.6, 0.65, 1);
      onFace(cheek, side * 0.78, 0.16, 1.1);
      this.cheeks.push(cheek);
      // Two small mittens where others have fangs.
      const mitten = new THREE.Mesh(
        new THREE.CapsuleGeometry(6.5, 11, 6, 14),
        new THREE.MeshPhysicalMaterial({ color: '#fff0d8', roughness: 0.5 }),
      );
      onFace(mitten, side * 0.17, -0.12, 1.2);
    }
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(9, 2.8, 10, 24, Math.PI), ink);
    this.mouth.rotation.set(0, Math.PI / 2, Math.PI);
    onFace(this.mouth, 0, 0.16, 1.16);
    body.add(face);
    body.traverse((part) => {
      if (part instanceof THREE.Mesh) part.castShadow = part.receiveShadow = true;
    });
    this.rug = rug();
    scene.add(body, this.rug);
    this.slippers = new Many(scene, fluff(1, 90, 0.32, '#e9b98a', '#fff3dc', 1.1), wool(), 8);
    silk.more.push((_frame, ropes) => this.lay(ropes));
  }

  update({ world, events, dt, time, calm }: Frame): void {
    const { weaver } = this;
    const { boss, top } = world;
    for (const { type } of events)
      if (type === 'boss-hit' || type === 'boss-wound' || type === 'boss-counter') this.squeeze = 1;
    this.squeeze *= Math.exp(-6 * dt);
    const isFree = boss.mood === 'freed';
    const isAsleep = boss.mood === 'asleep';
    const isBare = weaver.bare > 0;
    const ease = (now: number, to: number, pace: number): number =>
      now + (to - now) * (1 - Math.exp(-pace * dt));
    this.sleepy = ease(this.sleepy, isAsleep ? 1 : 0, 2.4);
    this.hide = ease(this.hide, isBare ? 1 : 0, 9);
    // Peeping out between its feet now and then.
    const wanted = boss.isLocked ? boss.gaze : Math.atan2(top.y, top.x);
    this.facing += shortestTurn(this.facing, wanted) * (1 - Math.exp(-6 * dt));
    const spin = isBare ? 0.35 * Math.sin(time * 5) * Math.min(1, weaver.bare) : 0;
    this.body.rotation.set(0, -this.facing - (isBare ? Math.max(0, weaver.bare - 3.4) * 9 : 0) - spin, 0);
    const blink = Math.sin(time * 1.3 + 2) > 0.985 ? 1 : 0;
    const peep = isBare && Math.sin(time * 4) < 0.3 ? 0.75 : 0;
    const lids = Math.max(
      isAsleep ? 1 : 0,
      this.squeeze > 0.35 ? 1 : 0,
      blink,
      peep,
      weaver.giggle > 0.2 ? 1 : 0,
    );
    this.lids = ease(this.lids, lids, 22);
    const isWide = boss.mood === 'warning' && boss.act === 'blast';
    this.eyes.forEach((eye, i) => {
      const open = clamp(1 - this.lids * 0.9, 0.1, 1);
      const size = (isWide ? 1.18 : 1) * (isFree ? 1.08 : 1);
      // Joy squeezes them into arches, as it does everybody's.
      const joy = isFree ? 0.35 + 0.65 * Math.abs(Math.sin(time * 1.1 + (i > 1 ? 0.4 : 0))) : 1;
      eye.scale.set(size, size * open * joy, size);
    });
    for (const cheek of this.cheeks) {
      const warm = isBare || isFree ? 1.5 : 1;
      cheek.scale.set(0.6 * warm, 0.65 * warm, warm);
    }
    const isMad = boss.mood === 'warning' || weaver.feet.some(({ does }) => does === 'aim');
    this.mouth.scale.set(isFree ? 1.9 : isMad ? 0.7 : 1, isFree ? 1.8 : isMad ? -0.5 : 0.7, 1);
    const puff =
      1 + 0.02 * Math.sin(time * 2.1) + (boss.mood === 'warning' ? 0.06 * Math.min(1, boss.since) : 0);
    const bounce = isFree ? 26 * Math.abs(Math.sin(time * 3.4)) * (calm ? 0.3 : 1) : 0;
    const stand = isAsleep ? 0 : isBare ? 12 : 36;
    this.high = ease(this.high, stand, 5);
    const jiggle = weaver.giggle * 5 * Math.sin(time * 40);
    this.body.position.set(jiggle, R * 0.92 + this.high + bounce, 0);
    this.body.scale.set(puff + this.squeeze * 0.14, puff - this.squeeze * 0.2, puff + this.squeeze * 0.14);
    this.rug.visible = weaver.rug > 0;
    this.rug.material.uniforms.uGrown!.value = weaver.rug;
  }

  private lay(ropes: Ropes): void {
    this.legs(ropes);
    for (const coat of this.weaver.coats) this.coat(ropes, coat);
    this.hoops(ropes);
  }

  private legs(ropes: Ropes): void {
    const { points, weaver } = this;
    const body = this.body.position.y;
    const count = 46;
    this.slippers.begin();
    // The two nearest its face go up before its eyes when it has nothing on.
    const front = [...weaver.feet]
      .sort(
        (a, b) => Math.abs(shortestTurn(this.facing, a.home)) - Math.abs(shortestTurn(this.facing, b.home)),
      )
      .slice(0, 2);
    weaver.feet.forEach((foot, i) => {
      const [hipX, hipY] = [Math.cos(foot.home) * 66, Math.sin(foot.home) * 66];
      const hides = front.includes(foot) ? this.hide : 0;
      const side = shortestTurn(this.facing, foot.home) < 0 ? -1 : 1;
      const faceAt = this.facing + side * 0.36;
      const peek = 14 * Math.max(0, Math.sin(this.weaver.bare * 4));
      const tx = foot.x + (Math.cos(faceAt) * (R + 26) - foot.x) * hides;
      const tz = foot.y + (Math.sin(faceAt) * (R + 26) - foot.y) * hides;
      const ty = 12 + foot.up * 150 + (body + 26 - peek - 12) * hides;
      const reach = Math.hypot(tx - hipX, tz - hipY);
      // Asleep they are folded up under it.
      const knee = (62 + 105 * (1 - this.sleepy)) * clamp(1.25 - reach / 900, 0.45, 1.2) + foot.up * 60;
      for (let k = 0; k < count; k++) {
        const share = k / (count - 1);
        // Up from the hip to the knee, over it, and down on tiptoe.
        const bent = Math.sin(Math.PI * share ** 0.95) ** 1.15;
        points[k * 3] = hipX + (tx - hipX) * share;
        points[k * 3 + 1] = body - 26 + (ty - body + 26) * share ** 1.5 + bent * knee;
        points[k * 3 + 2] = hipY + (tz - hipY) * share;
      }
      const [light, dark] = STOCKINGS[i % 2]!;
      ropes.lay({
        points,
        count,
        // Thick at the hip, slim at the knee, and a slipper.
        thick: (share) =>
          share > 0.9 ? 21 - 60 * Math.max(0, share - 0.96) : 19 - 6 * Math.sin(Math.PI * share),
        color: (share, long, out) => {
          if (share > 0.905) out.copy(CREAM);
          else if (share < 0.16) out.set(FUR);
          else out.copy(Math.floor(long / 34) % 2 ? light : dark);
        },
        weave: 1,
        glow: 0.12,
      });
      const down = foot.does === 'planted' ? Math.exp(-foot.since * 9) : 0;
      this.slippers.put(
        [tx, ty + 6, tz],
        [-foot.home, 0, 0],
        [27 * (1 + 0.5 * down), 19 * (1 - 0.5 * down), 23 * (1 + 0.5 * down)],
      );
    });
    this.slippers.end();
  }

  /** One round: a thick knitted roll that goes as far as it is left, with its loose end lifted toward the thread. */
  private coat(ropes: Ropes, coat: Coat): void {
    const { points } = this;
    const { r, head, left, grown, place } = coat;
    const share = left * grown;
    if (share < 0.02) return;
    const count = Math.max(6, Math.round(96 * share));
    const outer = this.weaver.coats.length - 1 === place;
    const rows: readonly (readonly [number, number, number])[] = [
      [0, 26, 27],
      [-11, 62, 21],
    ];
    const lift = this.high * 0.5 + (2 - place) * 20;
    const tint = SILKS[coat.tint]!;
    const other = SILKS[(coat.tint + 2) % 5]!;
    for (const [inset, high, thick] of rows) {
      for (let i = 0; i < count; i++) {
        const along = i / (count - 1);
        const angle = head + along * share * TAU;
        // Where the thread pulls, it lifts.
        const pull = outer && left < 0.999 ? Math.exp(-(((along * count) / 5) ** 2)) : 0;
        const wide = r + inset + pull * 16;
        points[i * 3] = Math.cos(angle) * wide;
        points[i * 3 + 1] = high * 0.7 + lift + pull * 8 + 2.5 * Math.sin(angle * 9);
        points[i * 3 + 2] = Math.sin(angle) * wide;
      }
      ropes.lay({
        points,
        count,
        thick: (at) => {
          const end = share > 0.995 ? 1 : Math.min(1, Math.sqrt(Math.min(at, 1 - at) * count * 0.3));
          return thick * (0.25 + 0.75 * end) * Math.min(1, grown * 1.5);
        },
        // Broad bands with a row of the other colour between.
        color: (_at, long, out) => {
          const band = (long / 150) % 1;
          out.copy(band > 0.78 && band < 0.92 ? CREAM : high > 40 && band < 0.2 ? other : tint);
        },
        weave: 1,
        tall: 1.12,
        glow: 0.16,
      });
    }
  }

  /** On its way out, or trembling at its waist. */
  private hoops(ropes: Ropes): void {
    const { points } = this;
    for (const hoop of this.weaver.hoops) {
      const isOut = hoop.since > WEAVER.hoopWarn;
      const wind = clamp(hoop.since / WEAVER.hoopWarn, 0, 1);
      const r = isOut ? hoop.r : 120 + 210 * wind * wind;
      const fade = clamp((WEAVER.hoopTo - hoop.r) / 90, 0, 1);
      const tint = SILKS[hoop.tint]!;
      const cell = TAU / hoop.gaps.length;
      hoop.gaps.forEach((gap) => {
        const count = 34;
        const long = cell - 2 * hoop.half;
        for (let i = 0; i < count; i++) {
          const angle = gap + hoop.half + (long * i) / (count - 1);
          const wave = isOut ? 5 * Math.sin(angle * 14 + hoop.since * 9) : 3 * Math.sin(hoop.since * 60 + i);
          points[i * 3] = Math.cos(angle) * (r + wave);
          points[i * 3 + 1] = HIGH - 6 + (isOut ? 0 : 60 * (1 - wind));
          points[i * 3 + 2] = Math.sin(angle) * (r + wave);
        }
        ropes.lay({
          points,
          count,
          thick: (share) =>
            (isOut ? WEAVER.hoopHalf : 6 + 8 * wind) *
            fade *
            (0.45 + 0.55 * Math.min(1, 9 * Math.min(share, 1 - share))),
          color: (_share, _long, out) => out.copy(tint).lerp(CREAM, isOut ? 0.1 : 0.4),
          glow: 0.45,
        });
      });
    }
  }
}

/** What it knits for joy: five colours in rounds, to the very edge of the room. */
function rug(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    uniforms: { uGrown: { value: 0 }, uTints: { value: SILKS } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
varying vec2 vAt;
void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `
varying vec2 vAt;
uniform float uGrown;
uniform vec3 uTints[5];
void main() {
  float r = length(vAt), turn = atan(vAt.y, vAt.x);
  float edge = uGrown * 800. + 7. * sin(turn * 40.);
  // Zigzags between the rounds.
  float zig = abs(fract(turn * 48. / 6.2831853) - .5) * 26. * smoothstep(60., 300., r);
  float place = (r + zig) / 62.;
  float round_ = floor(place);
  vec3 color = uTints[int(mod(round_, 5.))];
  float seam = fract(place);
  color = mix(color, vec3(1., .94, .84), smoothstep(.8, .84, seam) * (1. - smoothstep(.93, .97, seam)));
  // Stitches again.
  float column = fract(turn * floor(max(r, 40.) / 62. + 1.) * 62. * 6.2831853 / 6.2831853 / 17.);
  float row = abs(fract(r / 15. + abs(column - .5)) - .5) * 2.;
  color *= mix(1., .62, pow(row, 4.));
  float a = 1. - smoothstep(edge - 3., edge, r);
  if (a < .01) discard;
  gl_FragColor = vec4(color * color * .82, a * .96);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(812, 96).rotateX(-Math.PI / 2), material);
  mesh.position.y = 11;
  mesh.visible = false;
  mesh.renderOrder = 1;
  return mesh;
}
