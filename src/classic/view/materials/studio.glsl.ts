/** A photographer's studio as arithmetic: a coloured cyclorama, one big soft box at the key light and one cool strip opposite. Crisp where a blurred map would smear. Reads LIGHT_UNIFORMS. */
export const STUDIO_GLSL = /* glsl */ `
uniform vec3 uKeyDir;
uniform vec3 uKey;
uniform vec3 uFill;
uniform vec3 uSky;
uniform vec3 uHorizon;
uniform vec3 uBounce;

/* What a mirror facing this way in the world would show. */
vec3 studioAt(vec3 direction, float softness) {
  vec3 color = mix(uBounce * .55, uHorizon * .9, smoothstep(-.45 - softness, .02 + softness * .5, direction.y));
  color = mix(color, uSky, smoothstep(.0, .3 + softness, direction.y));
  float edge = .05 + softness;

  vec3 boxAcross = normalize(cross(vec3(0., 1., 0.), uKeyDir));
  vec3 boxUp = cross(uKeyDir, boxAcross);
  float towardBox = dot(direction, uKeyDir);
  vec2 inBox = abs(vec2(dot(direction, boxAcross), dot(direction, boxUp))) / max(towardBox, .05);
  color += uKey * 3.6 * step(0., towardBox)
    * (1. - smoothstep(.42 - edge, .42 + edge, inBox.x))
    * (1. - smoothstep(.26 - edge, .26 + edge, inBox.y))
    / (1. + softness * 5.);

  vec3 stripDir = normalize(vec3(-uKeyDir.x, .32, -uKeyDir.z));
  vec3 stripAcross = normalize(cross(vec3(0., 1., 0.), stripDir));
  float towardStrip = dot(direction, stripDir);
  vec2 inStrip = vec2(abs(dot(direction, stripAcross)), abs(direction.y - .42)) / max(towardStrip, .05);
  color += uFill * 1.7 * step(0., towardStrip)
    * (1. - smoothstep(.8 - edge, .8 + edge, inStrip.x))
    * (1. - smoothstep(.07, .07 + edge * 2., inStrip.y))
    / (1. + softness * 3.);
  return color;
}
`;
