// The threads: thick twisted silk between its posts. It swings, thins and pales as it is drawn, and curls up when it parts.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import type { Thread } from '../sim/index.ts';
import { drawnOf, lengthOf, silkOf } from '../sim/index.ts';
import { CREAM, Ropes, SILKS } from './wool.ts';
import { Many, joined, turned } from '../../../engine/view/index.ts';

/** How high it runs. */
export const HIGH = 30;
const POINTS = 44;
const HOT = new THREE.Color('#fff6e8');

/** Everything that is laid as a rope goes through here, so that it is all one thing to draw. */
export class Silk implements Part {
  readonly ropes: Ropes;
  private readonly posts: Many;
  private readonly wraps: Many;
  private readonly points = new Float32Array(POINTS * 3);
  /** Others with something to lay: legs, coats, hoops, cords. */
  readonly more: ((frame: Frame, ropes: Ropes) => void)[] = [];

  constructor(scene: THREE.Scene) {
    this.ropes = new Ropes(scene, 1700);
    // A turned spindle: glazed cream foot and knob, a waist for the yarn.
    const post = joined([
      [
        turned(
          [
            [0, 0],
            [23, 0],
            [24, 5],
            [17, 9],
            [11, 14],
            [9, 18],
            [9, 44],
            [12, 47],
          ],
          28,
        ),
        '#ffe6c4',
      ],
      [
        turned(
          [
            [12, 47],
            [17, 49],
            [17, 53],
            [10, 56],
            [13, 62],
            [14, 69],
            [9, 76],
            [0, 78],
          ],
          28,
        ),
        '#ff7d4d',
      ],
    ]);
    const glaze = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    });
    this.posts = new Many(scene, post, glaze, 70);
    const wrap = joined([
      [
        turned(
          [
            [9, 18],
            [15, 20],
            [17, 24],
            [15, 27],
            [18, 30],
            [15.5, 33],
            [17, 37],
            [15, 41],
            [9, 43],
          ],
          20,
        ),
        '#ffffff',
      ],
    ]);
    this.wraps = new Many(
      scene,
      wrap,
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      70,
    );
  }

  update(frame: Frame): void {
    const { world, focus, time } = frame;
    const { ropes, posts, wraps } = this;
    ropes.begin();
    posts.begin();
    wraps.begin();
    const isNear = (x: number, y: number): boolean =>
      Math.abs(x - focus.x) < 1500 && y > focus.y - 1700 && y < focus.y + 950;
    const seen = new Set<string>();
    const post = (x: number, y: number, tint: THREE.Color, pull = 0, toX = 0, toY = 0): void => {
      const key = `${Math.round(x)} ${Math.round(y)}`;
      if (seen.has(key) || !isNear(x, y)) return;
      seen.add(key);
      // It gives a little toward what pulls at it.
      const h = heightAt(x, y);
      posts.put([x, h, y], [0, toY * pull * 0.22, -toX * pull * 0.22], [1, 1, 1]);
      wraps.put([x, h, y], [0, toY * pull * 0.22, -toX * pull * 0.22], [1, 1, 1], tint);
    };
    const { threads, posts: all } = silkOf(world);
    // Those with something on them first: that is the colour of their post.
    for (const thread of threads) {
      const { a, b } = thread;
      if (!isNear((a.x + b.x) / 2, (a.y + b.y) / 2)) continue;
      const drawn = drawnOf(thread);
      const long = lengthOf(thread);
      const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
      const tint = SILKS[thread.tint]!;
      if (!thread.isTail) post(a.x, a.y, tint, drawn, ux, uy);
      if (!thread.lasts || thread.isTail) post(b.x, b.y, tint, drawn, -ux, -uy);
      this.layThread(thread, time);
    }
    for (const { x, y } of all) post(x, y, CREAM);
    for (const lay of this.more) lay(frame, ropes);
    ropes.end();
    posts.end();
    wraps.end();
  }

  private layThread(thread: Thread, time: number): void {
    const { beads, a, b } = thread;
    const tint = SILKS[thread.tint]!;
    if (!thread.isWhole) return this.layPieces(thread);
    const drawn = drawnOf(thread);
    const { points } = this;
    const long = lengthOf(thread);
    const grown = thread.lasts || thread.isTail ? 1 : clamp(thread.since / 0.35, 0, 1);
    // Close to parting it trembles all over.
    const shake = Math.max(0, drawn - 0.78) * 16;
    const near = thread.held;
    for (let i = 0; i < POINTS; i++) {
      // Closer together where somebody bends it, so that the corner is round and not cut off.
      const share = i / (POINTS - 1);
      const place = share * (beads.length + 1);
      const low = Math.min(beads.length, Math.floor(place));
      const part = place - low;
      const soft = part * part * (3 - 2 * part);
      const mix = near ? part : soft;
      const [one, two] = [beads[low - 1], beads[low]];
      const x = a.x + (b.x - a.x) * share + (one?.x ?? 0) * (1 - mix) + (two?.x ?? 0) * mix;
      const y = a.y + (b.y - a.y) * share + (one?.y ?? 0) * (1 - mix) + (two?.y ?? 0) * mix;
      const sag = near ? 0 : Math.sin(Math.PI * share) * Math.min(9, long / 60);
      points[i * 3] = x + shake * Math.sin(time * 90 + i * 1.9);
      points[i * 3 + 1] = HIGH - sag + shake * 0.5 * Math.cos(time * 77 + i * 2.3) + 40 * (1 - grown);
      points[i * 3 + 2] = y + shake * Math.cos(time * 83 + i * 2.7);
    }
    // Thin and pale at the corner of the bend, fat where it is slack.
    const at = near?.at ?? 0.5;
    this.ropes.lay({
      points,
      count: POINTS,
      thick: (share) =>
        thread.isTail
          ? // A bulge runs along it, out to where you can take hold.
            13 - 4 * drawn + (near ? 0 : 5 * Math.max(0, Math.sin(share * 9 - time * 6)) ** 6)
          : (10 - 3.6 * drawn) * grown,
      color: (share, long, out) => {
        const bend = Math.exp(-(((share - at) * 5) ** 2));
        // Its loose end is striped like a stocking: no other thread is.
        const isStripe = thread.isTail && long % 58 < 24;
        out
          .copy(isStripe ? CREAM : tint)
          .lerp(HOT, clamp(drawn * 0.75 * (0.4 + 0.6 * bend) + (drawn > 0.85 ? 0.3 : 0), 0, 1));
      },
      glow: (thread.isTail ? 0.34 : 0.2) + 0.4 * drawn,
    });
    if (thread.isTail) this.layTassel(thread, time);
  }

  /** A bow and a tassel at the pin, that jump up and down till somebody comes and pulls. */
  private layTassel(thread: Thread, time: number): void {
    const { b, a } = thread;
    const long = lengthOf(thread);
    const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
    const { points } = this;
    const tint = SILKS[thread.tint]!;
    const hop = thread.held ? 0 : 12 * Math.abs(Math.sin(time * 4.2)) ** 2;
    const count = 18;
    for (const side of [-1, 1]) {
      // One loop of the bow.
      for (let i = 0; i < count; i++) {
        const turn = (i / (count - 1)) * Math.PI * 2;
        const out = 24 * (1 - Math.cos(turn));
        const up = 15 * Math.sin(turn);
        points[i * 3] = b.x - uy * out * side;
        points[i * 3 + 1] = 52 + hop + up + out * 0.35;
        points[i * 3 + 2] = b.y + ux * out * side;
      }
      this.ropes.lay({
        points,
        count,
        thick: () => 7.5,
        color: (_share, _long, out) => out.copy(tint),
        glow: 0.4,
      });
      // And one of its ends.
      for (let i = 0; i < 10; i++) {
        const share = i / 9;
        points[i * 3] = b.x + ux * 34 * share - uy * side * 20 * share;
        points[i * 3 + 1] = 52 + hop - 40 * share * share;
        points[i * 3 + 2] = b.y + uy * 34 * share + ux * side * 20 * share;
      }
      this.ropes.lay({
        points,
        count: 10,
        thick: (share) => 6 + 5 * share,
        color: (share, _long, out) => out.copy(share > 0.7 ? CREAM : tint),
        glow: 0.4,
      });
    }
  }

  /** Two ends fly back to their posts and roll up. */
  private layPieces(thread: Thread): void {
    const { a, b, since } = thread;
    const long = lengthOf(thread);
    const back = 1 - (1 - clamp(since / 0.45, 0, 1)) ** 2;
    // Taken down for good, they fall and are gone.
    const left = thread.lasts ? clamp(1 - (since - 0.5) / 0.5, 0, 1) : 1;
    if (left <= 0) return;
    const { points } = this;
    const tint = SILKS[thread.tint]!;
    for (const [from, to, way] of [
      [a, b, 1],
      [b, a, -1],
    ] as const) {
      const [ux, uy] = [(to.x - from.x) / long, (to.y - from.y) / long];
      const reach = (long / 2) * (1 - back) + 46 * back;
      const count = 26;
      for (let i = 0; i < count; i++) {
        const share = i / (count - 1);
        // Curls tighter toward the loose end.
        const curl = back * share * share;
        const angle = share * share * 13 * back * way + since * 3 * (1 - back);
        const r = 21 * curl + 60 * (1 - back) * back * share;
        const out = reach * share;
        points[i * 3] = from.x + ux * out - uy * Math.cos(angle) * r;
        points[i * 3 + 1] = HIGH - 6 * share + Math.sin(angle) * r + 60 * Math.sin(back * 3.1) * share;
        points[i * 3 + 2] = from.y + uy * out + ux * Math.cos(angle) * r;
      }
      this.ropes.lay({
        points,
        count,
        thick: (share) => (share > 0.94 ? 4 : 7.6) * left,
        color: (_share, _long, out) => out.copy(tint),
        glow: 0.2 + 0.5 * (1 - back),
      });
    }
  }
}
