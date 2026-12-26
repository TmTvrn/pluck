import * as THREE from 'three';
import { angleOf } from '../../../../math/index.ts';
import type { Shot } from '../../../model/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { CrystalTray, Hoops } from '../../crystals/index.ts';
import { pose } from '../../geometry/index.ts';
import type { Frame } from '../../stage/index.ts';

interface Kind {
  /** Of what the simulation says it is. */
  size: number;
  /** How far the copies it drags reach behind it, and how many there are, itself included. */
  trail: number;
  copies: number;
  /** Radians a second. */
  spin: number;
  light: number;
}

const PLAIN: Kind = { size: 1.4, trail: 78, copies: 4, spin: 13, light: 0.55 };
/** Thrown again right after a last-moment catch. */
const HOT: Kind = { ...PLAIN, size: 1.7, trail: 104, light: 0.95 };
/** A piece of one that split. */
const SPLINTER: Kind = { size: 1.1, trail: 26, copies: 2, spin: 19, light: 0.55 };
const COPIES_CALM = 2;
const SMALLEST = 9;
const IVORY = new THREE.Color(ROLE_COLOR.ivory);
const MINT = new THREE.Color(ROLE_COLOR.mint);

const matrix = new THREE.Matrix4();

/** Yours now. Heavier, quicker, and dragging the shape of itself. */
export class ThrownCrystals {
  constructor(
    private readonly tray: CrystalTray,
    private readonly collars: Hoops,
  ) {}

  add(shot: Shot, height: number, { time, calm }: Frame): void {
    const { x, y, vx, vy, power = 'push' } = shot;
    const kind = shot.splinter ? SPLINTER : shot.hot ? HOT : PLAIN;
    const light = shot.hot ? HOT.light : kind.light;
    const fade = shot.splinter ? Math.min(1, (shot.life - shot.age) * 4) : 1;
    const size = Math.max(SMALLEST, shot.r) * kind.size * fade;
    const speed = Math.hypot(vx, vy) || 1;
    const heading = angleOf(vx, vy);
    const trail = Math.min(shot.age * speed, kind.trail);
    const spin = time * kind.spin + shot.id;
    const copies = calm ? COPIES_CALM : kind.copies;
    for (let i = 0; i < copies; i++) {
      const behind = i / copies;
      const copyX = x - (vx / speed) * (behind * trail);
      const copyY = y - (vy / speed) * (behind * trail);
      const copySize = size * (behind ? 0.62 - behind * 0.5 : 1);
      // A borer points where it goes; the others tumble.
      const isBorer = power === 'bore';
      const yaw = isBorer ? -heading : -heading + spin * 0.35 - behind * 2;
      const pitch = isBorer ? 0 : spin * 0.8 - behind * 2;
      pose(matrix, copyX, height, copyY, yaw, copySize, copySize, copySize, pitch, isBorer ? spin : 0);
      this.tray.add(power, matrix, light * (1 - behind * 0.5));
    }
    if (shot.splinter) return;
    pose(matrix, x, height, y, -heading, 1, 1, 1, -Math.PI / 2 + 0.25);
    this.collars.add(matrix, size * 1.12, shot.hot ? 4 : 2.6, shot.hot ? MINT : IVORY, shot.hot ? 0.7 : 0.15);
  }
}
