// Colours that mean something wherever they appear.
import type { Power } from '../model/index.ts';

export const ROLE_COLOR = {
  ivory: '#fff4e4',
  mint: '#25e0b0',
  steel: '#dfe3ea',
  glass: '#0b070d',
  heat: '#ff2d2d',
  warn: '#ffc62e',
} as const;

export const POWER_COLOR: Record<Power, string> = {
  push: '#ff8a2e',
  split: '#ff5fae',
  bore: '#3d9bff',
  burst: '#8d5cff',
  mend: '#39d98a',
};
