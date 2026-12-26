// For things that stand on the banks: they wake when the ground beside them does. Goes into a vertex shader after
// `begin_vertex`, of an InstancedMesh, beside PAINT_GLSL and these varyings:
export const WAKES_NEEDS = 'varying float vWake, vRise, vRound;';
export const WAKES = `
  vec2 wakeAt = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz;
  // The land inside speaks for what stands outside it.
  vWake = 0.;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0472;
    vWake = max(vWake, paintAt(wakeAt + 190. * vec2(cos(a), sin(a))));
  }
  vWake = smoothstep(.1, .75, vWake);
  vRise = position.y;
  vRound = atan(position.z, position.x);`;
