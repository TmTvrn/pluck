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

/** A wash that closes in while aiming; once locked, larger fewer bold chevrons with a dark keyline and light outer rim. */
const LANE = /* glsl */ `
varying vec2 vAt;
uniform vec3 uColor;
uniform float uHalf, uAim, uLock, uTime, uReach;
void main() {
  float across = abs(vAt.y);
  float isLocked = step(.0001, uLock);
  float ease = 1. - (1. - uAim) * (1. - uAim);
  float rail = mix(uHalf * ${WIDER.toFixed(1)}, uHalf, ease);
  float soft = fwidth(vAt.y) + .65;

  // While it aims, a soft wash that is densest at its edges closes in. Never two dark dashed lines: those make a railway.
  float guide = (1. - isLocked) * smoothstep(rail - 26., rail, across) * (1. - smoothstep(rail - soft, rail + soft, across)) * .5;

  // Soft translucent tint showing the exact harm width once locked.
  float inside = 1. - smoothstep(rail - soft, rail + soft, across);

  // Larger, fewer, sharply angled V-chevrons running alone across the exact harm width.
  float step_ = max(112., rail * 2.55);
  float slope = max(1.15, 54. / max(rail, 16.));
  float phase = (vAt.x + across * slope) / step_;
  float chevron = fract(phase);
  float span = 1. - smoothstep(rail - soft * 1.4, rail + soft * 0.5, across);
  float body = smoothstep(.07, .115, chevron) * (1. - smoothstep(.335, .38, chevron)) * span;
  // Crisp dark keyline hugging the chevron body (reads on white porcelain).
  float darkMask = smoothstep(.025, .072, chevron) * (1. - smoothstep(.378, .425, chevron))
    * (1. - smoothstep(rail + 1.0, rail + 4.0, across));
  // Bright luminous light outer rim outside the dark keyline (reads on deep blue/violet paint).
  float lightMask = smoothstep(.0, .035, chevron) * (1. - smoothstep(.42, .465, chevron))
    * (1. - smoothstep(rail + 3.6, rail + 6.8, across));
  float lit = step(floor(phase) * step_, uLock * uReach * 1.08);

  float isBlast = step(60., uHalf);
  float unlitAlpha = mix(.56, .8, isBlast);
  float washAlpha = inside * mix(.15, mix(.16, mix(.24, .34, isBlast), uLock), isLocked);
  float chevAlpha = body * mix(.74, mix(unlitAlpha, 1., lit), isLocked);
  float keyStrength = mix(.78, mix(.82, .98, lit), isLocked);
  float darkAlpha = max(0., darkMask - body) * keyStrength;
  float lightAlpha = max(0., lightMask - darkMask) * keyStrength * .84;
  float alpha = max(max(guide, washAlpha), max(chevAlpha, max(darkAlpha, lightAlpha)));

  vec3 baseCol = mix(uColor * mix(.85, .74, isBlast), uColor, lit);
  vec3 color = mix(baseCol, vec3(1., .97, .9), body * isLocked * lit * .36);
  // Layer dark keyline then bright light outer rim for unmistakable readability on white, blue, and flying pieces.
  color = mix(color, vec3(.1, .06, .16), clamp(darkAlpha * 1.15, 0., .95));
  color = mix(color, vec3(1., .99, .95), clamp(lightAlpha * 1.15, 0., .92) * (1. - clamp(darkAlpha * 2., 0., 1.)));
  alpha *= smoothstep(uReach, uReach * .8, vAt.x) * smoothstep(0., 50., vAt.x);
  gl_FragColor = vec4(color, alpha * mix(.95, 1., isLocked));
  #include <colorspace_fragment>
}`;

/** A ring of marks on the ground: segments that fill as the time runs out, or arrows that run round it, with dark keyline & light outer rim. */
const CIRCLE = /* glsl */ `
varying vec2 vAt;
uniform vec3 uColor;
uniform float uR, uThick, uCount, uFill, uArrow, uTime;
void main() {
  float r = length(vAt);
  float turn = atan(vAt.y, vAt.x) / 6.2831853 + .5;
  float off = abs(r - uR);
  float soft = fwidth(r) + .45;
  float place = turn * uCount;
  float gap = 8. * uCount / (6.2831853 * uR);
  float cell = fract(place);
  float segment = smoothstep(gap * .5, gap * .5 + .025, cell) * (1. - smoothstep(1. - gap * .5 - .025, 1. - gap * .5, cell));
  float segDark = smoothstep(gap * .25, gap * .25 + .025, cell) * (1. - smoothstep(1. - gap * .25 - .025, 1. - gap * .25, cell));
  float lit = step(floor(place) + .5, uFill * uCount);
  float body = 1. - smoothstep(uThick - soft, uThick + soft, off);
  float darkRing = 1. - smoothstep(uThick + 1.4, uThick + 3.8, off);
  float lightRing = 1. - smoothstep(uThick + 3.6, uThick + 6.4, off);

  float fillMask = body * segment;
  float darkMask = max(0., darkRing * segDark - fillMask);
  float lightMask = max(0., lightRing * segDark - darkRing * segDark);
  float bodyAlpha = fillMask * mix(.58, 1., lit);
  float darkAlpha = darkMask * mix(.72, .95, lit);
  float lightAlpha = lightMask * mix(.5, .82, lit);
  float alpha = max(bodyAlpha, max(darkAlpha, lightAlpha));

  if (uArrow != 0.) {
    float run = fract(turn * uCount - uArrow * (uTime * 1.6 + off / uThick * .16));
    float arrow = smoothstep(.0, .05, run) * (1. - smoothstep(.36, .42, run));
    float arrowDark = smoothstep(.0, .03, run) * (1. - smoothstep(.4, .46, run));
    bodyAlpha = arrow * body;
    darkAlpha = max(0., arrowDark * darkRing - bodyAlpha) * .88;
    lightAlpha = max(0., arrowDark * lightRing - arrowDark * darkRing) * .68;
    alpha = max(bodyAlpha, max(darkAlpha, lightAlpha));
  }

  vec3 col = mix(uColor * .82, mix(uColor, vec3(1., .96, .88), .28), lit);
  col = mix(col, vec3(.1, .06, .16), clamp(darkAlpha * 1.2, 0., .95));
  col = mix(col, vec3(1., .99, .95), clamp(lightAlpha * 1.15, 0., .9) * (1. - clamp(darkAlpha * 2., 0., 1.)));
  gl_FragColor = vec4(col, alpha);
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
      this.circle({
        x: boss.x + cos * away,
        y: boss.y + sin * away,
        r,
        color,
        count: 6,
        fill: t,
        thick: 5.5,
      });
      if (boss.act === 'comet' || boss.act === 'blast')
        this.circle({ x: boss.x, y: boss.y, r: 134, color, count: 6, fill: t, thick: 12 });
    }
    // Your moment: its mouth is open for as long as this ring is lit.
    if (boss.open > 0) {
      const fill = boss.open / BOSS.openCaught;
      // Outside its shield, or the shield would hide it.
      const r = (boss.rings.at(-1)?.r ?? 74) + 60;
      this.circle({ x: boss.x, y: boss.y, r, color: '#1ec492', count: 12, fill, thick: 9 });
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
    uniforms.uSize!.value.setScalar((r + thick + 10) * 2);
    uniforms.uColor!.value.set(color);
    Object.entries({ uR: r, uThick: thick, uCount: count, uFill: fill, uArrow: arrow }).forEach(
      ([name, value]) => (uniforms[name]!.value = value),
    );
    mesh.position.set(x, HEIGHT + 1, y);
  }
}
