import * as THREE from 'three';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { Hoops } from '../../crystals/index.ts';
import type { Moment } from './moment.ts';

/** Seconds between one ring and the next. */
const SPACING = 0.035;
/** How much of itself a ring loses in a second. */
const FADING = 3.6;
const MOST_RINGS = 9;
const MOST_RINGS_CALM = 3;
const MINT = new THREE.Color(ROLE_COLOR.mint);

interface Ring {
  x: number;
  y: number;
  height: number;
  /** 1 when left behind, 0 gone. */
  strength: number;
}

const matrix = new THREE.Matrix4();

/** A surge leaves rings of itself behind. */
export class SurgeTrail {
  /** Oldest first. */
  private readonly rings: Ring[] = [];
  private secondsToNext = 0;

  clear(): void {
    this.rings.length = 0;
  }

  update({ frame, top, height, dt }: Moment): void {
    this.secondsToNext -= dt;
    const isSurging = top.surgeLeft > 0 || top.worn?.power === 'bore';
    if (isSurging && this.secondsToNext <= 0) {
      this.rings.push({ x: top.x, y: top.y, height: height + 23, strength: 1 });
      this.secondsToNext = SPACING;
      if (this.rings.length > (frame.calm ? MOST_RINGS_CALM : MOST_RINGS)) this.rings.shift();
    }
    for (const ring of this.rings) ring.strength -= dt * FADING;
    while (this.rings.length && this.rings[0]!.strength <= 0) this.rings.shift();
  }

  draw(hoops: Hoops): void {
    for (const { x, y, height, strength } of this.rings) {
      matrix.makeTranslation(x, height - (1 - strength) * 8, y);
      hoops.add(matrix, 8 + 21 * strength, 0.5 + 3.4 * strength, MINT, 0.35 * strength);
    }
  }
}
