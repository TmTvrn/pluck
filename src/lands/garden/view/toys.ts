// The flowers that throw you, the winds that carry you, and the place where you will come down.
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import type { World } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { awake } from '../../../engine/view/index.ts';
import type { Cup, Toys } from '../sim/index.ts';
import { CUP, toysOf } from '../sim/index.ts';
import { ball, dyed, skin, stem, together } from './forms.ts';

const PETALS = 6;
/** A wide cup of six overlapping petals: hot pink outside, cream in the throat, with a soft cushion to land on. */
const cupShape = (): THREE.BufferGeometry => {
  const bowl = skin(48, 9, (u, v) => {
    const angle = u * TAU;
    const lobe = Math.abs(Math.cos((angle * PETALS) / 2));
    const r = 12 + 46 * v ** 0.72 + 17 * v ** 4 * (0.45 + 0.55 * lobe);
    const y = 5 + 36 * v ** 1.7 * (0.72 + 0.28 * lobe) - 11 * v ** 7 * lobe;
    return [Math.cos(angle) * r, y, Math.sin(angle) * r];
  });
  const parts = [
    dyed(bowl, (_x, _y, _z, u, v) => {
      const stripe = Math.abs(((u * PETALS) % 1) - 0.5) < 0.05 + 0.03 * v;
      if (v < 0.34) return '#ffe9a8';
      return stripe && v < 0.86 ? '#d5124f' : v > 0.93 ? '#ffd0d8' : '#ff4f7e';
    }),
    dyed(ball(21, [0, 5, 0], [1, 0.42, 1], 18), '#ffc21e'),
  ];
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU + 0.3;
    const [cx, cz] = [Math.cos(angle), Math.sin(angle)];
    parts.push(
      dyed(
        skin(4, 6, (u, v) => {
          const half = 17 * Math.sin(Math.PI * (0.12 + 0.86 * v)) * (u * 2 - 1);
          const out = 30 + 62 * v;
          return [
            cx * out - cz * half,
            3 + 15 * Math.sin(v * 2.4) - Math.abs(u - 0.5) * 6,
            cz * out + cx * half,
          ];
        }),
        (_x, _y, _z, u) => (Math.abs(u - 0.5) < 0.1 ? '#9fdc5a' : '#1f9d55'),
      ),
    );
    // Stamens that quiver.
    const [sx, sz] = [Math.cos(angle + 0.6) * 15, Math.sin(angle + 0.6) * 15];
    parts.push(
      dyed(
        stem((v) => [sx * (0.5 + v * 0.6), 10 + 18 * v, sz * (0.5 + v * 0.6)], 1.4, 1, 4, 3),
        '#fff1c4',
      ),
      dyed(ball(3.4, [sx * 1.1, 29, sz * 1.1], [1, 0.8, 1], 6), '#ff8a00'),
    );
  }
  return together(parts);
};

const COLUMNS = 160;
const POLLEN = 1300;

