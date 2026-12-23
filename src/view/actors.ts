// OWNER: Spark. The ship, shots both ways, drones, and every warning that harm is coming.
import type { GameEvent } from '../types.ts';
import { ROLE } from '../color.ts';
import type { Frame } from './kit.ts';
export class Actors {
  update(_f: Frame, _e: readonly GameEvent[]): void {}
  /** Lanes and aim lines: under castles and ships. */
  warnings(_f: Frame): void {}
  draw({ c, w }: Frame): void { c.save(); c.translate(w.ship.x, w.ship.y); c.rotate(w.ship.face); c.fillStyle = ROLE.ship; c.beginPath(); c.moveTo(0, -20); c.lineTo(14, 16); c.lineTo(0, 8); c.lineTo(-14, 16); c.fill(); c.restore(); }
}
