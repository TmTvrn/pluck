// Three small toys with moods. All of them carry a hot black splinter, so you know not to touch.
import * as THREE from 'three';
import { Spring, overshoot } from '../../../../math/index.ts';
import type { Minion, MinionKind } from '../../../model/index.ts';
import { blackGlass } from '../../crystals/index.ts';
import { pose } from '../../geometry/index.ts';
import type { Frame } from '../../stage/index.ts';
import { BURR } from './burr.ts';
import { Crowd } from './crowd.ts';
import { LUMP } from './lump.ts';
import type { Life, Sight, Stance } from './minion-kind.ts';
import { MOTE } from './mote.ts';

/** How far past the edge of the picture they are still drawn. */
const MARGIN = 60;
const LONGEST_FRAME = 0.05;
/** How awake each looks, 0..1. */
const AWAKE: Record<Minion['mode'], number> = { hunting: 1, patrol: 0.55, warning: 0.4, docked: 0.05 };

const matrix = new THREE.Matrix4();
const stance: Stance = { y: 0, yaw: 0, pitch: 0, roll: 0, scaleX: 1, scaleY: 1, scaleZ: 1 };

export class MinionsView {
  private readonly crowds: Record<MinionKind, Crowd>;
  private readonly allCrowds: readonly Crowd[];
  private readonly lives = new Map<number, Life>();

  constructor(scene: THREE.Scene) {
    const glass = blackGlass();
    this.crowds = {
      mote: new Crowd(scene, MOTE, glass),
      burr: new Crowd(scene, BURR, glass),
      lump: new Crowd(scene, LUMP, glass),
    };
    this.allCrowds = Object.values(this.crowds);
  }

  reset(): void {
    this.lives.clear();
  }

  update(frame: Frame): void {
    const { minions } = frame.world;
    const { visible } = frame;
    for (const crowd of this.allCrowds) crowd.begin();
    for (const minion of minions) {
      const life = this.lifeOf(minion, frame.time);
      if (Math.hypot(minion.x - visible.x, minion.y - visible.y) < visible.r + MARGIN)
        this.draw(minion, life, frame);
    }
    for (const crowd of this.allCrowds) crowd.end();
    if (this.lives.size > minions.length) this.forgetTheGone(frame.time);
  }

  private lifeOf(minion: Minion, time: number): Life {
    let life = this.lives.get(minion.id);
    if (!life) {
      life = { bornAt: time, seenAt: time, heat: 0, turned: 0, squash: new Spring(260, 14) };
      this.lives.set(minion.id, life);
    }
    life.seenAt = time;
    return life;
  }

  private forgetTheGone(time: number): void {
    for (const [id, life] of this.lives) if (life.seenAt < time) this.lives.delete(id);
  }

  private draw(minion: Minion, life: Life, frame: Frame): void {
    const { calm, time } = frame;
    const crowd = this.crowds[minion.kind];
    const sight: Sight = {
      minion,
      life,
      time: calm ? 0 : time + minion.id * 1.7,
      dt: Math.min(LONGEST_FRAME, frame.dt),
      speed: Math.hypot(minion.vx, minion.vy),
      awake: AWAKE[minion.mode],
      isWarning: minion.mode === 'warning',
    };
    const { isWarning } = sight;
    life.heat += (sight.awake - life.heat) * Math.min(1, sight.dt * 9);
    standStill(minion.facing);
    crowd.look.pose(stance, sight);
    const shake = isWarning && !calm ? Math.sin(sight.time * 46) * 1.3 : 0;
    const grown = overshoot(Math.min(1, (time - life.bornAt) * 2.2));
    pose(
      matrix,
      minion.x + shake,
      frame.ground(minion.x, minion.y) + stance.y,
      minion.y,
      -stance.yaw,
      stance.scaleX * grown,
      stance.scaleY * grown,
      stance.scaleZ * grown,
      stance.pitch,
      stance.roll,
    );
    // While it warns, its flash is the warning; otherwise somebody has hit it.
    const warning = isWarning ? 0.4 + 0.6 * Math.min(1, minion.flash || 0.6) : 0;
    crowd.add(matrix, life.heat, warning, isWarning ? 0 : Math.min(1, minion.flash));
  }
}

/** Every pose starts from here. */
function standStill(facing: number): void {
  stance.y = stance.pitch = stance.roll = 0;
  stance.yaw = facing;
  stance.scaleX = stance.scaleY = stance.scaleZ = 1;
}
