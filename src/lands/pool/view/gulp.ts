// Gulp: round, rosy, and mostly mouth. It has two eyes on top like a frog, two fins that never know where to go, and hiccups.
// Breathing in, it opens as wide as it is. Free, it blows everything it has drunk out again, as a fountain.
import * as THREE from 'three';
import { TAU, clamp, shortestTurn } from '../../../math/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, TIME, TINT_COLORS, awake } from '../../../engine/view/index.ts';
import type { Gulp } from '../sim/index.ts';
import { GULP } from '../sim/index.ts';

const SKIN = '#ff8f86';
const LIPS = '#ff5a6e';
const DROPS = 150;

export class GulpBody implements Part {
  private readonly gulp: Gulp;
  private readonly whole = new THREE.Group();
  private readonly body: THREE.Mesh;
  private readonly lips: THREE.Mesh;
  private readonly mouth: THREE.Mesh;
  private readonly tongue: THREE.Mesh;
  private readonly eyes: { stalk: THREE.Group; dark: THREE.Mesh; lid: THREE.Mesh }[];
  private readonly fins: THREE.Mesh[];
  private readonly draught: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly fountain: THREE.InstancedMesh;
  private readonly place = new THREE.Matrix4();
  private facing = Math.PI / 2;
  private squeeze = 0;
  private gape = 0.1;
  private belly = 0;
  private lids = 1;
  private spray = 0;

