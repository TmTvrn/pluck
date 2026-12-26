// What is painted under the bare glaze round the Still, as on old china.
import type { Look } from '../../../engine/view/index.ts';

export const CHINA: NonNullable<Look['pattern']> = {
  wash: '#aabff6',
  line: '#6581dd',
  glsl: /* glsl */ `
/* Painted under the glaze round the Still, as on old china: a flower, and a wreath between the grooves. Wash and line. */
vec2 leafAt(float turn, float count, float r, float from, float to, float wide) {
  float along = (r - from) / (to - from);
  if (along <= 0. || along >= 1.) return vec2(0.);
  float across = abs(fract(turn * count) - .5) / count * 6.2831853 * r;
  float reach = wide * pow(sin(3.14159 * pow(along, .8)), .75);
  float soft = max(fwidth(r), .8) * 1.2;
  float off = reach - across;
  float inside = smoothstep(-soft, soft, off);
  float line = 1. - smoothstep(2.2, 2.2 + soft, abs(off));
  float spine = (1. - smoothstep(1.2, 1.2 + soft, across)) * smoothstep(.06, .2, along) * (1. - smoothstep(.55, .8, along));
  return vec2(inside * (.35 + .65 * along), max(line, spine * .8) * smoothstep(0., .05, along));
}
vec2 patternAt(vec2 p) {
  float r = length(p);
  if (r > 860.) return vec2(0.);
  float turn = atan(p.y, p.x) / 6.2831853 + .5;
  vec2 front = leafAt(turn, 12., r, 120., 432., 60.);
  vec2 back = leafAt(turn + 1. / 24., 12., r, 250., 446., 44.);
  vec2 all = mix(back, vec2(0.), smoothstep(.0, .3, front.x));
  all = max(all, front);
  // The wreath: leaves in pairs, leaning the way round.
  float lean = turn + (r - 585.) * .00022;
  all = max(all, leafAt(lean, 48., r, 552., 622., 15.) * vec2(1.5, 1.));
  all = max(all, leafAt(turn + 1. / 72., 36., r, 726., 800., 22.) * vec2(1.2, 1.));
  float soft = max(fwidth(r), .8) * 1.2;
  all.y = max(all.y, 1. - smoothstep(1.6, 1.6 + soft, abs(r - 820.)));
  return min(all, vec2(1.));
}
`,
};
