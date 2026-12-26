// What kicks: round bumpers, and slings along an edge.
import { clamp } from '../../../math/index.ts';
import type { PartBehaviour } from './part-behaviour.ts';
import { always, sendOff } from './part-behaviour.ts';

/** They kick between `least` and `most`, `add` more than a share of what they were hit with, and then rest `rearm` seconds. */
export const BUMPER = { least: 600, add: 210, most: 980, rearm: 0.1 } as const;
/** A sling touched more softly than `trigger` stays slack. */
export const SLING = { trigger: 130, least: 540, add: 260, most: 960, rearm: 0.1 } as const;

export const bumper: PartBehaviour = {
  isSolid: always,
  isHitBy: always,
  countsShots: true,
  isSpringy: true,
  bounce(_, bounce) {
    const { closing } = bounce;
    const kicks = bounce.isTop && bounce.sinceHit > BUMPER.rearm;
    sendOff(
      bounce,
      kicks ? clamp(closing * 0.85 + BUMPER.add, BUMPER.least, BUMPER.most) : Math.max(120, closing * 0.7),
    );
  },
};

export const sling: PartBehaviour = {
  isSolid: always,
  isHitBy: (_, closing) => closing > SLING.trigger,
  countsShots: true,
  isSpringy: true,
  bounce(_, bounce) {
    const { closing } = bounce;
    const kicks = bounce.isTop && bounce.sinceHit > SLING.rearm && closing > SLING.trigger;
    sendOff(bounce, kicks ? clamp(closing * 0.75 + SLING.add, SLING.least, SLING.most) : closing * 0.6);
  },
};