  constructor(scene: THREE.Scene, gulp: Gulp) {
    this.gulp = gulp;
    this.body = new THREE.Mesh(blob(), skinStuff());
    const lip = awake(LIPS);
    this.lips = new THREE.Mesh(new THREE.TorusGeometry(1, 0.2, 18, 56), lip);
    this.mouth = new THREE.Mesh(new THREE.SphereGeometry(0.99, 36, 22), throatStuff());
    this.tongue = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), awake('#ff3d6b'));
    const [white, ink] = [awake('#fffaf0'), awake(INK)];
    const skin = awake(SKIN);
    this.eyes = [-1, 1].map((side) => {
      const stalk = new THREE.Group();
      const socket = new THREE.Mesh(new THREE.SphereGeometry(30, 26, 18), skin);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(27, 28, 20), white);
      ball.position.set(14, 5, 0);
      const dark = new THREE.Mesh(new THREE.SphereGeometry(13, 20, 16), ink);
      const glint = new THREE.Mesh(
        new THREE.SphereGeometry(4, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      glint.position.set(8, 7, -4);
      dark.add(glint);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(29, 28, 14, 0, TAU, 0, Math.PI / 2), lip);
      ball.add(dark, lid);
      stalk.add(socket, ball);
      stalk.position.set(34, 112, side * 42);
      return { stalk, dark, lid };
    });
    this.fins = [-1, 1].map((side) => {
      const fin = new THREE.Mesh(finShape(), lip);
      fin.position.set(-4, 46, side * 88);
      fin.scale.z = side;
      return fin;
    });
    this.whole.add(this.body, this.lips, this.mouth, this.tongue, ...this.fins);
    for (const { stalk } of this.eyes) this.whole.add(stalk);
    this.whole.traverse((part) => (part.castShadow = part.receiveShadow = true));
    this.draught = new THREE.Mesh(
      new THREE.RingGeometry(100, GULP.from, 96, 1).rotateX(-Math.PI / 2),
      draughtStuff(),
    );
    this.draught.position.y = 21;
    this.draught.renderOrder = 4;
    this.fountain = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 10), awake('#ffffff'), DROPS);
    const tint = new THREE.Color();
    const tints = Object.values(TINT_COLORS);
    for (let i = 0; i < DROPS; i++) this.fountain.setColorAt(i, tint.set(tints[i % 5]!));
    this.fountain.frustumCulled = this.fountain.visible = false;
    this.fountain.castShadow = true;
    scene.add(this.whole, this.draught, this.fountain);
  }

  update({ world, events, dt, time, calm }: Frame): void {
    const { boss, top } = world;
    const { gulp } = this;
    const { mood, since, act } = gulp;
    for (const { type, size = 1 } of events)
      if (type === 'boss-hit') this.squeeze = Math.max(this.squeeze, 0.3 + 0.7 * size);
      else if (type === 'boss-wound' || type === 'boss-counter' || type === 'slam') this.squeeze = 1.3;
    this.squeeze *= Math.exp(-5 * dt);
    const isFree = mood === 'freed';
    const isDazed = mood === 'bare' || mood === 'choking';
    const wind = mood === 'winding' ? clamp(since / GULP.warn[act], 0, 1) : 0;
    const wanted = isFree ? Math.PI / 2 : boss.isLocked ? boss.gaze : Math.atan2(top.y, top.x);
    const near = Math.hypot(top.x, top.y) < 1100 || isFree;
    if (near) this.facing += shortestTurn(this.facing, wanted) * (1 - Math.exp(-(isDazed ? 1.5 : 6) * dt));

    const ease = (speed: number): number => 1 - Math.exp(-speed * dt);
    const breath = gulp.pool.breath;
    const gapes =
      mood === 'inhaling'
        ? 1
        : mood === 'panting'
          ? 0.42 + 0.12 * Math.sin(time * 11)
          : isDazed
            ? 0.5 + 0.08 * Math.sin(time * 6)
            : isFree
              ? 0.55
              : wind
                ? act === 'swallow'
                  ? 0.12 + 0.3 * wind
                  : 0.08
                : mood === 'asleep'
                  ? 0.1 + 0.05 * Math.sin(time * 1.8)
                  : 0.12;
    this.gape += (gapes - this.gape) * ease(12);
    // It fills up as it breathes in, and keeps it for a moment.
    const fills =
      mood === 'inhaling' ? clamp(since / GULP.inhale, 0, 1) : wind && act === 'fan' ? wind * 0.5 : 0;
    this.belly += (fills - this.belly) * ease(8);

    const jolt = this.squeeze * Math.sin(this.squeeze * 11) * (calm ? 0.4 : 1);
    const calmBreath = 0.025 * Math.sin(time * 1.8);
    const wide = 1 + calmBreath + 0.17 * this.belly + jolt * 0.16;
    const tall = 1 - calmBreath + 0.1 * this.belly - jolt * 0.22 - (act === 'tide' ? 0.22 * wind : 0);
    const { whole } = this;
    whole.scale.set(wide, tall, wide);
    const hop = isFree ? 22 * Math.abs(Math.sin(time * 3)) : isDazed ? 5 * Math.abs(Math.sin(time * 8)) : 0;
    whole.position.y = 2 + hop;
    const sway = isDazed ? (calm ? 0.04 : 0.11) : 0;
    whole.rotation.set(sway * Math.sin(time * 5), -this.facing, sway * Math.cos(time * 4) + 0.05 * breath);
    this.body.position.y = 0;

    const open = this.gape;
    const [mw, mh] = [36 + 34 * open, 7 + 46 * open];
    this.lips.position.set(94 - 4 * open, 50 + 6 * open, 0);
    this.lips.rotation.set(0, Math.PI / 2, 0);
    this.lips.scale.set(mw, mh, 26 + 20 * open);
    this.mouth.position.set(90 - 6 * open, 50 + 6 * open, 0);
    this.mouth.scale.set(23, mh, mw);
    this.tongue.position.set(92 + 8 * open, 50 - mh * 0.62, 0);
    this.tongue.scale.set(18, 9 * open + 3, mw * 0.55);
    this.tongue.visible = open > 0.2 && mood !== 'inhaling';

    this.look(time, mood === 'asleep', isDazed, isFree, wind);
    this.fins.forEach((fin, i) => {
      const side = i ? 1 : -1;
      const fast = mood === 'inhaling' ? 26 : isFree ? 16 : isDazed ? 10 : 3.2;
      const far = mood === 'inhaling' || isFree ? 0.55 : 0.28;
      fin.rotation.set(side * (0.35 + far * Math.sin(time * fast + i)), side * 0.25, 0);
    });

    this.draught.visible = breath > 0.02;
    this.draught.material.uniforms.uBreath!.value = breath * (calm ? 0.6 : 1);
    this.spout(isFree, dt, time);
  }

  private look(time: number, isAsleep: boolean, isDazed: boolean, isFree: boolean, wind: number): void {
    const blink = Math.sin(time * 1.3) > 0.985 ? 1 : 0;
    const shut = isAsleep ? 1 : this.squeeze > 0.8 ? 0.95 : isDazed || isFree ? 0.05 : wind ? 0.38 : 0.12;
    this.lids += (Math.max(shut, blink) - this.lids) * 0.3;
    this.eyes.forEach(({ stalk, dark, lid }, i) => {
      const side = i ? 1 : -1;
      const roll = time * 8 * side + i;
      dark.visible = this.lids < 0.85;
      dark.position.set(17, isDazed ? 8 * Math.sin(roll) : 2, isDazed ? 8 * Math.cos(roll) : -side * 2.5);
      // Worried brows, not angry ones: it does not know what it is doing either.
      lid.rotation.set(-side * 0.22, 0, 1.5 - this.lids * 1.35 - Math.max(0, this.lids - 0.6) * 2);
      stalk.position.y = 112 + 3 * Math.sin(time * 2.2 + i) + 9 * this.gape;
      stalk.scale.setScalar(1 + 0.12 * this.gape);
    });
  }

  /** Everything it has ever drunk, back out into the world. */
  private spout(isFree: boolean, dt: number, time: number): void {
    this.spray += ((isFree ? 1 : 0) - this.spray) * (1 - Math.exp(-1.5 * dt));
    this.fountain.visible = this.spray > 0.02;
    if (!this.fountain.visible) return;
    for (let i = 0; i < DROPS; i++) {
      const t = (time * 0.42 + i * 0.61803) % 1;
      const angle = i * 2.39996;
      const far = (110 + 330 * ((i * 0.37) % 1)) * t;
      const high = 130 + (520 + 190 * ((i * 0.71) % 1)) * 4 * t * (1 - t) * this.spray * 0.62 - 120 * t;
      const size = (7 + 9 * ((i * 0.53) % 1)) * Math.min(1, t * 9) * Math.min(1, (1 - t) * 6) * this.spray;
      this.place.makeScale(size, size * 1.25, size);
      this.place.setPosition(Math.cos(angle) * far, high, Math.sin(angle) * far);
      this.fountain.setMatrixAt(i, this.place);
    }
    this.fountain.instanceMatrix.needsUpdate = true;
  }
}

