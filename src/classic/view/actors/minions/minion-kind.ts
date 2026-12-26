import type * as THREE from 'three';
import type { Spring } from '../../../../math/index.ts';
import type { Minion } from '../../../model/index.ts';
import type { MatteOptions } from '../../materials/index.ts';

/** What the picture remembers of a minion from frame to frame. */
export interface Life {
  /** By the picture's clock. */
  readonly bornAt: number;
  seenAt: number;
  /** How hot it glows, 0..1. */
  heat: number;
  /** How far round it has rolled, in radians. */
  turned: number;
  readonly squash: Spring;
}

/** A minion as it is this frame. */
export interface Sight {
  minion: Minion;
  life: Life;
  /** Each minion's own clock, so that no two move together. It stands still in calm mode. */
  time: number;
  dt: number;
  speed: number;
  /** 0..1. */
  awake: number;
  isWarning: boolean;
}

/** How it stands: height above the ground, turns in radians, and stretch. */
export interface Stance {
  y: number;
  yaw: number;
  pitch: number;
  roll: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
}

/** One sort of minion. Its front is -z, and it is modelled at its real size. */
export interface MinionLook {
  skin: Pick<MatteOptions, 'surface' | 'scale'>;
  /** The toy itself, painted. */
  body: () => THREE.BufferGeometry;
  /** The hot black splinters that say not to touch. */
  thorns: () => THREE.BufferGeometry;
  /** Changes what it needs to of a stance at rest, facing where it looks. */
  pose: (stance: Stance, sight: Sight) => void;
}
