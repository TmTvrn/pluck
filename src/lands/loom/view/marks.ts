// What the Loom paints on the floor before something lands there: a circle exactly as wide as the harm, that fills as time
// runs out and stops moving once it is fixed; and the way a hoop will go, with a mint door at every gap.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { MOVE } from '../../../engine/sim/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { POMPON, TAILOR, WEAVER, riderOf } from '../sim/index.ts';
import type { Weaver } from '../sim/index.ts';

const VERTEX = `
attribute vec4 aMark;
attribute vec4 aKind;
varying vec2 vAt;
varying vec4 vMark, vKind;
void main() {
  vMark = aMark; vKind = aKind;
  vec2 size = vec2(aMark.z + 14., (aKind.x > .5 && aKind.x < 1.5 ? aKind.w : aMark.z) + 14.);
  vAt = position.xz * size;
  float c = cos(aKind.z), s = sin(aKind.z);
  vec2 at = vec2(vAt.x * c - vAt.y * s, vAt.x * s + vAt.y * c) + aMark.xy;
  gl_Position = projectionMatrix * viewMatrix * vec4(at.x, 13., at.y, 1.);
}`;

/** Kind 0: a circle. 1: a lane. 2: the doors of a hoop. */
const FRAGMENT = `
varying vec2 vAt;
varying vec4 vMark, vKind;
uniform float uTime;
const vec3 HOT = vec3(1., .36, .06), DARK = vec3(.09, .04, .16), PALE = vec3(1., .96, .86), MINT = vec3(.12, .9, .62);
void main() {
  float fill = vMark.w, isLocked = vKind.y;
  vec4 paint = vec4(0.);
  if (vKind.x < .5) {
    float r = length(vAt), all = vMark.z;
    float soft = fwidth(r) + .5;
    float inside = 1. - smoothstep(all - soft, all + soft, r);
    float rim = smoothstep(all - 11., all - 9., r) * inside;
    float dark = smoothstep(all - soft, all, r) * (1. - smoothstep(all + 3., all + 4.5, r));
    float pale = smoothstep(all + 3., all + 4.5, r) * (1. - smoothstep(all + 8., all + 10., r));
    // It fills from the middle out, in stitches while it still follows you.
    float full = 1. - smoothstep(all * fill - soft, all * fill + soft, r);
    float turn = atan(vAt.y, vAt.x) / 6.2831853 + uTime * .12;
    float stitch = mix(smoothstep(.16, .22, abs(fract(turn * 18.) - .5)), 1., isLocked);
    paint = vec4(HOT, inside * mix(.2, .3, isLocked) + full * mix(.22, .42, isLocked));
    paint = mix(paint, vec4(mix(HOT, PALE, .35 * isLocked), 1.), rim * stitch);
    paint = mix(paint, vec4(DARK, .9), dark);
    paint = mix(paint, vec4(PALE, .85 * mix(stitch, 1., isLocked)), pale);
  } else if (vKind.x < 1.5) {
    // Long as it goes, wide as it hurts: a running seam.
    float across = abs(vAt.y), half_ = vKind.w, soft = fwidth(vAt.y) + .5;
    float inside = 1. - smoothstep(half_ - soft, half_ + soft, across);
    float ends = 1. - smoothstep(vMark.z - 4., vMark.z, abs(vAt.x));
    float run = fract((vAt.x + vMark.z) / 74. + across / 74. - uTime * 1.4);
    float arrow = smoothstep(.0, .06, run) * (1. - smoothstep(.42, .48, run));
    float lit = step((vAt.x + vMark.z) / (2. * vMark.z), fill);
    paint = vec4(HOT, inside * (.2 + .2 * lit + arrow * mix(.4, .6, isLocked)));
    float edge = smoothstep(half_ - 1., half_ + 1., across) * (1. - smoothstep(half_ + 5., half_ + 7., across));
    paint = mix(paint, vec4(PALE, .7), edge);
    paint.a *= ends;
  } else {
    float r = length(vAt), turn = atan(vAt.y, vAt.x);
    float from = vKind.w, count = floor(vKind.y / 10.), half_ = fract(vKind.y);
    float cell = 6.2831853 / count;
    float off = abs(mod(turn + cell * .5, cell) - cell * .5);
    float across = (half_ - off) * r;
    float inside = smoothstep(-1., 1., across) * step(from, r) * (1. - smoothstep(vMark.z - 130., vMark.z, r));
    // The doors: arrows of mint running outward with the hoop.
    float run = fract((r - off * r * .7) / 96. - uTime * 1.1);
    float arrow = smoothstep(.0, .06, run) * (1. - smoothstep(.36, .42, run));
    float edge = 1. - smoothstep(3., 5., abs(across));
    paint = vec4(MINT, inside * (.1 + .3 * arrow) * fill);
    paint = mix(paint, vec4(MINT, .9 * fill), edge * step(from, r) * (1. - smoothstep(vMark.z - 130., vMark.z, r)));
    // And where it hurts: a wash the hoop will sweep, closing in on the start.
    float ring = 1. - smoothstep(7., 9., abs(r - from));
    paint = mix(paint, vec4(HOT, .95 * fill), ring * step(across, 0.));
    paint.a = max(paint.a, .13 * fill * step(across, 0.) * step(from, r) * (1. - smoothstep(vMark.z - 200., vMark.z, r)));
    if (inside < .01 && ring < .01) paint.rgb = HOT;
  }
  if (paint.a < .01) discard;
  gl_FragColor = paint;
  #include <colorspace_fragment>
}`;

