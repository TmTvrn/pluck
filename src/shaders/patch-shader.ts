// Every material here is one of three's own with lines of ours spliced into its shaders.
import type * as THREE from 'three';

/** Code to put beside three's shader chunks. Keys are chunk names, as in `#include <common>`. */
interface Splices {
  before?: Record<string, string>;
  after?: Record<string, string>;
  instead?: Record<string, string>;
}

export interface ShaderPatch {
  /** Names the program, together with its code: the same patch may read differently from land to land. */
  name: string;
  uniforms?: Record<string, THREE.IUniform>;
  vertex?: Splices;
  fragment?: Splices;
}

/** Adds a patch to a material, on top of any it already carries. Returns the same material. */
export function patchShader<M extends THREE.Material>(material: M, patch: ShaderPatch): M {
  const earlierPatches = material.onBeforeCompile;
  const isPatched = Object.hasOwn(material, 'customProgramCacheKey');
  const key = `${isPatched ? material.customProgramCacheKey() : ''}+${patch.name}${hash(patch)}`;
  material.onBeforeCompile = (shader, renderer) => {
    earlierPatches.call(material, shader, renderer);
    Object.assign(shader.uniforms, patch.uniforms);
    shader.vertexShader = splice(shader.vertexShader, patch.vertex);
    shader.fragmentShader = splice(shader.fragmentShader, patch.fragment);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

function hash({ vertex, fragment }: ShaderPatch): string {
  let sum = 5381;
  for (const letter of JSON.stringify([vertex, fragment]))
    sum = (Math.imul(sum, 33) ^ letter.charCodeAt(0)) >>> 0;
  return sum.toString(36);
}

function splice(source: string, { before = {}, after = {}, instead = {} }: Splices = {}): string {
  const replaceChunk = (chunk: string, code: (include: string) => string): void => {
    const include = `#include <${chunk}>`;
    if (!source.includes(include)) throw new Error(`This shader has no ${include}`);
    source = source.replace(include, () => code(include));
  };
  for (const chunk in before) replaceChunk(chunk, (include) => `${before[chunk]}\n${include}`);
  for (const chunk in after) replaceChunk(chunk, (include) => `${include}\n${after[chunk]}`);
  for (const chunk in instead) replaceChunk(chunk, () => instead[chunk]!);
  return source;
}
