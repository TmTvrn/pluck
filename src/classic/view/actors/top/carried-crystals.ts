import * as THREE from 'three';
import { approach, followShare, shortestTurn } from '../../../../math/index.ts';
import type { CrystalTray, Hoops } from '../../crystals/index.ts';
import { sharedCrystalTray } from '../../crystals/index.ts';
import { pose } from '../../geometry/index.ts';
import type { Moment } from './moment.ts';

/** In throwing order: how far round from the front each one sits, in radians, and its size. */
const PLACES = [
  { aside: 0, size: 1 },
  { aside: 1.05, size: 0.8 },
  { aside: 1.95, size: 0.66 },
];
/** From the middle of the top; further out while the field is up. */
const DISTANCE = 41;
const DISTANCE_WITH_FIELD = 52;
const CRYSTAL_SIZE = 13;
const HEIGHT = 31;
const WHITE = new THREE.Color('#ffffff');

interface Seat {
  angle: number;
  distance: number;
  size: number;
}

const matrix = new THREE.Matrix4();

/** What you carry sits round you in throwing order: the next one is in front, where it will go. */
export class CarriedCrystals {
  private readonly tray: CrystalTray;
  private readonly seats: Seat[] = PLACES.map(() => ({ angle: 0, distance: 40, size: 0 }));

  constructor(scene: THREE.Scene) {
    this.tray = sharedCrystalTray(scene);
  }

  /** The first one has been thrown. */
  moveUp(): void {
    const thrown = this.seats.shift()!;
    thrown.size = 0;
    this.seats.push(thrown);
  }

  pose(moment: Moment): void {
    this.seats.forEach((seat, i) => {
      this.moveSeat(seat, i, moment);
      this.drawCrystal(seat, i, moment);
    });
  }

  /** A white ring round each that was caught at the last moment. */
  drawHotRings({ frame, top, height }: Moment, rings: Hoops): void {
    this.seats.forEach((seat, i) => {
      if (!top.held[i]?.hot || seat.size <= 0.3) return;
      const { x, z } = placeOf(seat, top.x, top.y);
      const tilt = frame.time * 5 + i;
      pose(matrix, x, height + HEIGHT, z, 0, 1, 1, 1, 0.35 * Math.sin(tilt), 0.35 * Math.cos(tilt));
      rings.add(matrix, 15.5 * seat.size, 1.7, WHITE, 0.75);
    });
  }

  private moveSeat(seat: Seat, i: number, { top, dt }: Moment): void {
    const { aside, size } = PLACES[i]!;
    const isTaken = top.held[i] !== undefined;
    const distance = (top.fieldUp ? DISTANCE_WITH_FIELD : DISTANCE) - (i ? 3 : 0);
    seat.angle += shortestTurn(seat.angle, top.facing + aside) * followShare(15, dt);
    seat.size = approach(seat.size, isTaken ? size : 0, isTaken ? 13 : 26, dt);
    seat.distance = approach(seat.distance, distance, 12, dt);
  }

  private drawCrystal(seat: Seat, i: number, { frame, top, height, catchPop }: Moment): void {
    const held = top.held[i];
    if (!held || seat.size < 0.03) return;
    const { x, z } = placeOf(seat, top.x, top.y);
    const bob = frame.calm ? 0 : Math.sin(frame.time * 4 + i * 2) * 2;
    const y = height + HEIGHT + bob;
    const size = CRYSTAL_SIZE * seat.size * (1 + catchPop * 0.35);
    // A borer always points where it will go; the others tumble.
    if (held.power === 'bore') pose(matrix, x, y, z, -seat.angle, size, size, size, 0, frame.time * 3);
    else pose(matrix, x, y, z, frame.time * (held.hot ? 5 : 1.6) + i, size, size, size, 0.5);
    this.tray.add(held.power, matrix, held.hot ? 0.9 : 0.35);
  }
}

const place = { x: 0, z: 0 };

/** Read it before asking for the next. */
function placeOf({ angle, distance }: Seat, x: number, y: number): typeof place {
  place.x = x + Math.sin(angle) * distance;
  place.z = y - Math.cos(angle) * distance;
  return place;
}
