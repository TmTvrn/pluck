import type { Vec } from '../../../math/index.ts';
import type { Part, World } from '../../model/index.ts';

/** Where two things meet: the point, and the way out of the one that was struck. */
export interface Contact extends Vec {
  nx: number;
  ny: number;
}

/** Something that has just met a solid part. */
export interface Bounce {
  body: { vx: number; vy: number };
  contact: Contact;
  /** How fast they are closing. */
  closing: number;
  /** The top is kicked. A shot is only turned. */
  isTop: boolean;
  /** Seconds since the part was last hit. */
  sinceHit: number;
}

/** The top on its way over a part that does not stop it. */
export interface Pass {
  /** From the middle of the part to the top's path, at the nearest. */
  distance: number;
  speed: number;
  /** The way it is going, and a contact at the middle of the part. */
  contact: Contact;
}

/** What makes one kind of part itself. A new kind is one of these and an entry in PART_BEHAVIOURS. */
export interface PartBehaviour {
  /** Is it in the way of something moving by dx, dy? Left out, it is never in the way of anything. */
  isSolid?(part: Part, dx: number, dy: number): boolean;
  /** Changes the velocity of what has met it. */
  bounce?(part: Part, bounce: Bounce): void;
  /** Does the top meeting it this hard count as a hit, with score and combo? Otherwise it only glows. */
  isHitBy?(part: Part, closing: number): boolean;
  /** One of your shots scores on it as well. */
  countsShots?: boolean;
  /** It throws things on: a shot keeps all its speed, and comes away stronger. */
  isSpringy?: boolean;
  /** Seconds before it answers the top again. Something you lean on or slide along must not chatter. */
  rest?: number;
  /** Knocked down by any hit. */
  isKnockedDown?: boolean;
  rollOver?(world: World, part: Part, pass: Pass): void;
  update?(world: World, part: Part, dt: number): void;
}

/** Sends a body off along the contact at `speed`, keeping what it had sideways. */
export function sendOff({ body, contact, closing }: Bounce, speed: number): void {
  body.vx += contact.nx * (speed + closing);
  body.vy += contact.ny * (speed + closing);
}

export const always = (): boolean => true;