const MOST = 24;

export class Marks implements Part {
  private readonly weaver: Pick<Weaver, 'feet' | 'hoops'>;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly marks = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private readonly kinds = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  private count = 0;

  constructor(scene: THREE.Scene, weaver: Pick<Weaver, 'feet' | 'hoops'>) {
    this.weaver = weaver;
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const shape = new THREE.InstancedBufferGeometry();
    shape.setAttribute('position', flat.getAttribute('position'));
    shape.setIndex(flat.index);
    shape.setAttribute('aMark', this.marks);
    shape.setAttribute('aKind', this.kinds);
    this.mesh = new THREE.Mesh(
      shape,
      new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: { uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  private put(mark: readonly number[], kind: readonly number[]): void {
    if (this.count >= MOST) return;
    this.marks.set(mark, this.count * 4);
    this.kinds.set(kind, this.count++ * 4);
  }

  update({ world, time }: Frame): void {
    this.count = 0;
    for (const foot of this.weaver.feet) {
      if (foot.does !== 'aim' && foot.does !== 'fall') continue;
      const fill = foot.does === 'fall' ? 1 : clamp(foot.since / WEAVER.stampWarn, 0, 1);
      this.put(
        [foot.to.x, foot.to.y, WEAVER.stamp, fill],
        [0, foot.isLocked || foot.does === 'fall' ? 1 : 0, 0, 0],
      );
    }
    for (const hoop of this.weaver.hoops) {
      const isOut = hoop.since > WEAVER.hoopWarn;
      const fill = isOut
        ? clamp(1.6 - (hoop.r - WEAVER.hoopFrom) / 330, 0, 1)
        : clamp(hoop.since / 0.25, 0, 1);
      this.put(
        [0, 0, WEAVER.hoopTo, fill],
        [2, hoop.gaps.length * 10 + hoop.half, hoop.gaps[0]!, isOut ? hoop.r : WEAVER.hoopFrom],
      );
    }
    for (const foe of world.foes) {
      if (foe.kind === 'pompon') {
        const { does, mark, since, isLocked } = riderOf(world, foe);
        if (does === 'warn' || does === 'drop')
          this.put(
            [mark.x, mark.y, POMPON.hits, does === 'drop' ? 1 : clamp(since / POMPON.warn, 0, 1)],
            [0, isLocked ? 1 : 0, 0, 0],
          );
        else if (does === 'fall')
          // Yours, this one: how far its stuffing will go.
          this.put([mark.x, mark.y, POMPON.bursts, clamp(since / POMPON.falls, 0, 1)], [0, 0, 0, 0]);
      } else if (foe.kind === 'tailor' && foe.mood === 'warning') {
        const { to } = riderOf(world, foe);
        if (!to) continue;
        const long = Math.hypot(to.x - foe.x, to.y - foe.y);
        this.put(
          [(foe.x + to.x) / 2, (foe.y + to.y) / 2, long / 2, clamp(foe.since / TAILOR.warn, 0, 1)],
          [
            1,
            foe.since > TAILOR.warn - TAILOR.locked ? 1 : 0,
            Math.atan2(to.y - foe.y, to.x - foe.x),
            TAILOR.half + MOVE.r * 0.4,
          ],
        );
      }
    }
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.material.uniforms.uTime!.value = time;
    this.marks.needsUpdate = this.kinds.needsUpdate = true;
  }
}
