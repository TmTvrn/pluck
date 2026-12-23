import type { Top } from '../../../model/index.ts';
import type { Frame } from '../../stage/index.ts';

/** What every part of the top needs to know this frame. */
export interface Moment {
  frame: Frame;
  top: Top;
  /** Seconds since the last one. Long after a jump in time, so that everything soft arrives at once. */
  dt: number;
  isDown: boolean;
  /** Where it stands. */
  height: number;
  /** 1 at the instant of a catch, then falling to 0. */
  catchPop: number;
}
