// OWNER: Papermaker. Parallax paper depth behind (and in front of) play, folds and unfolding country, grooves, spools, debris, scraps.
import type { GameEvent } from '../types.ts';
import type { Frame } from './kit.ts';
export class Sky {
  resize(_w: number, _h: number): void {}
  update(_f: Frame, _e: readonly GameEvent[]): void {}
  behind(f: Frame): void { const { c, view: v, g } = f; c.fillStyle = g.back; c.fillRect(v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0); c.strokeStyle = g.near; c.lineWidth = 10; for (const q of f.w.grooves) { c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.stroke(); } }
  /** Nearest layer, over everything but the words. */
  front(_f: Frame): void {}
}
