// Materials that move their own vertices, so that one still shape can swell, curl and breathe on the card.
import * as THREE from 'three';

/** A way to bend a shape, and the paint that goes with it. */
export interface Bend {
  /** Names the shader program: every distinct code needs its own. */
  name: string;
  /** Vertex code. Must define `void bend(inout vec3 point, inout vec3 normal)`. */
  vertex: string;
  /** Fragment declarations. */
  fragment?: string;
  /** Fragment code run before texture and light. May change diffuseColor, totalEmissiveRadiance and roughnessFactor. */
  paint?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** For matte: the point its grain is read at, in GLSL. Its place on the unbent shape unless given. */
  grain?: string;
}

/** GLSL. For a surface bent by any `vec3 form(vec3 point)`: finds the new normal by looking at two neighbours. */
export const NORMAL_OF_FORM = /* glsl */ `
vec3 normalOf(vec3 point, vec3 normal) {
  vec3 side = normalize(abs(normal.y) < .9 ? cross(normal, vec3(0, 1, 0)) : cross(normal, vec3(1, 0, 0)));
  vec3 up = cross(normal, side);
  vec3 here = form(point);
  return normalize(cross(form(point + side * .6) - here, form(point + up * .6) - here));
}
`;

// The two lines of matte() that say where its grain is read: on the shape itself, then moved about with each copy.
const GRAIN_AT_REST = 'vObj=position;';
const GRAIN_BY_PLACE = /vObj=vObj\*pow[^;]*;/;

/** Makes a material bend what it covers. Adds to whatever the material already does. */
export function bendMaterial<M extends THREE.Material>(material: M, bend: Bend): M {
  const compileBefore = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compileBefore.call(material, shader, renderer);
    Object.assign(shader.uniforms, bend.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${bend.vertex}`)
      .replace(
        '#include <beginnormal_vertex>',
        'vec3 bentPoint = position; vec3 bentNormal = normal; bend(bentPoint, bentNormal); vec3 objectNormal = bentNormal;',
      )
      .replace('#include <project_vertex>', 'transformed = bentPoint;\n#include <project_vertex>')
      // These things move about: their grain must ride on them, not swim.
      .replace(GRAIN_BY_PLACE, '');
    if (bend.grain) shader.vertexShader = shader.vertexShader.replace(GRAIN_AT_REST, `vObj = ${bend.grain};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${bend.fragment ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${bend.paint ?? ''}`);
  };
  material.customProgramCacheKey = () => `${keyBefore}|${bend.name}`;
  return material;
}

/** So that a bent thing casts a bent shadow. */
export function bentShadow(bend: Bend): THREE.MeshDepthMaterial {
  const material = new THREE.MeshDepthMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, bend.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${bend.vertex}`)
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = position; { vec3 bentNormal = normal; bend(transformed, bentNormal); }',
      );
  };
  material.customProgramCacheKey = () => `depth|${bend.name}`;
  return material;
}

/** Hangs a shape on `parent`, casting and receiving shadows. Give the bend if its shadow should bend too. */
export function addSolid(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  bend?: Bend,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  if (bend) mesh.customDepthMaterial = bentShadow(bend);
  parent.add(mesh);
  return mesh;
}
