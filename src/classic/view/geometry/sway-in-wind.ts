import type * as THREE from 'three';
import { patchShader } from '../materials/index.ts';

/** Lets a material bow along its own x (-0.5..0.5) by the instanced aBend, in units along z. */
export const swayInWind = <M extends THREE.Material>(material: M): M =>
  patchShader(material, {
    name: 'bow',
    vertex: {
      after: { common: 'attribute float aBend;' },
      before: { project_vertex: 'transformed.z += aBend * (1. - 4. * position.x * position.x);' },
    },
  });
