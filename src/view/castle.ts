// OWNER: Papermaker. Walls with height, cells that hold things, the Eye, and the castle opening like a flower.
import { TAU } from '../types.ts';
import type { GameEvent } from '../types.ts';
import { POWER_COLOR } from '../color.ts';
import type { Frame } from './kit.ts';
export class CastleView {
  update(_f: Frame, _e: readonly GameEvent[]): void {}
  draw({ c, w, g }: Frame): void { for (const k of w.castles) { for (const r of k.rings) r.cells.forEach((q, i) => { if (q.hp <= 0) return; const a = r.angle + i * TAU / r.cells.length - Math.PI / 2; const h = Math.PI / r.cells.length - 0.02; c.strokeStyle = q.power ? POWER_COLOR[q.power] : g.paper; c.lineWidth = r.thick; c.beginPath(); c.arc(k.x, k.y, r.r, a - h, a + h); c.stroke(); }); c.fillStyle = g.paperLit; c.beginPath(); c.arc(k.x, k.y, k.eye.r, 0, TAU); c.fill(); } }
}
