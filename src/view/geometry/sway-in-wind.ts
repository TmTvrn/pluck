import type * as THREE from 'three';

/** Lets a material bow along its own x (-0.5..0.5) by the instanced aBend, in units along z. */
export function swayInWind<M extends THREE.Material>(material: M): M {
  const compileBefore = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compileBefore.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBend;')
      .replace(
        '#include <project_vertex>',
        'transformed.z += aBend * (1. - 4. * position.x * position.x);\n#include <project_vertex>',
      );
  };
  material.customProgramCacheKey = () => `${keyBefore.call(material)}+bow`;
  return material;
}
