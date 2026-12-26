import * as THREE from 'three';
import { TAU, overshoot, smoothstep } from '../../../../math/index.ts';
import type { GameEvent, Power } from '../../../model/index.ts';
import { bladesOf } from '../../../sim/powers/index.ts';
import type { CrystalTray } from '../../crystals/index.ts';
import { sharedCrystalTray } from '../../crystals/index.ts';
import { pose } from '../../geometry/index.ts';
import type { Moment } from './moment.ts';

/** Seconds a puff lasts. */
const PUFF = 0.5;
/** How far a burst reaches when nothing says otherwise. */
const BURST_REACH = 120;
/** The shield flickers when it has less than this left. Seconds. */
const NEARLY_OVER = 3;

/** What putting on a power looks like, for the ones that are over at once. */
interface Puff {
  power: Power;
  startedAt: number;
  x: number;
  y: number;
  reach: number;
}

const matrix = new THREE.Matrix4();

/** A power you wear, drawn as crystals about you. */
export class WornCrystals {
  private readonly tray: CrystalTray;
  private readonly puffs: Puff[] = [];
  private readonly draw: Partial<Record<Power, (moment: Moment) => void>> = {
    push: (moment) => this.drawShield(moment),
    split: (moment) => this.drawBlades(moment),
    bore: (moment) => this.drawDrill(moment),
  };

  constructor(scene: THREE.Scene) {
    this.tray = sharedCrystalTray(scene);
  }

  clear(): void {
    this.puffs.length = 0;
  }

  react(event: GameEvent, time: number): void {
    if (event.type === 'wear')
      this.puffs.push({ power: event.power, startedAt: time, x: event.x, y: event.y, reach: BURST_REACH });
    if (event.type === 'clear-glass')
      for (const puff of this.puffs) if (puff.power === 'burst') puff.reach = event.r;
  }

  pose(moment: Moment): void {
    const { worn } = moment.top;
    if (worn) this.draw[worn.power]?.(moment);
    const { time } = moment.frame;
    for (const puff of this.puffs) {
      const t = (time - puff.startedAt) / PUFF;
      if (t > 1) continue;
      if (puff.power === 'burst') this.drawBurst(puff, t, moment);
      if (puff.power === 'mend') this.drawMending(t, moment);
    }
    while (this.puffs.length && time - this.puffs[0]!.startedAt > PUFF) this.puffs.shift();
  }

  /** Slabs of crystal, walking round. */
  private drawShield({ frame, top, height }: Moment): void {
    const { left } = top.worn!;
    const strength = left < NEARLY_OVER ? 0.5 + 0.5 * Math.sin(left * 14) : 1;
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * TAU + frame.time * 0.9;
      const x = top.x + Math.sin(angle) * 41;
      const z = top.y - Math.cos(angle) * 41;
      pose(matrix, x, height + 22, z, -angle, 17, 13, 4.6, -0.25);
      this.tray.add('push', matrix, 0.18 + 0.4 * strength);
    }
  }

  private drawBlades({ frame, height }: Moment): void {
    for (const blade of bladesOf(frame.world)) {
      pose(matrix, blade.x, height + 20, blade.y, -frame.time * 16, 16, 5, 16);
      this.tray.add('split', matrix, 0.7);
    }
  }

  /** A ring of points turning in front of you, the way you are going. */
  private drawDrill({ frame, top, height }: Moment): void {
    const heading = Math.atan2(top.vx, -top.vy);
    for (let i = 0; i < 5; i++) {
      const turn = frame.time * 14 + (i / 5) * TAU;
      const aside = Math.cos(turn) * 19;
      pose(
        matrix,
        top.x + Math.sin(heading) * 34 + Math.cos(heading) * aside,
        height + 22 + Math.sin(turn) * 19,
        top.y - Math.cos(heading) * 34 + Math.sin(heading) * aside,
        -heading,
        12,
        12,
        24,
      );
      this.tray.add('bore', matrix, 0.8);
    }
  }

  /** Thrown outward from where you were. */
  private drawBurst({ x, y, reach }: Puff, t: number, { height }: Moment): void {
    const distance = 26 + (reach - 26) * (1 - (1 - t) ** 3);
    const size = 17 * Math.sin(Math.min(1, t * 1.15) * Math.PI) + 0.01;
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * TAU;
      pose(
        matrix,
        x + Math.sin(angle) * distance,
        height + 14 + Math.sin(t * Math.PI) * 26,
        y - Math.cos(angle) * distance,
        i,
        size,
        size,
        size,
        t * 9,
        t * 7,
      );
      this.tray.add('burst', matrix, 0.9 * (1 - t));
    }
  }

  /** Drawn in to you. */
  private drawMending(t: number, { top, height }: Moment): void {
    const distance = 74 * (1 - smoothstep(t));
    const size = 11 * overshoot(t * 2) * (1 - t * t) + 0.01;
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * TAU + t * 5;
      const x = top.x + Math.sin(angle) * distance;
      const z = top.y - Math.cos(angle) * distance;
      pose(matrix, x, height + 20 + 40 * Math.sin(t * Math.PI), z, angle, size, size, size, 0.6);
      this.tray.add('mend', matrix, 0.7);
    }
  }
}
