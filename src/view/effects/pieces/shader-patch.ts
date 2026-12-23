import type { Material } from 'three';

interface ShaderSource {
  vertexShader: string;
  fragmentShader: string;
}

/** Adds to a material's shader on top of whatever it already does. `key` must be unique to the patch: three.js shares programs by it. */
export function patchShader<T extends Material>(
  material: T,
  key: string,
  patch: (shader: ShaderSource) => void,
): T {
  const compileBefore = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    compileBefore.call(material, shader, renderer);
    patch(shader);
  };
  material.customProgramCacheKey = () => `${keyBefore.call(material)}+${key}`;
  return material;
}
