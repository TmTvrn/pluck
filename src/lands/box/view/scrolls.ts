// Gold lines in the rose lacquer: a rosette under Old Hum, and scrolls that run on over all of the floor.
import type { Look } from '../../../engine/view/index.ts';

export const SCROLLS: NonNullable<Look['pattern']> = {
  wash: '#ffc65c',
  line: '#c8701c',
  glsl: /* glsl */ `
float goldLine(float off, float half_) {
  float soft = max(fwidth(off), .5) * 1.3;
  return 1. - smoothstep(half_, half_ + soft, abs(off));
}
vec2 patternAt(vec2 p) {
  float r = length(p);
  if (r < 880.) {
    // A rose of twelve petals inside another, between rings.
    float turn = atan(p.y, p.x);
    float petals = 300. + 120. * abs(cos(turn * 6.));
    float inner = 190. + 80. * abs(sin(turn * 6.));
    float outer = 660. + 46. * cos(turn * 24.);
    float line = max(goldLine(r - petals, 3.), goldLine(r - inner, 2.5));
    line = max(line, max(goldLine(r - outer, 2.5), max(goldLine(r - 822., 3.5), goldLine(r - 838., 1.5))));
    float wash = max(step(r, petals) * step(inner, r) * .55, step(r, 838.) * step(822., r));
    return vec2(wash, line);
  }
  // Scrolls: big round tiles, each with a curl in it that turns the other way from its neighbour's.
  vec2 cell = p / 330.;
  vec2 id = floor(cell);
  vec2 at = fract(cell) - .5;
  float way = mod(id.x + id.y, 2.) * 2. - 1.;
  float far = length(at);
  float turn = atan(at.y, at.x * way);
  float curl = abs(fract(turn / 6.2831853 + far * 2.6) - .5) * 2.;
  float soft = max(fwidth(far) * 3., .02);
  float line = (1. - smoothstep(.05, .05 + soft * 2., curl)) * smoothstep(.05, .1, far) * (1. - smoothstep(.36, .4, far));
  float ring = 1. - smoothstep(.008, .008 + soft * .5, abs(far - .43));
  float dot_ = 1. - smoothstep(.05, .05 + soft, length(abs(at) - .5));
  return vec2(dot_ * .8 + (1. - smoothstep(.43, .44, far)) * .18, max(max(line * .85, ring * .7), dot_));
}
`,
};
