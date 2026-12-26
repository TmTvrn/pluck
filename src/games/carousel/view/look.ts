// A fairground in a warm evening: butter-yellow glaze with the stripes of a big top laid out on every floor.
import type { Look } from '../../../engine/view/index.ts';
import { RINK_LAND } from '../sim/index.ts';

const floors = RINK_LAND.hollows.map(({ x, y }) => `vec2(${x.toFixed(1)}, ${y.toFixed(1)})`).join(', ');

export const FAIR: Look = {
  clay: '#fff0cf',
  sunFrom: [-620, 380, -520],
  sun: '#ffdcae',
  sunStrength: 2.15,
  sky: '#cfc4ff',
  skyStrength: 0.52,
  bounce: ['#c08a8a', '#d6a08a'],
  air: ['#e9b6d2', '#f2c6cf'],
  horizon: '#ffd6a0',
  rose: '#ff8fb4',
  high: '#5a4fc4',
  pattern: {
    wash: '#ff6f78',
    line: '#e2467a',
    glsl: /* glsl */ `
vec2 patternAt(vec2 p) {
  vec2 floors[${RINK_LAND.hollows.length}] = vec2[](${floors});
  vec2 at = vec2(1e5);
  for (int i = 0; i < ${RINK_LAND.hollows.length}; i++) if (length(p - floors[i]) < length(at)) at = p - floors[i];
  float r = length(at);
  float turn = atan(at.y, at.x) / 6.2831853;
  float soft = max(fwidth(r), .6) * 1.4;
  // Stripes from the middle to the rim, a scalloped edge, and a ring of dots.
  float stripe = abs(fract(turn * 12.) - .5) * 2.;
  float softTurn = soft * 24. / (6.28 * max(r, 30.));
  float edge = 690. + 22. * abs(sin(turn * 6.2831853 * 12.));
  float tent = smoothstep(.5 - softTurn, .5 + softTurn, stripe) * smoothstep(150., 150. + soft, r) * (1. - smoothstep(edge, edge + soft, r));
  float line = 1. - smoothstep(3., 3. + soft, abs(r - edge));
  line = max(line, 1. - smoothstep(2.5, 2.5 + soft, abs(r - 150.)));
  vec2 cell = vec2((fract(turn * 48.) - .5) * 6.2831853 * r / 48., r - 742.);
  float dots = 1. - smoothstep(9., 9. + soft, length(cell));
  return vec2(max(tent * .85, dots), line);
}
`,
  },
};
