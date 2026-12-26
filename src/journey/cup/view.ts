// The Cup's island: benches full of onlookers, the Cup itself on its column behind them, and in front of them the rivals you
// have beaten, who have come round to watch.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { World } from '../../engine/model/index.ts';
import { duelOf } from '../../engine/sim/index.ts';
import type { Film, Frame, Part, RivalBody, Scenery } from '../../engine/view/index.ts';
import { Critters, Plants, awake, rivalsIn } from '../../engine/view/index.ts';
import { Sea } from '../home/view/sea.ts';
import { ease } from '../story/theatre.ts';
import { contestOf } from './contest.ts';
import { BENCHES, CUP_ISLE, SEATS } from './land.ts';

const HIGH = [34, 70] as const;
const STAGE = { inner: 440, outer: 528, high: 12 };

export const CUP_SCENERY = (world: World): Scenery => ({
  look: {
    clay: '#f6e6d6',
    sunFrom: [-560, 560, -300],
    sun: '#ffdca8',
    sunStrength: 2.35,
    sky: '#cfd0ff',
    skyStrength: 0.5,
    bounce: ['#a79fd0', '#e6bfa6'],
    air: ['#ffc9c4', '#c7b4f4'],
    horizon: '#ffd9a6',
    rose: '#ff9fc0',
    high: '#5a55d8',
    floats: 'specks',
  },
  parts: (scene, paint) => {
    const isFree = (x: number, y: number): boolean =>
      Math.hypot(x, y) > 420 && (y > 60 || Math.hypot(x, y) > 700);
    return [
      new Sea(scene, CUP_ISLE),
      new Plants(scene, paint, world, isFree, { tufts: 700, blossoms: 120 }),
      new Stand(scene, world),
      new Critters(scene, {
        many: 8,
        from: 24,
        to: 58,
        seats: BENCHES.map(({ x, y, row }) => ({ x, y, high: HIGH[row]! })),
      }),
    ];
  },
});

class Stand implements Part {
  private readonly scene: THREE.Scene;
  private readonly world: World;
  private readonly cup = new THREE.Group();
  /** When each of those you have beaten sat down. */
  private readonly came = new Map<RivalBody, number>();
  private cheer = 0;
  private glee = 0;

