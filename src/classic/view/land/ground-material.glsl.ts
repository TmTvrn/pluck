import { AWAKENING_GLSL, POURED_LAND_GLSL } from '../ground/index.ts';
import { STUDIO_GLSL, SURFACE_GLSL, SURFACE_ID } from '../materials/index.ts';

const VARYINGS = /* glsl */ `
/* This point in the world. */
varying vec3 vAt;
varying vec3 vPatternColor;
/* The relief here: pattern, width of the pattern's edge, and the grain. */
varying vec4 vRelief;
`;

export const GROUND_VERTEX_HEAD = /* glsl */ `${VARYINGS}
attribute vec3 aPatternColor;
attribute vec4 aRelief;
/* 0 where play happens, 1 in the wilds, where the ground is free to heave. */
attribute float aWildness;
${AWAKENING_GLSL}
`;

export const HEAVE = /* glsl */ `
vPatternColor = aPatternColor;
vRelief = aRelief;
vAt = (modelMatrix * vec4(position, 1.)).xyz;
{
  float toSeam;
  int land = landAt(vAt.xz, toSeam);
  vec2 awake = awakeAt(vAt.xz, land);
  float swell = sin(vAt.x * .0105 + uTime * .8) + sin(vAt.z * .0127 - uTime * .65 + vAt.x * .004);
  transformed.y += (aWildness * 15. * awake.x * swell) + awake.y * 44. * aWildness;
}`;

export const GROUND_FRAGMENT_HEAD = /* glsl */ `${VARYINGS}
/* All per land. */
uniform vec3 uGlow[6];
uniform float uGrain[6];
uniform float uLandCoat[6];
uniform vec3 uHem[6];
uniform vec3 uPouredHem[6];
/* The ids of the ground's own surface and of its pattern's. */
uniform vec2 uLandSurfaces[6];
${AWAKENING_GLSL}
${POURED_LAND_GLSL}
${STUDIO_GLSL}
${SURFACE_GLSL}

/* What is found out about this fragment in one step and used in the next. */
int land;
vec2 awake;
float surfaceId;
/* Roughness, rim, rim tightness, soak; then coat and relief. */
vec4 surfaceLight;
vec2 surfaceCoat;
/* The normal before texture. */
vec3 smoothNormal;

/* Lays the surface's texture flat on the ground. */
void layTexture(vec2 at, float scale, float strength, inout vec3 slope, inout vec2 body) {
  vec2 dx = dFdx(at) * scale, dy = dFdy(at) * scale;
  vec4 texel = surfaceTexture(at * scale, dx, dy, surfaceId);
  slope.xz += texel.xy * strength;
  body += (texel.zw - vec2(.5, .7)) * strength;
}

/* Ribs follow the folds of the gill, which wind round the middle of the land. */
void layRibs(vec2 fromMiddle, inout vec3 slope, inout vec2 body) {
  float radius = length(fromMiddle);
  float phase = radius / 74. + vRelief.z;
  float phaseStep = length(vec2(dFdx(phase), dFdy(phase))) / 6.2832 * .4286;
  float along = (phase + 2. * atan(fromMiddle.y, fromMiddle.x)) / 6.2832 * .4286;
  vec4 texel = surfaceTexture(vec2(.5, along), vec2(0., phaseStep), vec2(0.), ${SURFACE_ID.ribbed}.);
  float strength = surfaceCoat.y * (.35 + .65 * smoothstep(-1.2, .2, vRelief.x));
  slope.xz += fromMiddle / (radius + 1.) * texel.y * strength;
  body += (texel.zw - vec2(.5, .7)) * strength;
}

/* Everything else is laid twice, fine and coarse; a weave only once, along its strap. */
void layGrain(vec2 at, inout vec3 slope, inout vec2 body) {
  bool isWeave = surfaceId == ${SURFACE_ID.weave}.;
  bool isPores = surfaceId == ${SURFACE_ID.pores}.;
  vec2 grain = isWeave ? normalize(vRelief.zw + 1e-4) : vec2(1., 0.);
  vec2 alongGrain = vec2(dot(at, grain), dot(at, vec2(-grain.y, grain.x)));
  layTexture(alongGrain, isWeave ? .0105 : isPores ? .0043 : .0062, surfaceCoat.y, slope, body);
  if (!isWeave) layTexture(mat2(.8, .6, -.6, .8) * at, .00171, surfaceCoat.y * .5, slope, body);
  slope.xz = vec2(slope.x * grain.x - slope.z * grain.y, slope.x * grain.y + slope.z * grain.x);
}

/* The slope of a field across the ground, from how it changes across the screen. */
vec2 groundSlope(float field) {
  vec3 dx = dFdx(vAt), dy = dFdy(vAt);
  float area = dx.x * dy.z - dx.z * dy.x;
  return vec2(dFdx(field) * dy.z - dFdy(field) * dx.z, dFdy(field) * dx.x - dFdx(field) * dy.x)
    / (abs(area) < 1e-5 ? 1e-5 : area);
}

/* Which way, on the ground, leads away from the seam. */
vec2 awayFromSeam(float toSeam) {
  float handed = sign(dFdx(vAt.x) * dFdy(vAt.z) - dFdy(vAt.x) * dFdx(vAt.z));
  vec2 away = normalize(
    vec2(
      dFdx(toSeam) * dFdy(vAt.z) - dFdy(toSeam) * dFdx(vAt.z),
      dFdy(toSeam) * dFdx(vAt.x) - dFdx(toSeam) * dFdy(vAt.x)
    ) * handed + 1e-6
  );
  return away / (length(away) + 1e-4);
}
`;

