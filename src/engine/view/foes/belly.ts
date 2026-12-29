// The belly of a thief: porcelain that turns glassy, and shows what it has stolen slosh about inside.
import * as THREE from 'three';
import { patchShader } from '../../../shaders/index.ts';
import { TIME, porcelain } from '../materials.ts';

export type BellyUniforms = {
  uFoeFull: THREE.IUniform<number>;
  uBounds: THREE.IUniform<THREE.Vector2>;
  uFoeTint: THREE.IUniform<THREE.Color>;
  uFoeDrink: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
};

/** `bottom` and `height` say where the shape lies, so that it fills from its foot to its neck. */
export function bellyStuff(
  tint: THREE.Color,
  bottom: number,
  height: number,
): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: BellyUniforms;
} {
  const uniforms: BellyUniforms = {
    uFoeFull: { value: 0 },
    uBounds: { value: new THREE.Vector2(bottom, height) },
    uFoeTint: { value: tint.clone() },
    uFoeDrink: { value: 0 },
    uTime: TIME,
  };
  const material = patchShader(porcelain('#fbf6f2'), {
    name: 'white-foe-belly',
    uniforms,
    vertex: {
      after: {
        common: 'varying vec3 vFoeLocal; uniform vec2 uBounds;',
        begin_vertex: `vFoeLocal = vec3(position.x, (position.y - uBounds.x) / uBounds.y, position.z);`,
      },
    },
    fragment: {
      after: {
        common: `
varying vec3 vFoeLocal;
uniform float uFoeFull;
uniform vec3 uFoeTint;
uniform float uFoeDrink;
uniform float uTime;`,
        color_fragment: `
  // Sloshing liquid fill level rises from bottom to top of the porcelain vessel as it drinks.
  float slosh = sin(vFoeLocal.x * 0.11 + uTime * (4.2 + uFoeDrink * 5.0)) * 0.075 + cos(vFoeLocal.z * 0.1 - uTime * 3.6) * 0.055;
  float normH = vFoeLocal.y + slosh * sin(vFoeLocal.y * 3.14159);
  // Never quite to the brim. White shoulders show on ground of any colour, and the deep belly shows on white.
  float fillMask = smoothstep(-0.05, 0.05, uFoeFull * 0.68 - 0.05 - normH);
  vec3 stolen = pow(uFoeTint, vec3(1.35)) * 0.72;
  diffuseColor.rgb = mix(diffuseColor.rgb, stolen, fillMask * 0.96);
  // A dark foot draws a line between it and the floor.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.03, 0.26), 1.0 - smoothstep(0.12, 0.16, vFoeLocal.y));`,
        roughnessmap_fragment: `
  // Glassy wet polish where full of stolen colour so you want to pop it.
  roughnessFactor = mix(roughnessFactor, 0.14, uFoeFull * 0.85);`,
        emissivemap_fragment: `
  float meniscus = fillMask * (1.0 - fillMask) * 4.0;
  totalEmissiveRadiance += uFoeTint * (fillMask * 0.06 * uFoeFull + meniscus * (0.3 + 0.35 * uFoeDrink)) * step(0.15, vFoeLocal.y);`,
      },
    },
  });
  return { material, uniforms };
}
