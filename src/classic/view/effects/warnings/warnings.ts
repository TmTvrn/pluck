// Everything that is about to hurt you, set in the ground as lit plastic before it happens.
// One language: yellow lamps come on in order and it happens when the last one lights. Red-hot means it can no longer be changed.
// A mint arrow means go here. Only the few most urgent are shown.
import type * as THREE from 'three';
import type { Hold, Minion } from '../../../model/index.ts';
import { cellCentre } from '../../../sim/holds/index.ts';
import type { Frame } from '../../stage/index.ts';
import { ACT_WARNINGS } from './acts.ts';
import type { Threat } from './out-of-sight.ts';
import { markOutOfSight, threatOf } from './out-of-sight.ts';
import { WarningPen, clamp01 } from './pen.ts';
import type { LineOnTop } from './shots.ts';
import { warnOfAim, warnOfCrystal, warnOfRush } from './shots.ts';

const MOST_SHOWN = 4;

interface Warning {
  /** Roughly the seconds until it lands. */
  eta: number;
  draw: () => void;
}

export class Warnings {
  private readonly pen: WarningPen;
  private readonly warnings: Warning[] = [];
  private readonly threats: Threat[] = [];
  private readonly lineOnTop: LineOnTop = { tightness: 0, isLocked: false };

  constructor(scene: THREE.Object3D) {
    this.pen = new WarningPen(scene);
  }

  update(frame: Frame): void {
    this.pen.begin(frame);
    if (frame.world.phase === 'play') {
      this.collect(frame);
      this.drawMostUrgent();
      markOutOfSight(this.pen, this.threats);
    }
    this.pen.end();
  }

  private collect({ world }: Frame): void {
    this.warnings.length = this.threats.length = 0;
    for (const hold of world.holds)
      if (hold.freedAt === undefined && hold.awake && this.pen.isInSight(hold, hold.reach))
        this.collectHold(hold);
    for (const minion of world.minions)
      if (minion.mode === 'warning' && this.pen.isInSight(minion, 200)) this.collectRush(minion);
    for (const shot of world.shots) {
      const threat = shot.fromPlayer ? undefined : threatOf(shot, world);
      if (threat) this.threats.push(threat);
    }
    for (const { aim } of world.holds)
      if (aim) this.threats.push({ x: aim.from.x, y: aim.from.y, eta: aim.total - aim.elapsed });
  }

  private collectHold(hold: Hold): void {
    const { pen } = this;
    const { aim, organ, memory } = hold;
    for (const cell of hold.cells) {
      const { charge } = cell;
      if (cell.hp <= 0 || !cell.power || charge <= 0.02) continue;
      this.add((1 - charge) * 0.55 + 0.35, () => warnOfCrystal(pen, hold, cellCentre(cell), charge));
    }
    if (aim) this.add((aim.total - aim.elapsed) * 0.6, () => warnOfAim(pen, hold, aim, this.lineOnTop));
    const warnOfAct = organ.act && organ.windUp > 0 ? ACT_WARNINGS[organ.act] : undefined;
    const progress = organ.windUp;
    if (warnOfAct) this.add((memory.windFor ?? 1) * (1 - progress), () => warnOfAct(pen, { hold, progress }));
  }

  private collectRush(minion: Minion): void {
    const progress = clamp01(minion.flash);
    this.add(0.5 * (1 - progress) + 0.3, () => warnOfRush(this.pen, minion, progress));
    this.threats.push({ x: minion.x, y: minion.y, eta: 1.2 - progress });
  }

  private add(eta: number, draw: () => void): void {
    this.warnings.push({ eta, draw });
  }

  private drawMostUrgent(): void {
    const { lineOnTop, warnings } = this;
    lineOnTop.tightness = 0;
    lineOnTop.isLocked = false;
    warnings.sort((a, b) => a.eta - b.eta);
    for (let i = 0; i < Math.min(MOST_SHOWN, warnings.length); i++) warnings[i]!.draw();
    // Claws close on you when a line of fire runs through you.
    if (lineOnTop.tightness > 0)
      this.pen.brackets(this.pen.frame.world.top, lineOnTop.tightness, lineOnTop.isLocked);
  }
}
