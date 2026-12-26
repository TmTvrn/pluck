import * as THREE from 'three';
import { angleOf, overshoot } from '../../../../math/index.ts';
import type { Power, Shot, World } from '../../../model/index.ts';
import { FIELD } from '../../../sim/powers/index.ts';
import { ROLE_COLOR } from '../../../theme/index.ts';
import type { CrystalTray, Hoops } from '../../crystals/index.ts';
import { pose } from '../../geometry/index.ts';
import type { Frame } from '../../stage/index.ts';

/** The most you can carry. */
const FULL = 3;
/** The mint ring starts to close this long before the catch. Seconds. */
const CLOSING = 0.8;
/** How wide of the collar it starts. */
const CLOSING_FROM = 34;
const NEVER = 9;
const SMALLEST = 11;
const IVORY = new THREE.Color(ROLE_COLOR.ivory);
const MINT = new THREE.Color(ROLE_COLOR.mint);
const WHITE = new THREE.Color('#ffffff');

const matrix = new THREE.Matrix4();

/**
 * The mark that says catch me: an ivory collar. A mint one closes on it, and when they meet, that is the
 * moment.
 */
export class OfferedCrystals {
  constructor(
    private readonly tray: CrystalTray,
    private readonly collars: Hoops,
  ) {}

  add(shot: Shot, power: Power, height: number, { world, time, calm }: Frame): void {
    const { id, x, y } = shot;
    const hasRoom = world.top.held.length < FULL;
    const secondsLeft = secondsToField(shot, world);
    const isNow = secondsLeft < FIELD.hot && world.phase === 'play' && hasRoom;
    const pop = overshoot(Math.min(1, shot.age / 0.35 + 0.15));
    const size = Math.max(SMALLEST, shot.r) * 1.2 * pop;
    if (power === 'bore') {
      const heading = angleOf(shot.vx, shot.vy);
      pose(matrix, x, height, y, -heading, size, size, size, 0, calm ? 0 : time * 4);
    } else {
      const pitch = calm ? 0.5 : 0.5 + 0.35 * Math.sin(time * 2.3 + id);
      pose(matrix, x, height, y, time * 2.1 + id, size, size, size, pitch, 0.3);
    }
    this.tray.add(power, matrix, isNow ? 0.8 : 0.14);

    const tilt = time * 3 + id;
    pose(matrix, x, height - 2, y, 0, 1, 1, 1, 0.16 * Math.sin(tilt), 0.16 * Math.cos(tilt));
    const collar = size * 1.42 + 2;
    this.collars.add(matrix, collar, 3.1 * pop, isNow ? WHITE : IVORY, isNow ? 0.6 : 0.08);
    if (secondsLeft >= CLOSING || !hasRoom) return;
    const apart = Math.max(0, (secondsLeft - FIELD.hot) / (CLOSING - FIELD.hot));
    this.collars.add(
      matrix,
      collar + 5.5 + CLOSING_FROM * apart,
      isNow ? 3.6 : 2.4,
      MINT,
      isNow ? 0.8 : 0.35,
    );
  }
}

/** How long until the field could catch it, if both of you go on as you are. */
function secondsToField(shot: Shot, { top }: World): number {
  const x = top.x - shot.x;
  const y = top.y - shot.y;
  const distance = Math.hypot(x, y) || 1;
  const away = distance - FIELD.reach - shot.r;
  if (away <= 0) return 0;
  const vx = shot.vx - top.vx * 0.6;
  const vy = shot.vy - top.vy * 0.6;
  const closing = (x * vx + y * vy) / distance;
  return closing > 30 ? away / closing : NEVER;
}
