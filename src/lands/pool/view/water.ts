// The whirlpools: glowing water that goes round and down. Each pair has a colour, so that you can see where you will come
// out. The biggest of all is the one Gulp lies in.
import * as THREE from 'three';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { TIME, TINT_COLORS } from '../../../engine/view/index.ts';
import { TINTS } from '../../../engine/model/index.ts';
import type { Pool } from '../sim/index.ts';
import { WELL } from '../sim/index.ts';

const WIDE = 212;

export class Whirlpools implements Part {
  private readonly pool: Pool;
  private readonly eyes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly great: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly wake: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene, pool: Pool, hasGulp = true) {
    this.pool = pool;
    const disc = bowl(WIDE, 26);
    this.eyes = pool.wells.map(({ x, y, tint }, i) => {
      const mesh = new THREE.Mesh(
        disc,
        waterStuff(TINT_COLORS[TINTS[tint]!], WIDE, WELL.eye / WIDE, i % 2 ? -1 : 1),
      );
      mesh.position.set(x, 7, y);
      mesh.renderOrder = 1;
      scene.add(mesh);
      return mesh;
    });
    this.great = new THREE.Mesh(bowl(505, 34), waterStuff('#36d6e8', 505, 0.12, 1, 0.62));
    this.great.position.y = 5;
    this.great.renderOrder = 1;
    if (hasGulp) scene.add(this.great);
    // Where you are while nobody sees you.
    this.wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), wakeStuff());
    this.wake.visible = this.wake.frustumCulled = false;
    this.wake.renderOrder = 4;
    scene.add(this.wake);
  }

  update({ focus, calm }: Frame): void {
    const { pool } = this;
    this.eyes.forEach((mesh, i) => {
      const well = pool.wells[i]!;
      mesh.visible = Math.hypot(well.x - focus.x, well.y - focus.y) < 1900;
      mesh.material.uniforms.uGulp!.value = well.gulped;
      mesh.material.uniforms.uPace!.value = calm ? 0.4 : 1;
    });
    this.great.visible = Math.hypot(focus.x, focus.y) < 2000;
    this.great.material.uniforms.uGulp!.value = pool.breath;
    this.great.material.uniforms.uPace!.value = (calm ? 0.4 : 1) * (1 + 1.6 * pool.breath);
    const { dive } = pool;
    this.wake.visible = !!dive && dive.since < WELL.under;
    if (!dive || !this.wake.visible) return;
    const [from, to] = [pool.wells[dive.from]!, pool.wells[dive.to]!];
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    this.wake.position.set((from.x + to.x) / 2, 16, (from.y + to.y) / 2);
    this.wake.scale.set(Math.hypot(dx, dy), 1, 90);
    this.wake.rotation.y = -Math.atan2(dy, dx);
    this.wake.material.uniforms.uAt!.value = dive.since / WELL.under;
    (this.wake.material.uniforms.uTint!.value as THREE.Color).set(TINT_COLORS[TINTS[to.tint]!]);
  }
}

/** A flat disc: how deep it looks is in the paint. */
function bowl(r: number, rings: number): THREE.BufferGeometry {
  return new THREE.RingGeometry(0.5, r, 96, rings).rotateX(-Math.PI / 2);
}

function waterStuff(
  tint: string,
  wide: number,
  eye: number,
  way: number,
  strength = 1,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: TIME,
      uTint: { value: new THREE.Color(tint) },
      uEye: { value: eye },
      uWay: { value: way },
      uGulp: { value: 0 },
      uPace: { value: 1 },
      uFull: { value: strength },
      uWide: { value: wide },
    },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uTime, uEye, uWay, uGulp, uPace, uFull, uWide;
uniform vec3 uTint;
varying vec2 vAt;
float arms(vec2 at, float scale) {
  float r = length(at) / scale;
  float turn = atan(at.y, at.x);
  // The nearer the eye, the tighter it winds.
  float wound = turn * 3. * uWay + 9.5 * log(r + .06) + uTime * uPace * 3.4;
  float wave = sin(wound) * .5 + .5;
  float small = sin(turn * 7. * uWay + 17. * log(r + .05) + uTime * uPace * 5.2) * .5 + .5;
  return wave * .75 + small * .25;
}
void main() {
  float scale = uWide;
  float r = length(vAt) / scale;
  float h = arms(vAt, scale);
  float e = scale * .012;
  vec2 slope = vec2(arms(vAt + vec2(e, 0.), scale) - h, arms(vAt + vec2(0., e), scale) - h);
  vec3 n = normalize(vec3(-slope.x * 3.4, 1., -slope.y * 3.4) + vec3(-vAt.x, 0., -vAt.y) / scale * .55 * (1. - r));
  // One moon, far and high, and a rim of light from behind.
  vec3 moon = normalize(vec3(.28, .72, -.62));
  vec3 eyeWay = normalize(vec3(0., .8, .6));
  float shine = pow(max(0., dot(n, normalize(moon + eyeWay))), 90.);
  // The water is the same everywhere. The colour of the pair is in its crests and round its eye.
  vec3 lit = mix(uTint, vec3(1.), .12);
  vec3 col = mix(vec3(.0, .035, .12), vec3(.0, .42, .56), smoothstep(.1, .7, h) * smoothstep(0., .5, r));
  col = mix(col, lit, smoothstep(.55, .84, h) * smoothstep(uEye * .8, uEye * 2., r) * .92);
  float foam = smoothstep(.86, .93, h) * smoothstep(uEye * .9, uEye * 2.4, r);
  col = mix(col, vec3(.93, 1., 1.), foam * .85);
  // The way down: a dark round hole with a bright lip.
  float hole = 1. - smoothstep(uEye * .72, uEye * .98, r);
  col = mix(col, vec3(.005, .01, .04), hole);
  float lip = exp(-pow((r - uEye * 1.08) / (uEye * .16), 2.));
  col += (lit * 1.5 + .12) * lip * (.75 + .25 * sin(uTime * 3.));
  col += vec3(1., .98, .9) * shine * (1. - hole) * 1.5;
  float ring = 1. - smoothstep(0., .09, abs(r - (1. - uGulp) * 1.05));
  col += (lit + .4) * ring * uGulp * 1.2;
  float alpha = (1. - smoothstep(.72 + .04 * sin(atan(vAt.y, vAt.x) * 6. + uTime), 1., r)) * mix(uFull, 1., max(hole, lip));
  alpha = max(alpha, foam * (1. - smoothstep(.85, 1., r)) * uFull);
  gl_FragColor = vec4(col, clamp(alpha, 0., 1.));
  #include <colorspace_fragment>
}`,
  });
}

function wakeStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uAt: { value: 0 }, uTint: { value: new THREE.Color() } },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
uniform float uAt;
uniform vec3 uTint;
varying vec2 vAt;
void main() {
  float head = uAt * uAt * (3. - 2. * uAt);
  float behind = head - vAt.x;
  float tail = smoothstep(-.02, .01, behind) * exp(-behind * 4.5);
  float across = abs(vAt.y - .5) * 2.;
  float body = 1. - smoothstep(.35 - .3 * behind, .75, across);
  vec3 col = mix(uTint, vec3(1.), .35 + .5 * (1. - across));
  gl_FragColor = vec4(col, tail * body);
  #include <colorspace_fragment>
}`,
  });
}