  constructor(scene: THREE.Scene, world: World) {
    this.scene = scene;
    this.world = world;
    const [violet, cream, red, gold] = [
      awake('#6a37d6'),
      awake('#fff0d2'),
      awake('#ef3d55'),
      awake('#ffb21e'),
    ];
    Object.assign(gold, { metalness: 0.75, roughness: 0.22 });
    const arc = (inner: number, outer: number, low: number, high: number, stuff: THREE.Material): void => {
      const outline = [
        [inner, low - 40],
        [inner, high - 5],
        [inner + 1.5, high - 1.5],
        [inner + 5, high],
        [outer - 5, high],
        [outer - 1.5, high - 1.5],
        [outer, high - 5],
        [outer, low - 40],
      ]
        .map(([x, y]) => new THREE.Vector2(x, y))
        .reverse();
      // A lathe begins in the south and goes round by the east.
      const step = new THREE.Mesh(
        new THREE.LatheGeometry(outline, 90, Math.PI * 0.49, Math.PI * 1.02),
        stuff,
      );
      step.castShadow = step.receiveShadow = true;
      scene.add(step);
    };
    arc(STAGE.inner, STAGE.outer, 0, STAGE.high, cream);
    arc(STAGE.outer + 8, 612, 0, HIGH[0], violet);
    arc(612, 690, 0, HIGH[1], red);

    // The Cup, high up where everybody sees it.
    const turned = (points: number[][], stuff: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(
        new THREE.LatheGeometry(
          points.map(([x, y]) => new THREE.Vector2(x, y)),
          48,
        ),
        stuff,
      );
      mesh.castShadow = true;
      return mesh;
    };
    const column = turned(
      [
        [62, -60],
        [62, 14],
        [50, 24],
        [40, 40],
        [36, 120],
        [40, 146],
        [54, 156],
        [56, 168],
        [50, 174],
        [0, 174],
      ],
      cream,
    );
    column.position.set(0, 0, -752);
    this.cup.add(
      turned(
        [
          [0, 0],
          [34, 0],
          [36, 6],
          [30, 12],
          [12, 18],
          [8, 34],
          [12, 46],
          [34, 56],
          [54, 82],
          [60, 116],
          [62, 128],
          [57, 130],
          [54, 116],
          [44, 84],
          [0, 66],
        ],
        gold,
      ),
    );
    for (const side of [-1, 1]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(25, 6, 12, 28, Math.PI * 1.25), gold);
      handle.position.set(side * 60, 92, 0);
      handle.rotation.z = side > 0 ? -Math.PI * 0.62 : Math.PI * 0.38;
      handle.castShadow = true;
      this.cup.add(handle);
    }
    this.cup.position.set(0, 175, -752);
    scene.add(column, this.cup);
  }

  update({ events, dt, time }: Frame): void {
    const contest = contestOf(this.world);
    const duel = duelOf(this.world);
    if (!contest || !duel) return;
    for (const { type, size = 0 } of events) {
      if (type === 'duel-hit') this.cheer = Math.max(this.cheer, 0.35 * size);
      if (type === 'duel-out' || type === 'duel-lost') this.cheer = 0.8;
      if (type === 'duel-won') this.cheer = 1;
      if (type === 'cup-won') this.glee = 6;
    }
    this.cheer = Math.max(0, this.cheer - 0.55 * dt);
    this.glee = Math.max(0, this.glee - dt);
    const glee = Math.min(1, this.glee);
    this.cup.rotation.y = time * (0.35 + 3 * glee);
    this.cup.position.y = 175 + 26 * glee * Math.abs(Math.sin(time * 5));
    rivalsIn(this.scene).forEach((rival, i) => {
      if (rival.who === duel.who) return this.came.delete(rival);
      // Whoever has just been beaten hops over to its seat. The first time round the others are still to come.
      const isHere = !!contest.second || contest.beaten > i;
      if (!isHere) return (rival.body.visible = false);
      const { x, y } = SEATS[i]!;
      const since = this.came.get(rival) ?? 0;
      this.came.set(rival, since + dt);
      const share = clamp(since / 0.7, 0, 1);
      const from = rival.body.position.clone();
      rival.sit(x, y, STAGE.high, Math.atan2(-y, -x), time, Math.max(this.cheer, glee));
      if (share >= 1) return;
      const keep = 1 - share ** 2;
      rival.body.position.x += (from.x - rival.body.position.x) * keep;
      rival.body.position.z += (from.z - rival.body.position.z) * keep;
      rival.body.position.y += 130 * 4 * share * (1 - share);
    });
  }
}

const seen = new WeakMap<World, { x: number; y: number }>();
/** It stands before the dish, so that both of you and the front row are always in the picture. */
export function filmCup(world: World, dt: number, time: number, calm: boolean): Film {
  const { top, phase, phaseTime, thrown } = world;
  const duel = duelOf(world)!;
  let at = seen.get(world);
  if (!at) seen.set(world, (at = { x: 0, y: 0 }));
  const share = 1 - Math.exp(-2.6 * dt);
  const isBoth = duel.mood !== 'empty' && duel.mood !== 'over';
  at.x += ((isBoth ? (top.x + duel.x) / 2 : top.x) - at.x) * share;
  at.y += ((isBoth ? (top.y + duel.y) / 2 : top.y) - at.y) * share;
  const near = phase === 'play' && thrown < 0 ? ease(0, 1.6, phaseTime) : 0;
  const sway = calm ? 0 : Math.sin(time * 0.24);
  const mix = (a: number, b: number): number => a + (b - a) * near;
  return {
    eye: [mix(260 * sway, at.x * 0.3), mix(470, 770), mix(1240, 950 + at.y * 0.3)],
    at: [mix(0, at.x * 0.35), mix(70, 10), mix(-150, -34 + at.y * 0.35)],
    share: 1,
  };
}
