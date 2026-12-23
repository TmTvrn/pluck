import type { Bend } from '../../geometry/index.ts';

type BendCode = Omit<Bend, 'uniforms'>;

// How wide the hole is, for a mouth of radius uSize: 0 pursed, 1 gaping.
const HOLE_SHARE = 'mix(.1, .66, uGape)';

/** Lips and cheeks in one ring. x is the angle, z runs 0..1 from inside the lip to the ground. */
export const LIPS: BendCode = {
  name: 'mouth',
  grain: 'bentPoint',
  vertex: /* glsl */ `
uniform float uGape;
uniform float uAir;
uniform float uSize;
uniform float uClock;
varying float vAcross;
varying float vAngle;
vec3 form(vec3 point) {
  float angle = point.x, across = point.z;
  float lipRadius = uSize * .215 * (1. + .16 * uAir);
  float hole = uSize * ${HOLE_SHARE} * (1. + .05 * sin(angle * 3. + uClock * 2.));
  float pursed = 1. - uGape;
  float lipHeight = uSize * (.42 + .12 * uAir) + pursed * uSize * .1;
  float lipMiddle = hole + lipRadius;
  float radius, height;
  if (across < .52) {
    float turn = mix(-1.1, 2.75, across / .52);
    radius = lipMiddle - cos(turn) * lipRadius;
    height = lipHeight + sin(turn) * lipRadius * 1.05;
    float wrinkle = pursed * sin(angle * 18.) * (1. - across / .52);
    height += wrinkle * 2.2;
    radius += wrinkle * .8;
  } else {
    float down = (across - .52) / .48;
    float cheekStart = lipMiddle - cos(2.75) * lipRadius;
    float cheekHeight = lipHeight + sin(2.75) * lipRadius * 1.05;
    float cheekEnd = uSize * (1.36 + .1 * uAir);
    radius = mix(cheekStart, cheekEnd, 1. - pow(1. - down, 1.5));
    height = cheekHeight * (1. - down * down * down)
      + sin(down * 3.14159) * uSize * (.13 + .13 * max(0., uAir));
    height += sin(angle * 5. + 1.) * 1.2 * sin(down * 3.14);
  }
  return vec3(sin(angle) * radius, height, -cos(angle) * radius);
}
void bend(inout vec3 point, inout vec3 normal) {
  vec3 p = point;
  vAcross = p.z;
  vAngle = p.x;
  point = form(p);
  vec3 aside = form(p + vec3(.01, 0., 0.)) - point;
  vec3 onward = form(p + vec3(0., 0., .012)) - point;
  normal = normalize(cross(aside, onward));
}
`,
  fragment: 'varying float vAcross; varying float vAngle; uniform vec3 uLip; uniform float uGape;',
  paint: /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, uLip, smoothstep(.5, .3, vAcross));
