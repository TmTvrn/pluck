// The white world before anything else: warm porcelain under a low evening sun.
import type { Look } from '../../../engine/view/index.ts';
import { PORCELAIN } from '../../../engine/view/index.ts';
import { CHINA } from './china.ts';

export const WHITE_LOOK: Look = {
  clay: PORCELAIN,
  sunFrom: [-640, 405, -640],
  sun: '#ffe9c8',
  sunStrength: 2.06,
  sky: '#cdd1ff',
  skyStrength: 0.46,
  bounce: ['#9c96c2', '#c8bdd4'],
  air: ['#e6e4f5', '#f3e7e0'],
  horizon: '#ffc9a3',
  rose: '#f6b9cf',
  high: '#a9b4f2',
  pattern: CHINA,
};
