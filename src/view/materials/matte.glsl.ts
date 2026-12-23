import { STUDIO_GLSL } from './studio.glsl.ts';
import { SURFACE_GLSL } from './surface.glsl.ts';

// `vObj` is this point on the object itself, where the grain is laid. The Holds' own shaders read it too.
const VARYINGS = /* glsl */ `
varying vec3 vObj;
varying vec3 vObjNormal;
/* The object's own axes, as the camera sees them. */
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec3 vAxisZ;
varying float vLit;
#ifdef MIXED
varying float vSurfaceId;
#endif
`;

export const MATTE_VERTEX_HEAD = /* glsl */ `${VARYINGS}
attribute float aLit;
#ifdef MIXED
attribute float aFeel;
attribute float aTint;
#endif
`;

export const MATTE_VERTEX_COLOR = /* glsl */ `
#if defined(MIXED) && defined(USE_INSTANCING_COLOR)
vColor = vec4(color * mix(vec3(1.), instanceColor.rgb, aTint), 1.);
#endif`;

// The two tight lines below are replaced, letter for letter, by view/effects/marks.ts, so that the grain rides on
// what moves about. Things made with bendMaterial() say for themselves where their grain is read.
export const MATTE_VERTEX = /* glsl */ `
vObj=position;
vObjNormal = objectNormal;
vLit = aLit;
mat3 toView = normalMatrix;
#ifdef MIXED
vSurfaceId = aFeel;
#endif
#ifdef USE_INSTANCING
mat3 instanceTurn = mat3(instanceMatrix);
vObj=vObj*pow(abs(determinant(instanceTurn)),.3333)+vec3(instanceMatrix[3].x,0.,instanceMatrix[3].z)*.37;
toView = toView * instanceTurn;
#endif
vAxisX = toView[0];
vAxisY = toView[1];
vAxisZ = toView[2];`;

export const MATTE_FRAGMENT_HEAD = /* glsl */ `${VARYINGS}
uniform vec3 uGlow;
uniform float uGrainScale;
uniform float uSurfaceId;
/* Of this fragment: roughness, rim, rim tightness, soak; then coat and relief; and its normal before texture. */
vec4 surfaceLight;
vec2 surfaceCoat;
vec3 smoothNormal;
${STUDIO_GLSL}
${SURFACE_GLSL}
`;

// `fid` is the id of the surface here. The Holds' own shaders read it too.
export const MATTE_ROUGHNESS = /* glsl */ `
float fid = uSurfaceId;
#ifdef MIXED
fid = floor(vSurfaceId + .5);
#endif
surfaceLight = uSurfaceLight[int(fid)];
surfaceCoat = uSurfaceCoat[int(fid)];
float roughnessFactor = surfaceLight.x;`;

export const MATTE_TEXTURE = /* glsl */ `
smoothNormal = normal;
{
  vec3 slope;
  vec2 body;
  surfaceOnSolid(vObj * uGrainScale, normalize(vObjNormal), fid, slope, body);
  vec3 bend = normalize(vAxisX) * slope.x + normalize(vAxisY) * slope.y + normalize(vAxisZ) * slope.z;
  normal = normalize(normal - bend * surfaceCoat.y);
  body = mix(vec2(.5, .7), body, min(1., .25 + surfaceCoat.y * .75));
  diffuseColor.rgb *= (.7 + .6 * body.x) * (.51 + .7 * body.y);
  roughnessFactor = clamp(roughnessFactor + (.5 - body.x) * .25, .08, 1.);
}`;

export const MATTE_LIGHT = /* glsl */ `
{
  vec3 toEye = normalize(vViewPosition);
  vec3 glow = uGlow;
  #ifdef USE_COLOR
  glow = mix(glow, vColor.rgb * 1.25 + .06, .72);
  #endif
  float rim = pow(1. - saturate(dot(mix(smoothNormal, normal, .45), toEye)), surfaceLight.z);
  vec3 toKey = (viewMatrix * vec4(uKeyDir, 0.)).xyz;
  float facingKey = dot(smoothNormal, toKey);
  outgoingLight += glow * rim * surfaceLight.y
    * (.3 + 1.1 * reflectedLight.directDiffuse / (diffuseColor.rgb + .05) * .6);
  outgoingLight += glow * diffuseColor.rgb * uKey * surfaceLight.w
    * smoothstep(-.55, .1, facingKey) * (1. - smoothstep(.1, .75, facingKey));
  if (surfaceCoat.x > 0.) {
    float fresnel = .04 + .96 * pow(1. - saturate(dot(smoothNormal, toEye)), 5.);
    vec3 bounced = reflect(-toEye, normalize(mix(smoothNormal, normal, .35)));
    outgoingLight = outgoingLight * (1. - fresnel * surfaceCoat.x)
      + studioAt((vec4(bounced, 0.) * viewMatrix).xyz, .03) * fresnel * surfaceCoat.x * 1.5;
  }
  outgoingLight += (glow * .16 + diffuseColor.rgb * (.35 + .5 * max(0., facingKey))) * vLit;
}`;