diffuseColor.rgb *= 1. - .5 * smoothstep(.1, .0, abs(vAcross - .52));
diffuseColor.rgb *= .6 + .4 * smoothstep(1., .86, vAcross);
diffuseColor.rgb *= 1. - (1. - uGape) * .2 * (.5 + .5 * sin(vAngle * 18.)) * smoothstep(.3, .05, vAcross);`,
};

export const THROAT_VERTEX = /* glsl */ `
uniform float uGape;
uniform float uSize;
varying vec3 vAt;
varying vec3 vToEye;
varying float vHole;
void main() {
  vHole = uSize * ${HOLE_SHARE} + 5.;
  vAt = vec3(position.x * vHole, uSize * .34, position.z * vHole);
  vToEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - vAt;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.);
}`;

/** A disc that is a hole. Every pixel looks down through it to where the wall of the throat would be. */
export const THROAT_FRAGMENT = /* glsl */ `
uniform vec3 uWall;
uniform vec3 uWarn;
uniform float uClock;
uniform float uAir;
uniform float uGulp;
uniform float uWindUp;
uniform float uDust;
varying vec3 vAt;
varying vec3 vToEye;
varying float vHole;
vec3 wallAt(vec3 ray) {
  vec2 start = vAt.xz, along = ray.xz;
  float a = dot(along, along) + 1e-5, b = dot(start, along), c = dot(start, start) - vHole * vHole * .98;
  return vAt + ray * ((-b + sqrt(max(0., b * b - a * c))) / a);
}
void main() {
  vec3 at = wallAt(-normalize(vToEye));
  float depth = vAt.y - at.y;
  float angle = atan(at.z, at.x);
  float phase = depth * .2 + sin(angle * 2.) * .5 + uClock * (1.1 + uAir * 5.);
  float ring = .5 + .5 * sin(phase);
  float ringTop = .5 + .5 * cos(phase);
  float fold = .5 + .5 * sin(angle * 9. + depth * .02);
  float light = .42 + .5 * dot(normalize(at.xz), normalize(vec2(.62, .5)));
  vec3 wall = uWall * (.35 + .75 * ring * light + .35 * ringTop) * (.82 + .25 * fold) * 1.15
    + vec3(1., .6, .5) * .16 * pow(ring, 8.) * light;
  wall *= smoothstep(-4., 26., depth) * .55 + .45;
  wall = mix(vec3(.018, .002, .014), wall, exp(-max(0., depth - 8.) / 62.));
  wall += uWall * exp(-pow((depth - uGulp * 190.) / 20., 2.)) * step(.01, uGulp) * .6
    + uWarn * uWindUp * exp(-pow((depth - 60.) / 40., 2.)) * .5;
  float grey = dot(wall, vec3(.32, .5, .18));
  wall = mix(wall, grey * vec3(.86, .82, .92) * .8 + .02, uDust * .72);
  gl_FragColor = vec4(wall, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** z runs 0..1 from root to tip. It lies over the lip and hangs down outside. */
export const TONGUE: BendCode = {
  name: 'tongue',
  grain: 'bentPoint',
  vertex: /* glsl */ `
uniform float uSize;
uniform float uGape;
uniform float uAir;
uniform float uOut;
uniform float uLick;
uniform float uWag;
uniform float uClock;
varying float vAlong;
varying float vAside;
vec3 form(vec3 point) {
  float along = point.z;
  float reach = uSize * (.35 + 1.15 * uOut);
  float reached = along * reach;
  float width = .72 + .5 * sin(min(1., along * 1.12) * 2.7);
  width *= 1. - .35 * smoothstep(.86, 1., along);
  float lip = uSize * (${HOLE_SHARE} + .235);
  width *= mix(.62, 1.05, uGape);
  float toLip = reached / lip;
  float height = uSize * (
    .2
    + (.6 + .14 * max(0., uAir)) * smoothstep(-.1, .8, toLip)
    - .05 * exp(-toLip * toLip * 9.)
    - .3 * smoothstep(lip + uSize * .14, uSize * 1.25, reached)
    - .5 * smoothstep(uSize * 1.2, uSize * 1.65, reached)
  );
  float x = point.x * width;
  height += uLick * along * along * uSize * .62;
  float wag = uWag * along * along;
  x += wag * uSize * .6;
  float groove = exp(-point.x * point.x / 22.) * 3. * step(0., point.y);
  return vec3(-x, height + point.y * (1. - .4 * along) - groove, -reached);
}
vec3 normalOf(vec3 point, vec3 normal) {
  vec3 here = form(point);
  vec3 aside = form(point + vec3(.5, 0., 0.)) - here;
  vec3 onward = form(point + vec3(0., 0., .012)) - here;
  vec3 top = normalize(cross(onward, aside));
  if (normal.y < 0.) return -top;
  return abs(normal.y) < .3 ? normalize(top * .3 + vec3(-normal.x, 0., -normal.z)) : top;
}
void bend(inout vec3 point, inout vec3 normal) {
  vAlong = point.z;
  vAside = point.x;
  normal = normalOf(point, normal);
  point = form(point);
}
`,
  fragment: 'varying float vAlong; varying float vAside;',
  paint: /* glsl */ `
diffuseColor.rgb = mix(
  diffuseColor.rgb * .45,
  diffuseColor.rgb * 1.15 + vec3(.05, .02, .03),
  smoothstep(.05, .5, vAlong)
);
diffuseColor.rgb *= 1. - .3 * exp(-vAside * vAside / 8.);`,
};