export const GROUND_COLOR = /* glsl */ `
float toSeam;
land = landAt(vAt.xz, toSeam);
awake = awakeAt(vAt.xz, land);
bool isLastLand = uLandState[land].z > .5;
int pouredLand = land;
vec3 hemColor = uHem[land];
if (isLastLand) {
  float toPouredSeam;
  pouredLand = pouredLandAt(vAt.xz - uLand[land].xy, toPouredSeam);
  toSeam = min(toSeam, toPouredSeam);
  hemColor = uPouredHem[pouredLand];
}

/* The pattern stops short of the seams, where the ground is hemmed. */
float patternEdge = max(vRelief.y, fwidth(vRelief.x) * .75);
float hem = smoothstep(50., 27., toSeam);
float pattern = smoothstep(.5 - patternEdge, .5 + patternEdge, vRelief.x) * (1. - hem);
float hardEdge = (1. - smoothstep(.1, .3, vRelief.y)) * (1. - hem);

int feltLand = isLastLand && awake.x < .5 ? land : pouredLand;
surfaceId = pattern > .5 ? uLandSurfaces[feltLand].y : uLandSurfaces[feltLand].x;
surfaceLight = uSurfaceLight[int(surfaceId)];
surfaceCoat = uSurfaceCoat[int(surfaceId)];
float calmNearHold = mix(.4, 1., smoothstep(260., 700., distance(vAt.xz, uLand[land].xy)));
surfaceCoat = vec2(uLandCoat[feltLand] * (1. - pattern), surfaceCoat.y * uGrain[feltLand] * calmNearHold);

vec3 groundColor = mix(mix(vColor.rgb, hemColor, hem), vPatternColor, pattern)
  * (1. - .5 * hardEdge * smoothstep(-.1, .45, vRelief.x) * (1. - pattern));
if (isLastLand) {
  /* While still it is bare plaster, whatever will be poured on it. */
  const vec3 greyOf = vec3(.3, .55, .15);
  float grey = dot(groundColor, greyOf) * .17 / (dot(hemColor, greyOf) + .02);
  vec3 still = mix(vec3(.3, .295, .335), vec3(.53, .515, .5), smoothstep(.0, .42, grey))
    * mix(.82, 1., uLandState[land].y);
  diffuseColor.rgb = mix(still, groundColor, awake.x) * (1. + awake.y * .5) + groundColor * awake.y * .3;
} else diffuseColor.rgb = awakeColor(groundColor, land, awake);`;

export const GROUND_ROUGHNESS = 'float roughnessFactor = surfaceLight.x;';

