import type { Vec } from '../../math/index.ts';
import type { LandId } from './lands.ts';

/** A rail to ride. With `inner`, a spiral: radius goes from r to inner over `turns` turns clockwise from angle `from`. */
export interface Rail extends Vec {
  id: string;
  r: number;
  holdId?: string;
  /** 0 is innermost. */
  lane: number;
  land: LandId;
  spiral?: { inner: number; turns: number; from: number };
}