export class ToysView implements Part {
  private readonly toys: Toys;
  private readonly cups: THREE.InstancedMesh;
  private readonly pads: THREE.InstancedMesh;
  private readonly mark: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly open: number[];
  private readonly winds: {
    uDrift: THREE.IUniform<number[]>;
    uStrength: THREE.IUniform<number[]>;
    tPath: THREE.IUniform<THREE.DataTexture>;
  };
  private readonly matrix = new THREE.Matrix4();
  private readonly place = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  constructor(scene: THREE.Scene, world: World) {
    this.toys = toysOf(world);
    const { cups, winds } = this.toys;
    const glaze = awake('#ffffff');
    glaze.vertexColors = true;
    glaze.side = THREE.DoubleSide;
    this.cups = new THREE.InstancedMesh(cupShape(), glaze, cups.length);
    this.cups.castShadow = this.cups.receiveShadow = true;
    this.cups.frustumCulled = false;
    // Its own shade on the floor, so that it shows on any colour.
    this.pads = new THREE.InstancedMesh(
      new THREE.CircleGeometry(98, 40).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xz / 98.;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec2 vAt; void main() { float r = length(vAt);
          gl_FragColor = vec4(.02, .16, .12, .42 * (1. - smoothstep(.45, 1., r))); }`,
      }),
      cups.length,
    );
    this.pads.frustumCulled = false;
    this.open = cups.map(({ isOpen }) => (isOpen ? 1 : 0));
    scene.add(this.cups, this.pads);

    const path = new Float32Array(COLUMNS * winds.length * 4);
    winds.forEach(({ points }, row) =>
      points.forEach(({ x, y, tx, ty }, i) => path.set([x, y, tx, ty], (row * COLUMNS + i) * 4)),
    );
    const texture = new THREE.DataTexture(path, COLUMNS, winds.length, THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    this.winds = {
      uDrift: { value: winds.map(() => 0) },
      uStrength: { value: winds.map(() => 0) },
      tPath: { value: texture },
    };
    scene.add(this.ribbons(), this.pollen());
    this.mark = landingMark();
    scene.add(this.mark);
  }

  /** The body of a wind on the floor: soft streaks of warm light that run its way. */
  private ribbons(): THREE.Mesh {
    const at: number[] = [];
    const flow: number[] = [];
    const index: number[] = [];
    this.toys.winds.forEach(({ points, half, step, isLoop }, which) => {
      const count = isLoop ? points.length + 1 : points.length;
      const first = at.length / 3;
      const across = 6;
      for (let i = 0; i < count; i++) {
        const { x, y, tx, ty } = points[i % points.length]!;
        for (let j = 0; j <= across; j++) {
          const off = ((j / across) * 2 - 1) * half * 1.12;
          const [px, py] = [x - ty * off, y + tx * off];
          at.push(px, heightAt(px, py) + 4, py);
          const end = isLoop ? 1 : clamp(Math.min(i, count - 1 - i) / 5, 0, 1);
          flow.push(i * step, (j / across) * 2 - 1, which, end);
          if (!i || !j) continue;
          const k = first + i * (across + 1) + j;
          index.push(k, k - across - 2, k - 1, k, k - across - 1, k - across - 2);
        }
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    geometry.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
    geometry.setIndex(index);
    const n = this.toys.winds.length;
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: this.winds,
      vertexShader: `attribute vec4 aFlow; varying vec4 vFlow; varying float vRun; varying float vBlow;
        uniform float uDrift[${n}]; uniform float uStrength[${n}];
        void main() { vFlow = aFlow; int w = int(aFlow.z + .5); vRun = aFlow.x - uDrift[w]; vBlow = uStrength[w] * aFlow.w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec4 vFlow; varying float vRun; varying float vBlow;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
          return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main() {
          float side = abs(vFlow.y);
          float body = 1. - smoothstep(.55, 1., side + .12 * (n(vec2(vRun * .02, vFlow.y)) - .5));
          float silk = smoothstep(.5, .82, n(vec2(vRun * .0062, vFlow.y * 4.6 + sin(vRun * .004) * .7)));
          float fine = smoothstep(.62, .85, n(vec2(vRun * .014 + 40., vFlow.y * 11.)));
          float light = max(silk, fine * .6);
          vec3 warm = mix(vec3(1., .7, .16), vec3(1., .97, .74), light);
          gl_FragColor = vec4(warm, vBlow * body * (.34 + .56 * light));
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 1;
    return mesh;
  }

  /** Grains of pollen and a few petals, tumbling along. Everything moves in the shader. */
  private pollen(): THREE.InstancedMesh {
    const random = seededRandom(77);
    const { winds } = this.toys;
    const long = winds.map(({ points, step }) => points.length * step);
    const whole = long.reduce((a, b) => a + b, 0);
    const seeds: number[] = [];
    winds.forEach((wind, w) => {
      const count = Math.floor((POLLEN * long[w]!) / whole);
      for (let i = 0; i < count; i++) {
        // Thickest in the middle.
        const off = (random() + random() - 1) * wind.half * 0.95;
        seeds.push(w, random() * long[w]!, off, random());
      }
    });
    const count = seeds.length / 4;
    const geometry = new THREE.IcosahedronGeometry(1, 0);
    geometry.setAttribute('iSeed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
    const n = winds.length;
    const material = patchShader(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        roughness: 0.55,
        emissive: '#ff9d00',
        emissiveIntensity: 0.3,
      }),
      {
        name: 'garden-pollen',
        uniforms: {
          ...this.winds,
          uLong: { value: long },
          uStep: { value: winds.map(({ step }) => step) },
          uLoop: { value: winds.map(({ isLoop }) => (isLoop ? 1 : 0)) },
        },
        vertex: {
          after: {
            common: `attribute vec4 iSeed; uniform sampler2D tPath; varying float vKind;
uniform float uDrift[${n}]; uniform float uStrength[${n}]; uniform float uLong[${n}]; uniform float uStep[${n}]; uniform float uLoop[${n}];
vec4 pathAt(float along, int w) {
  float count = floor(uLong[w] / uStep[w] + .5);
  float at = along / uStep[w];
  float i = floor(at);
  float next = uLoop[w] > .5 ? mod(i + 1., count) : min(i + 1., count - 1.);
  return mix(texelFetch(tPath, ivec2(int(i), w), 0), texelFetch(tPath, ivec2(int(next), w), 0), at - i);
}`,
            begin_vertex: `
  int w = int(iSeed.x + .5);
  float quick = .75 + .5 * iSeed.w;
  float along = mod(iSeed.y + uDrift[w] * quick, uLong[w]);
  vec4 here = pathAt(along, w);
  float end = uLoop[w] > .5 ? 1. : smoothstep(0., 90., along) * (1. - smoothstep(uLong[w] - 90., uLong[w], along));
  float bob = along * .021 + iSeed.w * 40.;
  float off = iSeed.z + 10. * sin(bob * .7);
  vKind = fract(iSeed.w * 7.3);
  bool isPetal = vKind > .86;
  float big = (isPetal ? 7.5 : 2.6 + 3.4 * fract(iSeed.w * 31.7)) * end * uStrength[w];
  vec3 grain = position * (isPetal ? vec3(1., .18, .62) : vec3(1.));
  float c = cos(bob * 1.7), s = sin(bob * 1.7);
  if (isPetal) grain.yx = mat2(c, -s, s, c) * grain.yx;
  /* Drawn out along the way it flies. */
  vec3 ahead = vec3(here.z, 0., here.w);
  grain += ahead * dot(position, ahead) * (isPetal ? 0. : .7);
  transformed = grain * big + vec3(here.x - here.w * off, 13. + 34. * iSeed.w + 9. * sin(bob), here.y + here.z * off);`,
          },
        },
        fragment: {
          after: {
            common: 'varying float vKind;',
            color_fragment:
              'diffuseColor.rgb = vKind > .86 ? vec3(1., .42, .52) : mix(vec3(1., .62, .05), vec3(1., .88, .35), fract(vKind * 5.));',
          },
        },
      },
    );
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, this.matrix.identity());
    mesh.frustumCulled = false;
    mesh.userData.isEverywhere = true;
    return mesh;
  }

  update({ world, time, dt, calm }: Frame): void {
    const { toys } = this;
    toys.winds.forEach(({ drift, strength }, i) => {
      this.winds.uDrift.value[i] = drift;
      this.winds.uStrength.value[i] = strength;
    });
    toys.cups.forEach((cup, i) => this.pose(cup, i, time, dt));
    for (const mesh of [this.cups, this.pads]) mesh.instanceMatrix.needsUpdate = true;

    const { mark } = this;
    const { flight } = toys;
    mark.visible = !!flight;
    if (!flight) return;
    const t = clamp(flight.since / flight.lasts, 0, 1);
    const r = flight.dives ? CUP.diveSplash : CUP.splash;
    mark.position.set(flight.to.x, heightAt(flight.to.x, flight.to.y) + 6, flight.to.y);
    mark.scale.setScalar(r);
    mark.material.uniforms.uT!.value = flight.dives ? 1 : t;
    mark.material.uniforms.uTime!.value = calm ? 0 : time;
    mark.visible = world.top.lift > 0;
  }

  private pose(cup: Cup, i: number, time: number, dt: number): void {
    const isUp = cup.isOpen && (!cup.isRim || cup.rest < 0.45);
    this.open[i]! += ((isUp ? 1 : 0) - this.open[i]!) * (1 - Math.exp(-7 * dt));
    const open = this.open[i]!;
    const breath = 0.035 * Math.sin(time * 2.1 + i * 1.7);
    // It gives under you, springs up past its height, and quivers.
    const held = cup.held >= 0 ? Math.sin(clamp(cup.held / CUP.holds, 0, 1) * Math.PI * 0.62) : 0;
    const spring = cup.flung ** 1.6 * Math.cos((1 - cup.flung) * 21);
    const [wide, tall] = [
      (0.4 + 0.6 * open) * (1 + breath + 0.16 * held - 0.24 * spring),
      (1.75 - 0.75 * open) * (1 - breath - 0.55 * held + 0.75 * spring),
    ];
    const lean = cup.to ? 0.1 : 0;
    const to = cup.to ? Math.atan2(cup.to.y - cup.y, cup.to.x - cup.x) : 0;
    this.euler.set(Math.sin(to) * lean, i, -Math.cos(to) * lean, 'XZY');
    this.turn.setFromEuler(this.euler);
    this.matrix.compose(
      this.place.set(cup.x, heightAt(cup.x, cup.y), cup.y),
      this.turn,
      this.size.set(wide, Math.max(0.2, tall), wide),
    );
    this.cups.setMatrixAt(i, this.matrix);
    this.matrix.makeScale(wide, 1, wide).setPosition(cup.x, heightAt(cup.x, cup.y) + 3, cup.y);
    this.pads.setMatrixAt(i, this.matrix);
  }
}

/** Where you will come down and how far the splash will reach: a ring that closes in on its middle. */
function landingMark(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `varying vec2 vAt; void main() { vAt = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vAt; uniform float uT; uniform float uTime;
        void main() {
          float r = length(vAt);
          float soft = fwidth(r) * 1.4;
          float turn = atan(vAt.y, vAt.x) + uTime * 1.6;
          /* A ring of petals at the edge of the splash. */
          float edge = .87 + .08 * abs(sin(turn * 4.));
          float rim = 1. - smoothstep(.028, .028 + soft, abs(r - edge));
          float close_ = mix(.92, .14, uT);
          float ring = 1. - smoothstep(.03, .03 + soft, abs(r - close_));
          float core = 1. - smoothstep(.1, .1 + soft, r);
          float ink = max(max(1. - smoothstep(.05, .05 + soft, abs(r - edge)), 1. - smoothstep(.05, .05 + soft, abs(r - close_))), 1. - smoothstep(.13, .13 + soft, r));
          float line = max(max(rim, ring), core);
          vec3 colour = mix(vec3(.25, .04, .12), vec3(1., .93, .72), line);
          gl_FragColor = vec4(colour, max(line, ink * .55) * .95 + .1 * (1. - smoothstep(.9, .95, r)));
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.material.depthTest = false;
  mesh.visible = false;
  mesh.renderOrder = 3;
  mesh.frustumCulled = false;
  return mesh;
}
