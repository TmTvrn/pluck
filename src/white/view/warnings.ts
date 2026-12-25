// What the ground shows before anything comes. The rule from Star Castle: every threat has a colour of its own, the mark
// is exactly as wide as the harm, and once it locks it never moves again.
//   orange: shots. violet: the comet, which goes through everything. red: the big one. lime: the rings turning. gold: a ring growing.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { Boss, BossAct } from '../model/index.ts';
import { BOSS, MOVE } from '../sim/index.ts';
import { TIME } from './materials.ts';
import type { Frame, Part } from './part.ts';

const COLORS: Record<BossAct, string> = {
  shot: '#ff6414',
  fan: '#ff6414',
  motes: '#ff2f7d',
  comet: '#8a2bff',
  blast: '#ff1533',
};
const HALVES: Record<BossAct, number> = { shot: 21, fan: 21, motes: 17, comet: 46, blast: BOSS.blastHalf };
const REACH = 1150;
const HEIGHT = 13;
/** Room round a lane for the rails to close in from. */
const WIDER = 2.6;
const LANES = 5;
const CIRCLES = 6;

const VERTEX = /* glsl */ `
varying vec2 vAt;
uniform vec2 uSize;
void main() {
  vAt = position.xz * uSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uSize.x, position.y, position.z * uSize.y, 1.);
}`;

/** Rails that close in to the true width while it aims; then solid walls, and chevrons lighting one by one until it comes. */
const LANE = /* glsl */ `
varying vec2 vAt;
uniform vec3 uColor;
uniform float uHalf, uAim, uLock, uTime, uReach;
void main() {
  float across = abs(vAt.y);
  float isLocked = step(.0001, uLock);
  float ease = 1. - (1. - uAim) * (1. - uAim);
  float rail = mix(uHalf * ${WIDER.toFixed(1)}, uHalf, ease);
  float soft = fwidth(vAt.y) + .6;
  float dash = max(isLocked, smoothstep(.0, .08, abs(fract(vAt.x / 44. - uTime * 1.2) - .5) - .18));
  float thick = mix(3.6, 6.2, isLocked);
  float wall = (1. - smoothstep(thick - soft, thick + soft, abs(across - rail))) * dash;
  float rim = 1. - smoothstep(thick + 2.5, thick + 6.5, abs(across - rail));
  float inside = 1. - smoothstep(rail - soft, rail + soft, across);
  float step_ = 64.;
  float chevron = fract((vAt.x + across * .9) / step_);
  float mark = smoothstep(.0, .06, chevron) * (1. - smoothstep(.36, .42, chevron)) * (1. - smoothstep(rail * .66, rail * .76, across));
  float lit = step(floor((vAt.x + across * .9) / step_) * step_, uLock * uReach * 1.05);
  float middle = (1. - isLocked) * (1. - smoothstep(1.8, 3.4, across)) * dash;
  float alpha = max(max(wall, middle * .85), inside * isLocked * mix(.26, .54, uLock));
  alpha = max(alpha, mark * isLocked * mix(.22, 1., lit));
  vec3 color = mix(uColor, vec3(1., .97, .88), max(wall * isLocked * uLock * .55, mark * lit * .32));
  color = mix(color, uColor * .2, (rim - wall) * mix(.45, .9, isLocked));
  alpha = max(alpha, rim * mix(.35, .68, isLocked));
  alpha *= smoothstep(uReach, uReach * .8, vAt.x) * smoothstep(0., 50., vAt.x);
  gl_FragColor = vec4(color, alpha * mix(.8, 1., isLocked));
  #include <colorspace_fragment>
}`;

/** A ring of marks on the ground: segments that fill as the time runs out, or arrows that run round it. */
const CIRCLE = /* glsl */ `
varying vec2 vAt;
uniform vec3 uColor;
uniform float uR, uThick, uCount, uFill, uArrow, uTime;
void main() {
  float r = length(vAt);
  float turn = atan(vAt.y, vAt.x) / 6.2831853 + .5;
  float off = abs(r - uR);
  float soft = fwidth(r) + .4;
  float place = turn * uCount;
  float gap = 7. * uCount / (6.2831853 * uR);
  float cell = fract(place);
  float segment = smoothstep(gap * .5, gap * .5 + .03, cell) * (1. - smoothstep(1. - gap * .5 - .03, 1. - gap * .5, cell));
  float lit = step(floor(place) + .5, uFill * uCount);
  float body = 1. - smoothstep(uThick - soft, uThick + soft, off);
  float rim = 1. - smoothstep(uThick + 2., uThick + 4.5, off);
  float alpha = max(body * mix(.35, 1., lit), rim * .4) * segment;
  if (uArrow != 0.) {
    float run = fract(turn * uCount - uArrow * (uTime * 1.6 + off / uThick * .16));
    float arrow = smoothstep(.0, .05, run) * (1. - smoothstep(.36, .42, run));
    alpha = max(arrow * body, arrow * rim * .5);
  }
  gl_FragColor = vec4(mix(uColor * .3, uColor, body), alpha);
  #include <colorspace_fragment>
}`;