/** Wider than high, flat underneath, with a full belly. */
function blob(): THREE.BufferGeometry {
  const outline = [
    [0.1, 0],
    [78, 0],
    [97, 14],
    [102, 42],
    [94, 76],
    [72, 104],
    [38, 119],
    [0.1, 122],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(new THREE.SplineCurve(outline).getPoints(40), 72);
}

function finShape(): THREE.BufferGeometry {
  // A soft paddle with three waves in its edge.
  const geometry = new THREE.SphereGeometry(1, 36, 20);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const out = (z + 1) / 2;
    const wave = 1 + 0.13 * out * Math.cos(Math.atan2(x, z) * 7);
    at.setXYZ(i, x * (13 + 25 * out) * wave, y * (9 - 4 * out) + 13 * out * out, out * 66 * wave);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Rosy, with a cream belly and round spots of all it has swallowed shining through. */
function skinStuff(): THREE.MeshPhysicalMaterial {
  const stuff = awake('#ffffff');
  const colours = Object.values(TINT_COLORS).map((tint) => new THREE.Color(tint));
  stuff.onBeforeCompile = (shader) => {
    shader.uniforms.uTints = { value: colours };
    shader.uniforms.uTime = TIME;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 uTints[5];\nuniform float uTime;\nvarying vec3 vSkin;',
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  vec3 skin = mix(vec3(1., .86, .7), vec3(1., .26, .23), smoothstep(8., 74., vSkin.y - max(0., vSkin.x) * .28));
  float angle = atan(vSkin.z, vSkin.x);
  // Round spots on its back, one of each.
  for (int i = 0; i < 5; i++) {
    float a = 1.55 + float(i) * .8;
    vec2 off = vec2((mod(angle - a + 3.14159, 6.28318) - 3.14159) * 88., vSkin.y - 72. - 15. * sin(float(i) * 2.4));
    float d = length(off) / (15. + 2. * sin(uTime * 2. + float(i) * 1.7));
    skin = mix(skin, uTints[i], 1. - smoothstep(.86, .98, d));
    skin = mix(skin, vec3(1., .95, .9), (1. - smoothstep(.0, .1, abs(d - 1.06))) * .8);
  }
  diffuseColor.rgb = skin;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
  // It is the brightest thing here, moon or no moon.
  reflectedLight.indirectDiffuse += diffuseColor.rgb * .34;`,
      );
  };
  stuff.customProgramCacheKey = () => 'gulp-skin';
  return stuff;
}

/** Down there it glows, faintly, in every colour. */
function throatStuff(): THREE.MeshPhysicalMaterial {
  const stuff = awake('#4a0f3a');
  stuff.emissive = new THREE.Color('#3a0a55');
  stuff.emissiveIntensity = 0.7;
  return stuff;
}

/** Long streaks of air, all of them going one way. */
function draughtStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uBreath: { value: 0 }, uTime: TIME },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uBreath, uTime;
varying vec2 vAt;
float hash(float n) { return fract(sin(n * 91.7) * 43758.5); }
void main() {
  float r = length(vAt);
  // They wind in as water does.
  float turn = atan(vAt.y, vAt.x) + 130. / (r + 60.) + 3.14159265;
  float lanes = 46.;
  float lane = floor(turn / 6.2831853 * lanes);
  float across = abs(fract(turn / 6.2831853 * lanes) - .5) * 2.;
  float speed = .9 + .7 * hash(lane);
  float along = fract(r / 420. + uTime * speed + hash(lane + 7.));
  float streak = smoothstep(.0, .1, along) * (1. - smoothstep(.12, .62, along));
  streak *= 1. - smoothstep(.25, .7, across + .25 * hash(lane + 3.));
  float fade = smoothstep(110., 190., r) * (1. - smoothstep(520., 850., r));
  gl_FragColor = vec4(vec3(.86, 1., 1.), streak * fade * uBreath * .75);
  #include <colorspace_fragment>
}`,
  });
}
