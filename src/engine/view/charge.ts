// What a loaded slingshot looks like: a ring of light that closes round you as you whirl, and the wave of light you push
// ahead of you when you let fly.
import * as THREE from 'three';
import type { Top } from '../model/index.ts';
import { clamp } from '../../math/index.ts';

const HOT = '#f4ffe0';
/** Deeper than the top's own mint, to hold on white ground. */
const DEEP = '#00c98a';

const ringMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uShare: { value: 0 },
      uFull: { value: 0 },
      uTime: { value: 0 },
      uMint: { value: new THREE.Color(DEEP) },
      uHot: { value: new THREE.Color(HOT) },
    },
    vertexShader: `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: `
uniform float uShare, uFull, uTime;
uniform vec3 uMint, uHot;
varying vec2 vAt;
void main() {
  float round = atan(vAt.y, vAt.x) / 6.2831853 + 0.5;
  float off = abs(length(vAt) - 58.0);
  float line = 1.0 - smoothstep(2.6 + 2.2 * uFull, 4.2 + 2.6 * uFull, off);
  float halo = exp(-off * off / 110.0);
  float core = 1.0 - smoothstep(0.8, 2.6, off);
  float lit = max(uFull, 1.0 - smoothstep(uShare - 0.01, uShare, round));
  // The end that is still growing burns brightest.
  float tip = (1.0 - uFull) * exp(-abs(round - uShare) * 26.0) * lit;
  float beat = 0.75 + 0.25 * sin(uTime * 22.0);
  vec3 color = mix(uMint, uHot * 1.6, max(tip, uFull * core * beat));
  float alpha = lit * (line * 0.95 + halo * (0.16 + 0.62 * uFull * beat + 0.5 * tip)) + line * 0.13 * step(0.01, uShare);
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });

/** Open at the back, round at the nose, which points along +x. */
function bowGeometry(): THREE.BufferGeometry {
  const points = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return new THREE.Vector2(Math.sqrt(t) * 62, 56 - t * 190);
  });
  return new THREE.LatheGeometry(points, 28).rotateZ(-Math.PI / 2);
}

const bowMaterial = (): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uShow: { value: 0 },
      uTime: { value: 0 },
      uMint: { value: new THREE.Color(DEEP) },
      uHot: { value: new THREE.Color(HOT) },
    },
    vertexShader: `
varying vec3 vNormalV, vViewV, vAt;
void main() {
  vAt = position;
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vNormalV = normalize(normalMatrix * normal);
  vViewV = normalize(-at.xyz);
  gl_Position = projectionMatrix * at;
}`,
    fragmentShader: `
uniform float uShow, uTime;
uniform vec3 uMint, uHot;
varying vec3 vNormalV, vViewV, vAt;
void main() {
  float back = clamp((56.0 - vAt.x) / 190.0, 0.0, 1.0);
  float edge = pow(1.0 - abs(dot(normalize(vNormalV), normalize(vViewV))), 1.6);
  float streak = 0.55 + 0.45 * sin(atan(vAt.z, vAt.y) * 9.0 + sin(vAt.x * 0.05 + uTime * 40.0));
  vec3 color = mix(uHot * 1.6, uMint, smoothstep(0.02, 0.22, back));
  float alpha = min(1.0, edge * 0.7 + 0.42 + 0.6 * exp(-back * 14.0)) * mix(1.0, streak, back) * pow(1.0 - back, 0.9);
  gl_FragColor = vec4(color, alpha * uShow);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });

export class Charge {
  private readonly ring = new THREE.Mesh(new THREE.RingGeometry(42, 78, 64, 1), ringMaterial());
  private readonly bow = new THREE.Mesh(bowGeometry(), bowMaterial());
  private show = 0;

  constructor(scene: THREE.Scene) {
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.renderOrder = this.bow.renderOrder = 4;
    this.ring.visible = this.bow.visible = false;
    scene.add(this.ring, this.bow);
  }

  update(top: Top, time: number, dt: number, calm: boolean): void {
    const { ring, bow } = this;
    ring.visible = top.charge > 0.04 && top.down < 0;
    const isFull = top.charge > 1;
    ring.position.set(top.x, 9, top.y);
    ring.scale.setScalar(isFull && !calm ? 1 + 0.05 * Math.sin(time * 22) : 1);
    const { uShare, uFull, uTime } = ring.material.uniforms;
    uShare!.value = clamp(top.charge, 0, 1);
    uFull!.value = isFull ? 1 : 0;
    uTime!.value = calm ? 0 : time;

    this.show = top.ram > 0 && top.down < 0 ? 1 : this.show * Math.exp(-16 * dt);
    bow.visible = this.show > 0.02;
    bow.position.set(top.x, 26, top.y);
    if (top.ram > 0) bow.rotation.y = -Math.atan2(top.vy, top.vx);
    bow.material.uniforms.uShow!.value = this.show;
    bow.material.uniforms.uTime!.value = calm ? 0 : time;
  }
}
