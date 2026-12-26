// The Bud's great sigh, seen on the floor: streaks that run in to it while it breathes in, and out to the rim when it blows.
import * as THREE from 'three';
import type { Frame, Part } from '../../../engine/view/index.ts';
import type { Flower } from '../sim/index.ts';
import { BUD } from '../sim/index.ts';

export class Breath implements Part {
  private readonly flower: Flower;
  private readonly uniforms = { uIn: { value: 0 }, uOut: { value: 0 }, uRun: { value: 0 } };
  private readonly mesh: THREE.Mesh;

  constructor(scene: THREE.Scene, flower: Flower) {
    this.flower = flower;
    this.mesh = new THREE.Mesh(
      new THREE.RingGeometry(150, 830, 96, 1).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader: `varying vec2 vAt; void main() { vAt = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec2 vAt; uniform float uIn; uniform float uOut; uniform float uRun;
          float h(float n) { return fract(sin(n * 127.1) * 43758.5453); }
          void main() {
            float r = length(vAt);
            float turn = atan(vAt.y, vAt.x) / 6.2831853 + .5;
            float all = 0.;
            /* Two rings of long soft drops. */
            for (int k = 0; k < 2; k++) {
              float count = k == 0 ? 34. : 52.;
              float slot = floor(turn * count + float(k) * .5);
              float across = abs(fract(turn * count + float(k) * .5) - .5) / count * 6.2831853 * r;
              float along = fract((r - uRun) / 330. + h(slot + float(k) * 71.));
              float body = smoothstep(0., .5, along) * (1. - smoothstep(.72, .8, along));
              all = max(all, body * (1. - smoothstep(4., 9. + 5. * h(slot), across)));
            }
            float near_ = smoothstep(150., 260., r) * (1. - smoothstep(740., 830., r));
            vec3 colour = mix(vec3(1., .6, .16), vec3(1., .97, .82), uOut);
            gl_FragColor = vec4(colour, all * near_ * (uIn * .62 + uOut * .85));
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.mesh.position.y = 7;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  update({ dt }: Frame): void {
    const { sigh } = this.flower;
    const { uIn, uOut, uRun } = this.uniforms;
    const isOut = sigh >= BUD.sighWarn;
    const share = 1 - Math.exp(-9 * dt);
    uIn.value += ((sigh >= 0 && !isOut ? 1 : 0) - uIn.value) * share;
    uOut.value += ((isOut ? 1 : 0) - uOut.value) * share;
    uRun.value += (isOut ? 1250 : -420) * dt;
    this.mesh.visible = uIn.value + uOut.value > 0.02;
  }
}
