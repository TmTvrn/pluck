import { SURFACE_ID } from '../../materials/index.ts';

// Space broken into lumps, like dry plaster.
const LUMPS = /* glsl */ `
float lumpHash(vec3 p) {
  p = fract(p * .1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
/* How far to the nearest crack, then two numbers of this lump's own, 0..1. */
vec3 lumpAt(vec3 p) {
  vec3 cell = floor(p), within = fract(p), lump = vec3(0.);
  float nearest = 9., second = 9.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 neighbour = vec3(x, y, z);
    vec3 other = cell + neighbour;
    vec3 jitter = vec3(lumpHash(other), lumpHash(other + 17.3), lumpHash(other + 41.7));
    float away = length(neighbour + jitter - within);
    if (away < nearest) { second = nearest; nearest = away; lump = other; }
    else second = min(second, away);
  }
  return vec3(second - nearest, lumpHash(lump + 3.7), lumpHash(lump + 9.1));
}
`;

const COLOR_UNDER_PLASTER = /* glsl */ `
vec3 colorUnder(vec3 p, float chance) {
  vec3 q = p * .0105;
  float a = .5 + .5 * sin(q.x + sin(q.z * 1.3) * 1.2);
  float b = .5 + .5 * sin(q.z * .9 - q.x * .4 + 2.);
  vec3 warm = mix(vec3(.93, .24, .17), vec3(.93, .46, .12), a);
  vec3 cool = mix(vec3(.5, .2, .68), vec3(.07, .45, .42), a);
  return mix(warm, cool, smoothstep(.25, .75, b)) * (.86 + .28 * chance);
}
`;

export const FLESH_HEAD = /* glsl */ `
${LUMPS}
${COLOR_UNDER_PLASTER}
uniform float uDust;
uniform float uFlash;
uniform float uLoose;
`;

/** Plaster comes away lump by lump and shows what was under it. Glazed and porous skins have none. */
export const FLAKING = /* glsl */ `
if (uLoose > .001 && fid != ${SURFACE_ID.glaze}. && fid != ${SURFACE_ID.pores}.) {
  vec3 flake = lumpAt(vObj * .042);
  float gone = smoothstep(flake.y, flake.y + .05, uLoose * 1.12 - .03);
  float lifting = smoothstep(flake.y - .35, flake.y, uLoose);
  float crack = 1. - smoothstep(.0, .03 + .09 * lifting, flake.x);
  vec3 under = colorUnder(vObj, flake.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, under * (.75 + .5 * flake.x), max(gone, crack * lifting * .9));
  diffuseColor.rgb *= 1. - .45 * gone * (1. - smoothstep(.02, .1, flake.x));
  totalEmissiveRadiance += under * (gone * .1 + crack * lifting * .3);
}`;

/** Asleep, everything is under grey dust. Struck, everything lights up. */
export const DUST_AND_FLASH = /* glsl */ `
{
  float grey = dot(diffuseColor.rgb, vec3(.32, .5, .18));
  vec3 dusty = grey * vec3(.86, .82, .92) * .8 + vec3(.03, .028, .034);
  diffuseColor.rgb = mix(diffuseColor.rgb, dusty, uDust * .72);
  totalEmissiveRadiance *= 1. - uDust * .85;
  totalEmissiveRadiance += (diffuseColor.rgb * .5 + vec3(.32, .26, .22)) * uFlash;
}`;

/** Red shows through in cracks: `amount` 0..1, `p` in the grain's own space. Needs uRaw. */
export const cracksThrough = (amount: string, p: string): string => /* glsl */ `
if (${amount} > .01) {
  float crack = 1. - smoothstep(.0, .05 + .13 * ${amount}, lumpAt(${p}).x);
  diffuseColor.rgb = mix(diffuseColor.rgb, uRaw * .35, crack);
  totalEmissiveRadiance += uRaw * crack * .18;
}`;
