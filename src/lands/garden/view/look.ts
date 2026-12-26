// A morning in the garden: jade glaze still wet with mist under a high soft sun.
import type { Look } from '../../../engine/view/index.ts';
import { BELLS, LAWN, ROUND } from '../sim/index.ts';

const at = ({ x, y }: { x: number; y: number }): string => `vec2(${x.toFixed(1)}, ${y.toFixed(1)})`;

export const GARDEN_LOOK: Look = {
  clay: '#c3e2cf',
  sunFrom: [-520, 900, -300],
  sun: '#fff3d2',
  sunStrength: 1.95,
  sky: '#d9f3ff',
  skyStrength: 0.52,
  bounce: ['#6fae9a', '#a9c9a0'],
  air: ['#d8efe4', '#eaf3dc'],
  horizon: '#ffe3b8',
  rose: '#f7cfd2',
  high: '#9ed3da',
  pattern: {
    wash: '#7cc3ac',
    line: '#2f8f7d',
    glsl: /* glsl */ `
/* Brushed under the jade: a rose of folded leaves round the Bud, a vine between its grooves, and a sprig in every hollow. */
float brushed(float off, float half_) {
  float soft = max(fwidth(off), .6) * 1.3;
  return 1. - smoothstep(half_ - soft, half_ + soft, abs(off));
}
/* A pointed leaf in rings round a middle. */
vec2 folded(float turn, float count, float r, float from, float to, float wide) {
  float along = (r - from) / (to - from);
  if (along <= 0. || along >= 1.) return vec2(0.);
  float across = (fract(turn * count) - .5) / count * 6.2831853 * r;
  float reach = wide * sin(3.14159 * pow(along, .62));
  float soft = max(fwidth(r), .8) * 1.2;
  float off = reach - abs(across);
  float inside = smoothstep(-soft, soft, off);
  /* Folds run from the foot to the rim, like a shut umbrella. */
  float pleat = brushed(fract(across / max(reach, 1.) * 2.5) - .5, .07) * inside;
  return vec2(inside * (.3 + .7 * step(0., across) * (1. - along)), max(brushed(off, 2.4), pleat * .5));
}
/* A vine that swings in and out, with a leaf in every bend. */
vec2 vine(float turn, float r, float middle, float swings, float swing) {
  float wave = sin(turn * swings * 6.2831853) * swing;
  float line_ = brushed(r - middle - wave, 2.1);
  float bend = turn * swings * 2. + .5;
  float side = mod(floor(bend), 2.) < 1. ? 1. : -1.;
  vec2 leaf = vec2((fract(bend) - .5) / (swings * 2.) * 6.2831853 * r, (r - middle) * side + swing * .15);
  float shape_ = length(leaf * vec2(1., 1. + .012 * abs(leaf.x))) - swing * .52;
  return vec2(smoothstep(1.5, -1.5, shape_), max(line_, brushed(shape_, 1.7)));
}
vec2 sprig(vec2 p, float leaves) {
  float r = length(p);
  if (r > 330.) return vec2(0.);
  float turn = atan(p.y, p.x) / 6.2831853 + .5;
  vec2 all = folded(turn, leaves, r, 60., 236., 40.);
  return max(all, vine(turn, r, 288., leaves * 2., 13.));
}
vec2 patternAt(vec2 p) {
  float r = length(p);
  if (r < 860.) {
    float turn = atan(p.y, p.x) / 6.2831853 + .5;
    vec2 front = folded(turn, 9., r, 118., 446., 88.);
    vec2 back = folded(turn + 1. / 18., 9., r, 210., 452., 62.);
    vec2 all = max(mix(back, vec2(0.), smoothstep(0., .25, front.x)), front);
    all = max(all, vine(turn, r, 738., 20., 26.));
    all.y = max(all.y, max(brushed(r - 806., 1.8), brushed(r - 816., 1.)));
    return min(all, vec2(1.));
  }
  vec2 all = sprig(p - ${at(BELLS)}, 7.);
  all = max(all, sprig(p - ${at(LAWN)}, 8.));
  return max(all, sprig(p - ${at(ROUND)}, 5.) * step(length(p - ${at(ROUND)}), 118.));
}
`,
  },
};
