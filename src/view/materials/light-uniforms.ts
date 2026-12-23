import * as THREE from 'three';

/** The light of the land we are in, and the clock. The stage writes these; every material reads them. */
export const LIGHT_UNIFORMS = {
  uKeyDir: { value: new THREE.Vector3(-0.41, 0.88, -0.25).normalize() },
  uKey: { value: new THREE.Color('#fff0dc') },
  uFill: { value: new THREE.Color('#c9b8ff') },
  uSky: { value: new THREE.Color('#5a3a78') },
  uHorizon: { value: new THREE.Color('#ff9a7a') },
  uBounce: { value: new THREE.Color('#6b2560') },
  uTime: { value: 0 },
};
