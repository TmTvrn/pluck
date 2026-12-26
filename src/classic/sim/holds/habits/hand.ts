// A set of fingers round a Hold: bones and joints, and what it takes to put one somewhere. The Clutch's, and the Still's.
import type { Vec } from '../../../../math/index.ts';
import { TAU, angleOf, clamp, followShare, mod, pointAt, shortestTurn } from '../../../../math/index.ts';
import type { Hold, Joint, Top } from '../../../model/index.ts';

/** How a finger lies: `lean` from straight out, `curl` between one bone and the next, `stretch` of its bones. */
interface FingerPose {
  lean: number;
  curl: number;
  stretch: number;
}

export interface HandShape {
  fingers: number;
  knuckles: number;
  /** Where its cells and joints begin among the Hold's. Each finger has a socket joint and one for each knuckle. */
  firstCell: number;
  firstJoint: number;
  /** Length of each bone, from the socket out. */
  bones: readonly number[];
  /** How far from the middle of the Hold the sockets are, and which way each faces. */
  socketDistance: number;
  socketAngle(hold: Hold, finger: number): number;
  atRest: FingerPose;
}

/** With fewer knuckles than this a finger can do nothing. */
const LEAST_KNUCKLES = 2;
/** The top is touched within this of a knuckle's edge. */
const TOUCH = 26;
/** Rate at which an idle finger drifts to its rest. */
const REST_RATE = 4;

interface Finger {
  now: FingerPose;
  wanted: FingerPose;
  rate: number;
}

export class Hand {
  readonly count: number;
  private readonly hold: Hold;
  private readonly shape: HandShape;
  private readonly fingers: Finger[];

  constructor(hold: Hold, shape: HandShape, rate: number) {
    this.hold = hold;
    this.shape = shape;
    this.count = shape.fingers;
    this.fingers = Array.from({ length: shape.fingers }, () => ({
      now: { ...shape.atRest },
      wanted: { ...shape.atRest },
      rate,
    }));
  }

  /** Which way a finger points when it does not lean. */
  angleOf(finger: number): number {
    return this.shape.socketAngle(this.hold, finger);
  }

  want(finger: number, lean: number, curl: number, stretch: number, rate: number): void {
    const { wanted } = this.fingers[finger]!;
    wanted.lean = lean;
    wanted.curl = curl;
    wanted.stretch = stretch;
    this.fingers[finger]!.rate = rate;
  }

  /** Lets the fingers sway about their rest, all but those that are busy. */
  relax(time: number, ...busy: readonly number[]): void {
    const { lean, curl, stretch } = this.shape.atRest;
    for (let f = 0; f < this.count; f++)
      if (!busy.includes(f))
        this.want(
          f,
          lean + 0.08 * Math.sin(time * 0.9 + f * 1.7),
          curl + 0.1 * Math.sin(time * 1.3 + f),
          stretch,
          REST_RATE,
        );
  }

  /** Straightens a finger so that its last living knuckle comes down on `place`, or a `share` of the way to it. */
  layOn(finger: number, place: Vec, rate: number, curl = 0, share = 1): void {
    const socket = this.socket(finger);
    const bones = Math.max(1, this.knucklesLeft(finger));
    let length = 0;
    for (let k = 0; k < bones; k++) length += this.shape.bones[k]!;
    const dx = place.x - socket.x;
    const dy = place.y - socket.y;
    const lean = clamp(shortestTurn(this.angleOf(finger), angleOf(dx, dy)), -1.5, 1.5);
    const stretch = clamp((Math.hypot(dx, dy) / length) * share, 0.45, 1.5);
    this.want(finger, lean - curl, curl, stretch, rate);
  }

  /** Living knuckles, counted from the socket. */
  knucklesLeft(finger: number): number {
    let left = 0;
    while (left < this.shape.knuckles && this.hold.cells[this.cellIndex(finger, left)]!.hp > 0) left++;
    return left;
  }

  canUse(finger: number): boolean {
    return this.knucklesLeft(finger) >= LEAST_KNUCKLES;
  }

  isUseless(): boolean {
    return this.fingers.every((_, finger) => !this.canUse(finger));
  }

  /** Fingers that can still do something, nearest to the top first. */
  usable(top: Top): number[] {
    const distance = (finger: number): number => {
      const socket = this.socket(finger);
      return Math.hypot(socket.x - top.x, socket.y - top.y);
    };
    return this.fingers
      .map((_, finger) => finger)
      .filter((finger) => this.canUse(finger))
      .sort((a, b) => distance(a) - distance(b));
  }

  isTouching(finger: number, top: Top): boolean {
    for (let k = 0; k < this.shape.knuckles; k++) {
      const cell = this.hold.cells[this.cellIndex(finger, k)]!;
      if (cell.hp > 0 && Math.hypot(cell.x - top.x, cell.y - top.y) < cell.r + TOUCH) return true;
    }
    return false;
  }

  socket(finger: number): Joint {
    return this.joint(finger, 0);
  }

  /** The last living knuckle, or the first if none is left. */
  tip(finger: number): Joint {
    return this.joint(finger, Math.max(1, this.knucklesLeft(finger)));
  }

  /** The group its cells belong to. */
  groupOf(finger: number): number {
    return this.hold.cells[this.cellIndex(finger, 0)]!.group;
  }

  /** Moves every finger toward what is wanted of it, and its cells and joints with it. */
  pose(dt: number): void {
    for (let f = 0; f < this.count; f++) {
      this.ease(this.fingers[f]!, dt);
      this.poseFinger(f);
    }
  }

  private ease({ now, wanted, rate }: Finger, dt: number): void {
    const share = followShare(rate, dt);
    now.lean += (wanted.lean - now.lean) * share;
    now.curl += (wanted.curl - now.curl) * share;
    now.stretch += (wanted.stretch - now.stretch) * share;
  }

  private poseFinger(finger: number): void {
    const { lean, curl, stretch } = this.fingers[finger]!.now;
    const socketAngle = this.angleOf(finger);
    const socket = this.socket(finger);
    let { x, y } = pointAt(this.hold, socketAngle, this.shape.socketDistance);
    let angle = socketAngle + lean;
    socket.x = x;
    socket.y = y;
    socket.angle = mod(angle, TAU);
    socket.value = curl;
    for (let k = 0; k < this.shape.knuckles; k++) {
      if (k) angle += curl;
      const length = this.shape.bones[k]! * stretch;
      x += Math.sin(angle) * length;
      y -= Math.cos(angle) * length;
      const cell = this.hold.cells[this.cellIndex(finger, k)]!;
      cell.x = x;
      cell.y = y;
      cell.angle = mod(angle, TAU);
      const joint = this.joint(finger, k + 1);
      joint.x = x;
      joint.y = y;
      joint.angle = cell.angle;
      joint.r = cell.r;
      joint.value = curl;
    }
  }

  private cellIndex(finger: number, knuckle: number): number {
    return this.shape.firstCell + finger * this.shape.knuckles + knuckle;
  }

  /** 0 is the socket. */
  private joint(finger: number, place: number): Joint {
    return this.hold.joints[this.shape.firstJoint + finger * (this.shape.knuckles + 1) + place]!;
  }
}

const hands = new WeakMap<Hold, Hand>();

/** Gives a Hold its hand, once its cells and joints are made. */
export function giveHand(hold: Hold, shape: HandShape, rate: number): void {
  hands.set(hold, new Hand(hold, shape, rate));
}

export const handOf = (hold: Hold): Hand => hands.get(hold)!;
