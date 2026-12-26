// Scenes: short stretches in which the land shows you something. A scene may look through the camera, hold the land still
// or play your hands, and for the length of one picture it may change how somebody stands. The game itself never notices:
// whatever a scene has touched is put back before the next tick. Any button ends it.
import type { GameEvent, Intent, World } from '../../engine/model/index.ts';
import type { Film } from '../../engine/view/index.ts';

export type { Film };

export interface Moment {
  /** Seconds since it began, and since the last picture. */
  t: number;
  dt: number;
  world: World;
  calm: boolean;
}

export interface Scene {
  name: string;
  /** Seconds, unless somebody ends it before. */
  lasts: number;
  /** The game stands still meanwhile. Without this it goes on, with `hands` instead of yours. */
  holds?: boolean;
  /** A button counts only from here on: whoever has just struck the last blow is still pressing. */
  deaf: number;
  hands?(moment: Moment): Intent;
  film?(moment: Moment): Film | undefined;
  /** Whether so much of the land is in sight that the shadows had better stay as they are: they cost as much as the rest. */
  isWide?(moment: Moment): boolean;
  /** 0 to 1 of the creature's greeting. */
  greets?(moment: Moment): number | undefined;
  /** Changes what the picture is about to show, and says how to put it back. It may add events for picture and sound. */
  pose?(moment: Moment, tells: GameEvent[]): (() => void) | undefined;
  /** It is over. */
  ends?(isSkipped: boolean): void;
}

export class Theatre {
  scene?: Scene | undefined;
  /** Seconds into it. */
  t = 0;

  play(scene: Scene): void {
    this.stop();
    this.scene = scene;
    this.t = 0;
  }

  /** Somebody pressed something. True when that was what it was for. */
  skip(): boolean {
    if (!this.scene) return false;
    if (this.t >= this.scene.deaf) this.stop(true);
    return true;
  }

  stop(isSkipped = false): void {
    const { scene } = this;
    this.scene = undefined;
    scene?.ends?.(isSkipped);
  }

  /** Moves it on. The scene that is on now, if one still is. */
  advance(dt: number): Scene | undefined {
    if (!this.scene) return undefined;
    this.t += dt;
    if (this.t >= this.scene.lasts) this.stop();
    return this.scene;
  }
}

/** Sets some of it for a moment. What comes back puts it all as it was. */
export function dress<T extends object>(it: T, as: Partial<T>): () => void {
  const before = Object.fromEntries(Object.keys(as).map((key) => [key, it[key as keyof T]]));
  Object.assign(it, as);
  return () => void Object.assign(it, before);
}

export const both =
  (...all: readonly (() => void)[]): (() => void) =>
  () => {
    for (const undo of [...all].reverse()) undo();
  };

/** 0 before `from`, 1 after `to`, soft at both ends. */
export function ease(from: number, to: number, t: number): number {
  const share = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return share * share * (3 - 2 * share);
}

/** Up between the first two, there till the third, down till the last. */
export const during = (a: number, b: number, c: number, d: number, t: number): number =>
  ease(a, b, t) * (1 - ease(c, d, t));

/** Whether this moment is the one in which `at` passes. */
export const passes = ({ t, dt }: Moment, at: number): boolean => t >= at && t - dt < at;

/** One place the camera stands: when, which way round from the south, how far and how high, and what it looks at. */
export type Mark = readonly [
  t: number,
  way: number,
  far: number,
  high: number,
  x: number,
  y: number,
  z: number,
];

/** From mark to mark in one curved line, without a stop on the way. */
export function along(marks: readonly Mark[], t: number): Pick<Film, 'eye' | 'at'> {
  let i = 0;
  while (i < marks.length - 2 && t > marks[i + 1]![0]) i++;
  const mark = (k: number): Mark => marks[Math.min(marks.length - 1, Math.max(0, k))]!;
  const [a, b, c, d] = [mark(i - 1), mark(i), mark(i + 1), mark(i + 2)];
  const span = c[0] - b[0] || 1;
  const s = Math.min(1, Math.max(0, (t - b[0]) / span));
  const at = (k: number): number => {
    const tangent = (before: Mark, after: Mark, here: Mark): number =>
      here === marks[0] || here === marks.at(-1)
        ? 0
        : ((after[k]! - before[k]!) / (after[0] - before[0] || 1)) * span;
    const [m0, m1] = [tangent(a, c, b), tangent(b, d, c)];
    const [s2, s3] = [s * s, s * s * s];
    return (
      (2 * s3 - 3 * s2 + 1) * b[k]! + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * c[k]! + (s3 - s2) * m1
    );
  };
  const [way, far, high, x, y, z] = [at(1), at(2), at(3), at(4), at(5), at(6)];
  return { eye: [x + Math.sin(way) * far, high, z + Math.cos(way) * far], at: [x, y, z] };
}
