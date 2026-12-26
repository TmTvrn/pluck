// What the ground is painted with once it moves, worked out for every corner of its mesh.
import * as THREE from 'three';
import { smoothBetween, valueNoise } from '../../../math/index.ts';
import type { LandId } from '../../model/index.ts';
import { LAND_SPECS } from '../../sim/layout/index.ts';
import type { GroundLook } from '../../theme/index.ts';
import { FLOOD_LOOK, LAND_LOOK } from '../../theme/index.ts';
import type { GroundSample, LandSpot } from '../ground/index.ts';
import { HOLD_GROUNDS, LAND_IDS, findPouredLand } from '../ground/index.ts';

type GroundPaint = Record<keyof GroundLook, THREE.Color>;

const paintOf = (look: GroundLook): GroundPaint => ({
  deep: new THREE.Color(look.deep),
  mid: new THREE.Color(look.mid),
  ridge: new THREE.Color(look.ridge),
  vein: new THREE.Color(look.vein),
});
const LAND_PAINT = LAND_IDS.map((land) => paintOf(LAND_LOOK[land]));

/** A land as it lies in the last one: washed some of the way toward its flood colours. */
function pouredPaintOf(land: LandId): GroundPaint {
  const paint = paintOf(LAND_LOOK[land]);
  if (land === 'plaster') return paint;
  const flood = paintOf(FLOOD_LOOK[land]);
  paint.deep.lerp(flood.deep, 0.1);
  paint.mid.lerp(flood.mid, 0.17);
  paint.ridge.lerp(flood.ridge, 0.25);
  paint.vein.lerp(flood.vein, 0.17);
  return paint;
}
export const POURED_PAINT = LAND_IDS.map(pouredPaintOf);

const poured: LandSpot = { land: 0, toSeam: 0 };
function paintAt(x: number, y: number, land: number): GroundPaint {
  const { id, x: centreX, y: centreY } = LAND_SPECS[land]!;
  if (id !== 'plaster') return LAND_PAINT[land]!;
  findPouredLand(x - centreX, y - centreY, poured);
  return POURED_PAINT[poured.land]!;
}

const underHold = new THREE.Color();
/** Fills in the colour of the ground at a point, and the colour its pattern of ridges would have there. */
export function colorGround(
  x: number,
  y: number,
  { land, relief, height }: GroundSample,
  ground: THREE.Color,
  pattern: THREE.Color,
): void {
  const paint = paintAt(x, y, land);
  const stain = smoothBetween(0.45, 0.8, valueNoise(x / 1100, y / 1100, 71));
  ground.copy(paint.deep).lerp(paint.mid, smoothBetween(-0.75, 0.35, relief.height));
  ground.lerp(paint.vein, Math.min(1, relief.vein * 0.75 + stain * 0.35));
  ground.lerp(paint.ridge, smoothBetween(60, 320, height) * 0.42);

  // Dark round each Hold, so that it stands out.
  const darkness = LAND_IDS[land] === 'plaster' ? 0.7 : 0.8;
  for (const hold of HOLD_GROUNDS[land]!) {
    const away = smoothBetween(hold.r * 0.7, hold.r + 300, Math.hypot(x - hold.x, y - hold.y));
    ground.lerp(underHold.copy(paint.deep).lerp(paint.mid, 0.12), darkness * (1 - away));
  }

  ground.multiplyScalar(1 - relief.shade);
  pattern.copy(paint.ridge).multiplyScalar(1 - relief.shade);
}