type Mark = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

function mark(fragmentShader: string, geometry: THREE.PlaneGeometry, names: readonly string[]): Mark {
  const uniforms: Record<string, THREE.IUniform> = {
    uSize: { value: new THREE.Vector2() },
    uColor: { value: new THREE.Color() },
    uTime: TIME,
  };
  for (const name of names) uniforms[name] = { value: 0 };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

interface Circle {
  x: number;
  y: number;
  r: number;
  color: string;
  thick?: number;
  count?: number;
  fill?: number;
  arrow?: number;
}

export class Warnings implements Part {
  private readonly lanes: Mark[];
  private readonly circles: Mark[];
  private used = 0;

  constructor(scene: THREE.Scene) {
    const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0);
    const square = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const laneNames = ['uHalf', 'uAim', 'uLock', 'uReach'];
    this.lanes = Array.from({ length: LANES }, () => mark(LANE, strip, laneNames));
    this.circles = Array.from({ length: CIRCLES }, () =>
      mark(CIRCLE, square, ['uR', 'uThick', 'uCount', 'uFill', 'uArrow']),
    );
    scene.add(...this.lanes, ...this.circles);
  }

  update({ world: { boss, top } }: Frame): void {
    this.used = 0;
    this.showLanes(boss);
    const color = COLORS[boss.act];
    if (boss.mood === 'warning' && boss.lanes.length) {
      const t = clamp(boss.since / BOSS.warn[boss.act], 0, 1);
      // Closes on where you are; locked, it stays where the lane passes and fills until the moment it comes.
      const away = Math.hypot(top.x - boss.x, top.y - boss.y);
      const [cos, sin] = [Math.cos(boss.gaze), Math.sin(boss.gaze)];
      const r = HALVES[boss.act] + MOVE.r + 62 * (1 - t);
      this.circle({ x: boss.x + cos * away, y: boss.y + sin * away, r, color, count: 6, fill: t, thick: 4 });
      if (boss.act === 'comet' || boss.act === 'blast')
        this.circle({ x: boss.x, y: boss.y, r: 134, color, count: 5, fill: t, thick: 7 });
    }
    if (boss.growIn >= 0) {
      const fill = 1 - boss.growIn / BOSS.ringWarn;
      const r = BOSS.ringRadii[boss.rings.length]!;
      this.circle({ x: boss.x, y: boss.y, r, color: '#ffae00', count: BOSS.arcs, fill, thick: 5 });
    }
    if (boss.wounds && boss.rings.length && boss.turnIn < BOSS.turnWarn && boss.mood !== 'freed')
      for (const ring of boss.rings) {
        const count = Math.round(ring.r / 22);
        const mark = {
          x: boss.x,
          y: boss.y,
          r: ring.r + 46,
          color: '#6fd400',
          count,
          arrow: -boss.way,
          thick: 9,
        };
        this.circle(mark);
      }
    this.circles.forEach((mesh, i) => (mesh.visible = i < this.used));
  }

  private showLanes(boss: Boss): void {
    this.lanes.forEach((mesh, i) => {
      const lane = boss.lanes[i];
      mesh.visible = lane !== undefined;
      if (lane === undefined) return;
      const { act } = boss;
      const half = HALVES[act];
      const aimFor = BOSS.warn[act] - BOSS.locked[act];
      const { uniforms } = mesh.material;
      uniforms.uSize!.value.set(REACH, (half * WIDER + 12) * 2);
      uniforms.uColor!.value.set(COLORS[act]);
      uniforms.uHalf!.value = half;
      uniforms.uReach!.value = REACH;
      uniforms.uAim!.value = clamp(boss.since / aimFor, 0, 1);
      const locked = boss.shotsLeft > 0 ? 1 : (boss.since - aimFor) / BOSS.locked[act];
      uniforms.uLock!.value = boss.isLocked ? clamp(locked, 0.001, 1) : 0;
      mesh.position.set(boss.x, HEIGHT, boss.y);
      mesh.rotation.y = -lane;
    });
  }

  private circle({ x, y, r, color, thick = 5, count = 6, fill = 1, arrow = 0 }: Circle): void {
    const mesh = this.circles[this.used++];
    if (!mesh) return;
    const { uniforms } = mesh.material;
    uniforms.uSize!.value.setScalar((r + thick + 6) * 2);
    uniforms.uColor!.value.set(color);
    Object.entries({ uR: r, uThick: thick, uCount: count, uFill: fill, uArrow: arrow }).forEach(
      ([name, value]) => (uniforms[name]!.value = value),
    );
    mesh.position.set(x, HEIGHT + 1, y);
  }
}