export const GROUND_TEXTURE = /* glsl */ `
{
  vec3 up = (vec4(normal, 0.) * viewMatrix).xyz;
  vec2 at = vAt.xz;
  vec2 fromMiddle = at - uLand[land].xy;

  /* The ground breathes once it is awake, and bends as the waking front passes. */
  vec2 tilt = vec2(
    cos(at.x * .0105 + at.y * .003 + uTime * .8),
    cos(at.y * .0127 + at.x * .004 - uTime * .65)
  ) * .13 * awake.x;
  float away = length(fromMiddle) + 1.;
  float fromFront = (away - uLand[land].w + 40.) / 170.;
  tilt += fromMiddle / away * (-fromFront * awake.y * .55);
  up = normalize(up + vec3(tilt.x, 0., tilt.y));
  smoothNormal = (viewMatrix * vec4(up, 0.)).xyz;

  vec3 slope = vec3(0.);
  vec2 body = vec2(.5, .7);
  if (surfaceId == ${SURFACE_ID.ribbed}.) layRibs(fromMiddle, slope, body);
  else layGrain(at, slope, body);

  /* A hard-edged pattern stands proud of the ground, with a rounded edge. */
  if (hardEdge > 0.) {
    float bevel = smoothstep(.46, .5 + patternEdge * 5., vRelief.x) * 6. * hardEdge;
    vec2 bevelSlope = groundSlope(bevel);
    slope.xz += bevelSlope * min(1., 1.1 / (length(bevelSlope) + 1e-3)) * .9;
  }

  /* A round bead of piping runs along every seam. */
  float bead = smoothstep(17., 12., toSeam);
  if (bead > 0.) {
    vec2 outward = awayFromSeam(toSeam);
    slope.xz = mix(slope.xz, vec2(0.), bead);
    up = normalize(up + vec3(outward.x, 0., outward.y) * (toSeam / 13.) * 1.3 * bead);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .75 + uGlow[land] * .12, bead);
    diffuseColor.rgb *= mix(1., .35, smoothstep(5., 0., abs(toSeam - 15.)));
    roughnessFactor = mix(roughnessFactor, .45, bead);
  }

  diffuseColor.rgb *= (.7 + .6 * body.x) * (.51 + .7 * body.y);
  normal = normalize((viewMatrix * vec4(normalize(up - slope), 0.)).xyz);
  roughnessFactor = clamp(roughnessFactor + (.5 - body.x) * .25, .12, 1.);
}`;

export const GROUND_LIGHT = /* glsl */ `
{
  vec3 toEye = normalize(vViewPosition);
  vec3 glow = mix(uGlow[land], diffuseColor.rgb * 1.4, .45) * mix(.7, 1., awake.x)
    * (isLastLand ? mix(.4, 1., awake.x) : 1.);
  vec3 toKey = (viewMatrix * vec4(uKeyDir, 0.)).xyz;
  float facingKey = dot(smoothNormal, toKey);
  float rim = pow(1. - saturate(dot(mix(smoothNormal, normal, .6), toEye)), surfaceLight.z);
  outgoingLight += glow * rim * surfaceLight.y
    * (.25 + .55 * reflectedLight.directDiffuse / (diffuseColor.rgb + .05));
  outgoingLight += glow * diffuseColor.rgb * uKey * surfaceLight.w
    * smoothstep(-.4, .2, facingKey) * (1. - smoothstep(.2, .9, facingKey));

  /* A satin coat swaps three's highlights for a soft picture of the studio. */
  if (surfaceCoat.x > 0.) {
    outgoingLight -= reflectedLight.directSpecular * .6 + reflectedLight.indirectSpecular * .85;
    float fresnel = .045 + .95 * pow(1. - saturate(dot(smoothNormal, toEye)), 5.);
    vec3 facing = (vec4(mix(smoothNormal, normal, .4), 0.) * viewMatrix).xyz;
    facing = normalize(facing * vec3(1.4, 1., 1.4));
    vec3 toEyeInWorld = (vec4(toEye, 0.) * viewMatrix).xyz;
    vec3 bounced = normalize(reflect(-toEyeInWorld, facing) + vec3(.27, 0., .16));
    vec3 lit = .35 + .65 * reflectedLight.directDiffuse / (diffuseColor.rgb * uKey * .9 + .02);
    outgoingLight = outgoingLight * (1. - fresnel * surfaceCoat.x)
      + studioAt(bounced, .22) * mix(vec3(1.), uGlow[land], .4) * fresnel * surfaceCoat.x * lit * 1.4;
  }

  outgoingLight += diffuseColor.rgb * awake.y * .5 + uGlow[land] * awake.y * awake.y * .16;
}`;
