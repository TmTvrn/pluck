// Materials that move their own vertices, so that one still shape can swell, curl and breathe on the card.
import * as THREE from 'three';
import { patchShader } from '../materials/index.ts';

/** A way to bend a shape, and the paint that goes with it. */
export interface Bend {
  /** Names the shader program: every distinct code needs its own. */
  name: string;
  /** Vertex code. Must define `void bend(inout vec3 point, inout vec3 normal)`. */
  vertex: string;
  /** Fragment declarations. */
  fragment?: string;
  /**
   * Fragment code run before texture and light. May change diffuseColor, totalEmissiveRadiance and
   * roughnessFactor.
   */
  paint?: string;
  uniforms?: Record<string, THREE.IUniform>;
  /**
   * For matte, and only for matte: the point its grain is read at, in GLSL. Say `position` and the grain rides on
   * the shape however it bends and moves; `bentPoint` is where the bend took it.
   */
  grain?: string;
}

/**
 * GLSL. For a surface bent by any `vec3 form(vec3 point)`: finds the new normal by looking at two neighbours.
 */
export const NORMAL_OF_FORM = /* glsl */ `
vec3 normalOf(vec3 point, vec3 normal) {
  vec3 side = normalize(abs(normal.y) < .9 ? cross(normal, vec3(0, 1, 0)) : cross(normal, vec3(1, 0, 0)));
  vec3 up = cross(normal, side);
  vec3 here = form(point);
  return normalize(cross(form(point + side * .6) - here, form(point + up * .6) - here));
}
`;

// three works out normals before points, so both are bent there, and the point is kept until it is wanted.
const BEND_FIRST = /* glsl */ `
vec3 bentPoint = position;
vec3 bentNormal = normal;
bend(bentPoint, bentNormal);
vec3 objectNormal = bentNormal;`;

const BEND_SHADOW = /* glsl */ `
vec3 transformed = position;
{
  vec3 bentNormal = normal;
  bend(transformed, bentNormal);
}`;

/** Makes a material bend what it covers. Adds to whatever the material already does. */
export const bendMaterial = <M extends THREE.Material>(material: M, bend: Bend): M =>
  patchShader(material, {
    name: bend.name,
    uniforms: bend.uniforms ?? {},
    vertex: {
      after: { common: bend.vertex },
      instead: { beginnormal_vertex: BEND_FIRST },
      before: { project_vertex: `transformed = bentPoint;\n${bend.grain ? `vObj = ${bend.grain};` : ''}` },
    },
    fragment: { after: { common: bend.fragment ?? '', normal_fragment_maps: bend.paint ?? '' } },
  });

/** So that a bent thing casts a bent shadow. */
export const bentShadow = (bend: Bend): THREE.MeshDepthMaterial =>
  patchShader(new THREE.MeshDepthMaterial(), {
    name: bend.name,
    uniforms: bend.uniforms ?? {},
    vertex: { after: { common: bend.vertex }, instead: { begin_vertex: BEND_SHADOW } },
  });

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
