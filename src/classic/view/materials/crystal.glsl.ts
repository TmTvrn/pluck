import { STUDIO_GLSL } from './studio.glsl.ts';

const VARYINGS = /* glsl */ `
/* This point and the camera, both in the crystal's own space, and the way back out to the world. */
varying vec3 vObj;
varying vec3 vCamera;
varying mat3 vToWorld;
varying float vLit;
varying vec4 vEdge;
`;

export const CRYSTAL_VERTEX_HEAD = /* glsl */ `${VARYINGS}
attribute float aLit;
attribute vec4 aEdge;
`;

export const CRYSTAL_VERTEX = /* glsl */ `
vObj = position;
vLit = aLit;
vEdge = aEdge;
{
  mat4 toWorld = modelMatrix;
  #ifdef USE_INSTANCING
  toWorld = toWorld * instanceMatrix;
  #endif
  vCamera = (inverse(toWorld) * vec4(cameraPosition, 1.)).xyz;
  vToWorld = mat3(normalize(toWorld[0].xyz), normalize(toWorld[1].xyz), normalize(toWorld[2].xyz));
}`;

export const CRYSTAL_FRAGMENT_HEAD = /* glsl */ `${VARYINGS}
uniform vec3 uTint;
uniform vec3 uDeep;
uniform float uLit;
uniform float uInverseSize;
${STUDIO_GLSL}

/* The planes hidden inside the stone: which way the one near this point faces. */
vec3 innerPlaneAt(vec3 point) {
  const vec3 a = vec3(.82, .28, .5), b = vec3(-.42, .62, .66), c = vec3(-.36, .5, -.79), d = vec3(.5, .66, -.56);
  return normalize(
    a * sign(sin(dot(point, a) * 3.1 - .4))
    + b * sign(sin(dot(point, b) * 2.6 + .7))
    + c * sign(sin(dot(point, c) * 3.4 - .2))
    + d * sign(sin(dot(point, d) * 2.3 + .5)) * .8
    + .001
  );
}

/* How bright a ray leaving the stone this way would be, 0..1. */
float brightnessAlong(vec3 ray) {
  vec3 inWorld = normalize(vToWorld * ray);
  return .5 + .5 * dot(inWorld, normalize(uKeyDir + vec3(.15, -.3, .5)));
}
`;

export const CRYSTAL_FRAGMENT = /* glsl */ `
{
  vec3 view = normalize(vObj - vCamera);
  vec3 facet = normalize(cross(dFdx(vObj), dFdy(vObj)));
  if (dot(facet, view) > 0.) facet = -facet;
  vec3 point = vObj * uInverseSize;
  vec3 tint = uTint, deep = uDeep;
  #if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)
  tint *= vColor.rgb;
  deep *= vColor.rgb;
  #endif
  float lit = uLit + vLit;

  /* The ray bends in, then bounces twice between hidden planes. */
  vec3 entering = refract(view, facet, .62);
  vec3 firstPlane = innerPlaneAt(point + entering * .8);
  vec3 onceBounced = reflect(entering, firstPlane);
  vec3 secondPlane = innerPlaneAt((point + entering * .8 + onceBounced * .6).yzx + .31);
  vec3 twiceBounced = reflect(onceBounced, secondPlane);
  vec3 facetInWorld = normalize(vToWorld * facet);
  float first = brightnessAlong(onceBounced), second = brightnessAlong(twiceBounced);
  float tone = first * .5 + second * .36 + .2 * dot(facetInWorld, uKeyDir) + .06;
  tone = tone * tone * (3. - 2. * tone);
  tone = mix(tone, smoothstep(.0, .9, tone), .4);

  vec3 pale = mix(tint, vec3(1.), .5);
  tone = saturate(tone + lit * .2);
  vec3 color = mix(deep, tint, smoothstep(.02, .52, tone));
  color = mix(color, pale, smoothstep(.72, 1.02, tone) * .85);
  color *= .62 + .62 * tone;

  /* Red bends a little less than blue. */
  float red = brightnessAlong(reflect(refract(view, facet, .7), firstPlane));
  float blue = brightnessAlong(reflect(refract(view, facet, .55), firstPlane));
  color += vec3(red - first, 0., blue - first) * .75 * (tint + .2);
  float glint = pow(max(0., max(first, second)), 14.);
  color += pale * glint * .8;

  float fresnel = .05 + .95 * pow(1. - saturate(-dot(view, facet)), 5.);
  vec3 mirrored = studioAt(normalize(vToWorld * reflect(view, facet)), .02);
  color = mix(color, mirrored, fresnel * .75) + max(mirrored - 1.2, 0.) * .1;

  if (vEdge.w < .5) {
    float toEdge = min(vEdge.x, min(vEdge.y, vEdge.z));
    float pixel = fwidth(toEdge);
    float line = 1. - smoothstep(pixel * .2, pixel * 1.1 + .2, toEdge);
    color += pale * line * (.07 + .22 * tone + lit * .12);
  }

  /* Charge glows from the middle: how far the ray passes from the heart of the stone. */
  float fromHeart = length(cross(point, entering));
  color = mix(color, tint * (.3 + tone * 1.1), saturate(lit) * .45);
  color += tint * lit * (.12 + exp(-fromHeart * fromHeart * 3.6) * .95) * (.4 + .75 * tone)
    + vec3(.28) * lit * exp(-fromHeart * fromHeart * 9.);
  outgoingLight = color + reflectedLight.directSpecular * .6;
}`;
