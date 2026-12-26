// Rings that run out over the floor: thin ones like a crown of splashing paint, and broad ones that bring its colour.
import * as THREE from 'three';

/** So many at once. After that the one nearest its end makes room. */
const MOST = 16;

const CROWN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Rolling liquid glaze wave for colour blooms (with grand hollow-wake tsunami mode) and crisp splash crowns for impacts. */
const CROWN_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform float uAge;
uniform float uSeed;
uniform float uIsBloom;
uniform float uGrand;

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float ang = atan(vUv.y, vUv.x);

  if (uIsBloom > 0.5) {
    // Organic rolling glaze wave front sweeping outward over the porcelain; grand hollow wakes roll taller, richer, and more luminous.
    float amp = mix(1.0, 1.35, uGrand);
    float swell =
      (0.045 * sin(ang * 7.0 + uSeed + uAge * 4.2) +
       0.028 * cos(ang * 13.0 - uSeed * 1.6 - uAge * 6.0) +
       0.018 * sin(ang * 21.0 + uSeed * 2.3)) * amp;
    float front = 0.85 + swell;

    // Thick gleaming liquid wave crest + crisp leading lip that reads vividly on white porcelain.
    float crestW = mix(0.14, 0.21, uGrand);
    float crest = smoothstep(front - crestW, front - 0.015, r) * (1.0 - smoothstep(front - 0.005, front + 0.052, r));
    float lip = smoothstep(front - 0.036, front + 0.006, r) * (1.0 - smoothstep(front + 0.006, front + 0.038, r));
    // Soft glowing wake behind the crest where grass and poppies pop open.
    float wake = smoothstep(front - mix(0.42, 0.58, uGrand), front - 0.08, r) * (1.0 - smoothstep(front - 0.04, front + 0.01, r)) * mix(0.42, 0.58, uGrand);
    float ripple1 = smoothstep(front - 0.24, front - 0.19, r) * (1.0 - smoothstep(front - 0.18, front - 0.13, r)) * mix(0.46, 0.62, uGrand);
    float ripple2 = smoothstep(front - 0.38, front - 0.34, r) * (1.0 - smoothstep(front - 0.33, front - 0.29, r)) * mix(0.26, 0.44, uGrand);
    float ripple3 = uGrand * smoothstep(front - 0.52, front - 0.48, r) * (1.0 - smoothstep(front - 0.47, front - 0.43, r)) * 0.32;
    // Sparkling spray beads leaping ahead of the rolling wave.
    float spray = smoothstep(0.85, 0.97, sin(ang * 31.0 + uSeed * 4.1) * 0.5 + 0.5)
      * smoothstep(front + 0.01, front + 0.045, r) * (1.0 - smoothstep(front + 0.045, front + 0.11, r)) * mix(0.85, 1.0, uGrand);

    float fade = smoothstep(0.0, 0.07, uAge) * (1.0 - uAge) * (1.0 - uAge * mix(0.3, 0.18, uGrand));
    float alpha = clamp((crest * 0.96 + wake + ripple1 + ripple2 + ripple3 + spray) * fade, 0.0, 0.96);
    if (alpha < 0.01) discard;

    // Luminous sunlit foam crest with warm golden-white & iridescent sheen when a whole hollow wakes.
    vec3 prism = mix(vec3(1.0, 0.98, 0.9), vec3(1.0, 0.93, 0.72), uGrand * (0.5 + 0.5 * sin(ang * 5.0 + uAge * 9.0)));
    vec3 col = mix(uColor * mix(1.08, 1.18, uGrand), prism, clamp(lip * 0.85 + crest * mix(0.32, 0.48, uGrand), 0.0, 0.9));
    col = mix(col, uColor * 0.6, smoothstep(front + 0.016, front + 0.048, r) * 0.48);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
    return;
  }

  float teeth = 0.055 * sin(ang * 11.0 + uSeed) + 0.032 * cos(ang * 19.0 - uSeed * 1.7);
  float front = 0.88 + teeth;
  float crown = smoothstep(front - 0.16, front - 0.02, r) * (1.0 - smoothstep(front - 0.01, front + 0.04, r));
  float ripple = smoothstep(0.56, 0.64, r) * (1.0 - smoothstep(0.65, 0.72, r)) * 0.48;
  float droplets = smoothstep(0.92, 0.99, sin(ang * 23.0 + uSeed * 3.0) * 0.5 + 0.5) * smoothstep(front - 0.06, front + 0.02, r) * (1.0 - smoothstep(front + 0.02, front + 0.07, r));

  float fade = (1.0 - uAge) * (1.0 - uAge * 0.45);
  float alpha = clamp((crown * 0.88 + ripple + droplets * 0.75) * fade, 0.0, 0.92);
  if (alpha < 0.01) discard;

  vec3 highlight = mix(uColor, vec3(1.0, 0.98, 0.94), smoothstep(front - 0.05, front, r) * 0.45);
  gl_FragColor = vec4(highlight, alpha);
  #include <colorspace_fragment>
}`;

interface Crown {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  age: number;
  lasts: number;
  size: number;
  isBloom: boolean;
  isGrand: boolean;
}
export interface CrownWays {
  /** Broad, and full of colour behind its edge. */
  isBloom?: boolean;
  /** Bigger still, for the great moments. */
  isGrand?: boolean;
  /** Seconds before it starts. */
  waits?: number;
}

export class Crowns {
  private readonly crowns: Crown[];

  constructor(scene: THREE.Scene) {
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.crowns = Array.from({ length: MOST }, (_, i) => {
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color('#fff') },
          uAge: { value: 1 },
          uSeed: { value: i * 2.17 },
          uIsBloom: { value: 0 },
          uGrand: { value: 0 },
        },
        vertexShader: CROWN_VERTEX,
        fragmentShader: CROWN_FRAGMENT,
      });
      const mesh = new THREE.Mesh(flat, material);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, age: 1, lasts: 1, size: 1, isBloom: false, isGrand: false };
    });
  }

  start(
    x: number,
    y: number,
    size: number,
    lasts: number,
    color: THREE.Color,
    { isBloom = false, isGrand = false, waits = 0 }: CrownWays = {},
  ): void {
    const crown = this.crowns.reduce((oldest, each) =>
      each.age / each.lasts > oldest.age / oldest.lasts ? each : oldest,
    );
    Object.assign(crown, { age: 0 - waits, lasts, size, isBloom, isGrand });
    crown.mesh.position.set(x, isGrand ? 11 : isBloom ? 9 : 8, y);
    const { uColor, uIsBloom, uGrand } = crown.mesh.material.uniforms;
    uColor!.value.copy(color);
    uIsBloom!.value = isBloom ? 1 : 0;
    uGrand!.value = isGrand ? 1 : 0;
  }

  update(dt: number): void {
    for (const crown of this.crowns) {
      crown.age += dt;
      const { mesh } = crown;
      const t = crown.age / crown.lasts;
      mesh.visible = t >= 0 && t < 1;
      if (!mesh.visible) continue;
      // The great ones start more gently and take longer to come to rest.
      const eases = crown.isGrand ? 2.1 : crown.isBloom ? 2.3 : 3;
      mesh.scale.setScalar(crown.size * (1 - (1 - t) ** eases) + 6);
      mesh.material.uniforms.uAge!.value = t;
    }
  }
}
