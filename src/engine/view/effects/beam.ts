// The big one: a roaring beam of light and stolen colour with torn edges, a broad strip on the floor and a round core in it.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { BOSS } from '../../sim/index.ts';
import { TIME } from '../materials.ts';
import type { Frame } from '../part.ts';

const LONG = 1200;

const BEAM_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Magnificent roaring blast beam: deep warning-red torn outer jacket, stolen royal blue & violet pouring inside, white-hot core. */
const BEAM_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform float uCalm;

void main() {
  float across = abs(vUv.y - 0.5) * 2.0; // 0 center, 1 outer edge
  float along = vUv.x; // 0 at mouth, 1 far end
  float speed = mix(24.0, 7.0, uCalm);
  float flow = along * 15.0 - uTime * speed;

  // Torn, roaring plasma edge distortion so the beam never looks like a straight strip.
  float tear =
    0.12 * sin(along * 26.0 - uTime * speed * 1.3 + vUv.y * 9.0) +
    0.065 * cos(along * 47.0 - uTime * speed * 1.9 - vUv.y * 14.0);
  float tornAcross = across + tear * smoothstep(0.15, 0.85, across);

  float wave = 0.5 + 0.5 * sin(flow + sin(across * 9.0 + uTime * 8.0) * 1.5);
  float core = 1.0 - smoothstep(0.0, 0.23 + 0.05 * wave, tornAcross);
  float innerBand = (1.0 - smoothstep(0.18, 0.62, tornAcross)) * smoothstep(0.08, 0.24, tornAcross);
  float edge = 1.0 - smoothstep(0.62, 0.97, tornAcross);

  // Outside: deep warning crimson-red matching the blast warning (#ff1533), never orange or pastel pink.
  vec3 outerRed = mix(vec3(0.95, 0.025, 0.11), vec3(0.58, 0.008, 0.07), smoothstep(0.58, 0.94, tornAcross));

  // Inside: vivid stolen royal blue and electric violet ribbons surging outward from Still's mouth.
  float swirlA = 0.5 + 0.5 * sin(along * 19.0 - uTime * speed * 0.9 + vUv.y * 15.0);
  float swirlB = 0.5 + 0.5 * cos(along * 29.0 - uTime * speed * 1.35 - vUv.y * 11.0);
  vec3 stolenCore = mix(vec3(0.04, 0.36, 1.0), vec3(0.46, 0.07, 1.0), swirlA);
  stolenCore = mix(stolenCore, vec3(0.12, 0.62, 1.0), swirlB * 0.42);

  float muzzle = exp(-along * 6.5) * (1.0 - across * 0.55);
  vec3 col = mix(outerRed, stolenCore, clamp(innerBand * 1.25, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.98, 1.0), clamp(core + muzzle * 0.88, 0.0, 1.0));
  col *= 1.06 + (core * 0.85 + muzzle * 0.95 + wave * 0.22);

  float endFade = smoothstep(1.0, 0.84, along) * smoothstep(0.0, 0.025, along);
  float alpha = clamp((edge * 0.96 + muzzle * 0.45) * endFade * uFade, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

export class Beam {
  private readonly group = new THREE.Group();
  private readonly stuff = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: TIME, uFade: { value: 0 }, uCalm: { value: 0 } },
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
  });
  private readonly core: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    const strip = new THREE.PlaneGeometry(LONG, BOSS.blastHalf * 2.3)
      .rotateX(-Math.PI / 2)
      .translate(LONG / 2, 0, 0);
    const pipe = new THREE.CylinderGeometry(
      BOSS.blastHalf * 0.42,
      BOSS.blastHalf * 0.62,
      LONG - 20,
      16,
      1,
      true,
    )
      .rotateZ(-Math.PI / 2)
      .translate(LONG / 2 - 10, 6, 0);
    this.core = new THREE.Mesh(pipe, this.stuff);
    this.group.add(new THREE.Mesh(strip, this.stuff), this.core);
    this.group.visible = false;
    scene.add(this.group);
  }

  update({ world: { boss }, time, calm }: Frame): void {
    const { group, core, stuff } = this;
    group.visible = boss.mood === 'blasting';
    if (!group.visible) return;
    group.position.set(boss.x, 32, boss.y);
    group.rotation.y = -boss.gaze;
    const flicker = calm ? 0 : 0.08 * Math.sin(time * 58);
    group.scale.set(Math.min(1, 0.25 + boss.since * 6), 1, 1 + flicker);
    core.rotation.x = time * 14;
    stuff.uniforms.uFade!.value = clamp((BOSS.blastFor - boss.since) * 7, 0, 1);
    stuff.uniforms.uCalm!.value = calm ? 1 : 0;
  }
}
