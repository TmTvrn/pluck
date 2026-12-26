import type { Bend } from '../../geometry/index.ts';

/**
 * The iris is a bowl under glass: every pixel looks through the front of the eye to find it. It looks up,
 * along y.
 */
export const EYEBALL: Omit<Bend, 'uniforms'> = {
  name: 'eye',
  vertex: /* glsl */ `
varying vec3 vEye;
varying vec3 vToViewer;
uniform float uRadius;
void bend(inout vec3 point, inout vec3 normal) {
  vEye = point;
  float fromPole = acos(clamp(normalize(point).y, -1., 1.));
  point *= 1. + .055 * smoothstep(.62, .15, fromPole);
  vToViewer = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - point;
}
`,
  fragment: /* glsl */ `
varying vec3 vEye;
varying vec3 vToViewer;
uniform float uRadius;
uniform float uPupil;
uniform float uFlush;
uniform float uWindUp;
uniform vec3 uIris;
uniform vec3 uHeart;
uniform vec3 uWarn;
const float IRIS_EDGE = .60;
float eyeHash(float x) { return fract(sin(x * 127.1) * 43758.5); }
/* Smooth noise along a line that closes on itself after so many steps. */
float eyeNoise(float x, float steps) {
  float i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(eyeHash(mod(i, steps)), eyeHash(mod(i + 1., steps)), f);
}
/* The colour of the bowl where the ray meets it, 0..1 outward from its middle. */
vec3 irisAt(vec3 hit, float outward) {
  float angle = atan(hit.z, hit.x) + 3.14159265;
  float fibres = eyeNoise(angle * 11., 69.) * .6 + eyeNoise(angle * 24., 151.) * .4;
  float wobble = .05 * eyeNoise(angle * 6., 38.);
  float pupil = uPupil + wobble * .35;
  vec3 iris = mix(uHeart, uIris, smoothstep(pupil, pupil + .34, outward + fibres * .14));
  iris *= .62 + .62 * fibres;
  iris = mix(iris, uIris * .28, smoothstep(.74, 1., outward));
  float light = .72 + .5 * dot(normalize(hit.xz + 1e-4), normalize(vec2(.6, .45))) * smoothstep(.1, .8, outward);
  iris *= light;
  iris = mix(iris, uWarn * 1.3, uWindUp * .75 * smoothstep(.2, .0, abs(outward - pupil - .09)));
  iris = mix(iris, vec3(.012, .004, .02), smoothstep(pupil + .025, pupil - .03, outward));
  return iris * (1. - .75 * smoothstep(1., 1.12, outward));
}
`,
  paint: /* glsl */ `
{
  vec3 facing = normalize(vEye);
  float fromPole = acos(clamp(facing.y, -1., 1.));
  float angle = atan(facing.z, facing.x);
  float blush = smoothstep(1., 2.1, fromPole);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.95, .36, .27), blush * .55 + uFlush * .3 * smoothstep(.6, 1.4, fromPole));
  float vein = smoothstep(.72, .98, eyeNoise((angle + 3.1416) * 4. + sin(fromPole * 7.) * 1.3, 25.))
    * smoothstep(.75, 1.5, fromPole);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.85, .12, .12), vein * (.14 + .5 * uFlush));
  if (fromPole < IRIS_EDGE + .05) {
    vec3 ray = -normalize(vToViewer);
    float bowlHeight = uRadius * (cos(IRIS_EDGE) - .13);
    vec3 hit = vEye + ray * ((bowlHeight - vEye.y) / min(ray.y, -.12));
    vec3 iris = irisAt(hit, length(hit.xz) / (uRadius * sin(IRIS_EDGE) * .98));
    float inside = smoothstep(IRIS_EDGE + .05, IRIS_EDGE - .025, fromPole);
    float rim = smoothstep(.1, .0, abs(fromPole - IRIS_EDGE + .02));
    diffuseColor.rgb = mix(diffuseColor.rgb, iris, inside);
    diffuseColor.rgb *= 1. - .62 * rim;
    totalEmissiveRadiance += iris * inside * (.12 + .35 * uWindUp);
  }
  vec3 seen = normalize(vNormal);
  float window = smoothstep(.985, .992, dot(seen, normalize(vec3(-.33, .52, .79))));
  float spark = smoothstep(.9965, .9985, dot(seen, normalize(vec3(.2, .2, .96))));
  totalEmissiveRadiance += vec3(1., .97, .92) * (window * .95 + spark * .5);
}`,
};
