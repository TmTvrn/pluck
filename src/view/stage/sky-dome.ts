// Beyond the land: soft bodies rising out of the haze, lit from behind, one behind another.
import * as THREE from 'three';
import { LIGHT_UNIFORMS } from '../materials/index.ts';

const VERTEX = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  vec4 at = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 100., 1.);
  gl_Position = at.xyww;
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vDirection;
uniform vec3 uHaze;
uniform vec3 uSky;
uniform vec3 uHorizon;
uniform float uTime;

/* The outline of a row of bodies, seen at this angle round the horizon. */
float outline(float angle, float frequency, float shift) {
  float height = 0.;
  for (int i = 0; i < 3; i++) {
    float octave = frequency * float(i + 1);
    height += pow(abs(sin(angle * octave + shift * float(i + 2))), 1.6) / float(i + 1);
  }
  return height * .55;
}

void main() {
  vec3 direction = normalize(vDirection);
  float angle = atan(direction.x, -direction.z);
  float up = direction.y;
  vec3 color = mix(uHorizon, uSky, smoothstep(.02, .55, up));
  color += uHorizon * .35 * exp(-up * up * 60.);

  for (int i = 0; i < 4; i++) {
    float row = float(i);
    float drift = uTime * .004 * (row + 1.);
    float top = .17 - .042 * row + outline(angle, 3. + row * 2., row * 1.7 + drift) * (.055 + .012 * row);
    float blur = fwidth(up) * 1.2;
    float isBody = smoothstep(top + blur, top - blur, up);
    vec3 body = mix(uSky, uHaze, .35 + .2 * row);
    body += uHorizon * (.32 * smoothstep(top - .035, top, up) + .05);
    color = mix(color, body, isBody);
  }

  color = mix(color, uHaze, smoothstep(.03, -.03, up));
  gl_FragColor = vec4(color, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The colours are shared by reference: change them and the sky changes. */
export function buildSkyDome(colors: {
  haze: THREE.Color;
  sky: THREE.Color;
  horizon: THREE.Color;
}): THREE.Mesh {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uHaze: { value: colors.haze },
        uSky: { value: colors.sky },
        uHorizon: { value: colors.horizon },
        uTime: LIGHT_UNIFORMS.uTime,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}
