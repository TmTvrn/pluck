import type { Vec } from '../../math/index.ts';

export type LandId = 'suede' | 'gill' | 'pith' | 'marrow' | 'tendon' | 'plaster';

export interface Land extends Vec {
  id: LandId;
  r: number;
  holds: string[];
  /** 0 closed off, 1 open to enter. */
  open: number;
  /** 0 held still, 1 moving freely. */
  moving: number;
  done: boolean;
}
