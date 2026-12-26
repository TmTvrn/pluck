// Dusk in the workshop: deep indigo lacquer with a running stitch in it, warm low light, and a violet dark beyond.
import type { Look } from '../../../engine/view/index.ts';
import { WHITE_LOOK } from '../../../engine/view/index.ts';

export const DUSK: Look = {
  ...WHITE_LOOK,
  clay: '#30249a',
  sunFrom: [-640, 430, -560],
  sun: '#ffc58a',
  sunStrength: 2.5,
  sky: '#8f86ff',
  skyStrength: 0.75,
  bounce: ['#4a3a86', '#6b4a86'],
  air: ['#1d1548', '#2a1a55'],
  horizon: '#ff9a62',
  rose: '#b04a92',
  high: '#2a2470',
  shine: 0.42,
  floats: 'specks',
  pattern: {
    wash: '#4a3fa6',
    line: '#c9b8ff',
    // Quilting: wide waves of short stitches, and here and there a sewn flower.
    glsl: /* glsl */ `
float stitchAt(float across, float along, float soft) {
  float dash = smoothstep(.0, .06, abs(fract(along / 34.) - .5) - .16);
  return (1. - smoothstep(2.4, 2.4 + soft, abs(across))) * dash;
}
vec2 patternAt(vec2 p) {
  float soft = max(fwidth(p.y), .8) * 1.3;
  float bend = 46. * sin(p.x * .0062) + 26. * sin(p.x * .013 + p.y * .002);
  float row = (p.y + bend) / 168.;
  float line = stitchAt((fract(row) - .5) * 168., p.x + 17. * floor(row), soft);
  // Flowers of eight petals, one to a patch, not in every patch.
  vec2 cell = floor(p / 520.);
  float pick = hash(cell + 3.);
  vec2 q = p - (cell + .5 + .28 * (vec2(hash(cell + 9.), hash(cell + 21.)) - .5)) * 520.;
  float r = length(q), a = atan(q.y, q.x);
  float size = 82. + 46. * hash(cell + 5.);
  float edge = size * (.62 + .38 * abs(cos(a * 4.)));
  float isHere = step(.45, pick);
  float inside = (1. - smoothstep(edge - soft, edge + soft, r)) * isHere;
  float sewn = stitchAt((r - edge) * .8, a * 26. * 34. / 6.2831853, soft) + stitchAt(r - 22., a * 8. * 34. / 6.2831853, soft);
  line = mix(line, 0., (1. - smoothstep(edge + 4., edge + 22., r)) * isHere);
  float sheen = .28 * smoothstep(.35, .5, abs(fract(row) - .5));
  return vec2(max(inside * .8, sheen), clamp(line * .8 + sewn * isHere, 0., 1.));
}
`,
  },
};
