// All of it. White, enormous, and holding its breath; then, piece by piece, only somebody.
import * as THREE from 'three';
import { approach, clamp, pointAt, smoothstep } from '../../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import { sharedCrystalTray } from '../crystals/index.ts';
import { pose } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import { HoldBody } from './body/index.ts';
import {
  CELL_MODEL_RADIUS,
  Finger,
  Hoses,
  Plinth,
  bulb,
  cushion,
  livingFrom,
  rearForSwipe,
  sleeve,
  tooth,
} from './organs/index.ts';
import { StillFace } from './still-face.ts';

/** Which cells each part is made of: the first, and how many. */
const LIDS = { first: 0, count: 8 };
const JAWS = { first: 8, count: 14 };
const SHELL = { first: 22, count: 14 };
const FINGER_CELLS = 36;
const CHAMBER_CELLS = 45;
/** Its joints: a hose each, then the jaw, then the fingers. */
const JAW_JOINT = 4;
const FINGER_JOINTS = 5;

/** It has three of each limb, and three bones to a finger. */
const LIMBS = 3;
const BONES = 3;
/** Of a finger where it leaves the body. */
const ROOT_RADIUS = 28;
const HOSE_START = 84;

/** The phases of its organ. */
const GRASPING = 2;
const PLEADING = 3;

const matrix = new THREE.Matrix4();
const color = new THREE.Color();

export class Still extends HoldBody {
  protected override readonly reach = 480;
  private readonly plinth = new Plinth(this.root, this.skin, this.mood);
  private readonly face = new StillFace(
    this.root,
    this.hold,
    this.feelings,
    this.skin,
    this.mood,
    sharedCrystalTray(this.scene),
  );
  private readonly pads = this.addToys(26, cushion(this.skin, this.skin.dark), 0.4);
  private readonly teeth = this.addToys(16, tooth(this.skin), 0.4);
  private readonly bulbs = this.addToys(4, bulb(this.skin), 0.4);
  private readonly hoses: Hoses;
  private readonly fingers: readonly Finger[];
  private readonly limpness = [0, 0, 0];

  /** How much of its plaster has come away, 0..1 and a little over. */
  private loose = 0;
  /** How far it has let itself down, once there is nothing left to defend. */
  private sag = 0;

  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    const { main, glow } = this.skin;
    this.hoses = this.addPool(
      (scene) =>
        new Hoses(
          scene,
          LIMBS,
          { color: main, surface: 'plaster', scale: 0.4, glow },
          new THREE.Color('#ffc9a8'),
          this.mood,
        ),
    );
    const bones = this.addToys(LIMBS * BONES + 1, sleeve(this.skin), 14);
    this.fingers = Array.from({ length: LIMBS }, (_, limb) => {
      const first = FINGER_CELLS + limb * BONES;
      const radiusAt = (knuckle: number): number =>
        knuckle ? hold.cells[first + knuckle - 1]!.r : ROOT_RADIUS;
      return new Finger(BONES, bones, this.skin, radiusAt);
    });
  }

  protected override react(event: GameEvent): void {
    if (event.type === 'act' && event.act === 'offer') this.face.offer();
  }

  protected pose(frame: Frame): void {
    const isAtLast = this.hold.organ.phase >= PLEADING || this.feelings.freeFor > 0;
    this.comeUndone(isAtLast);
    this.poseWalls();
    this.poseJaws();
    this.poseLimbs();
    this.face.pose(frame, { isAtLast, sag: this.sag, bearingOfTop: this.bearingOfTop(frame) });
  }

  /** Its plaster comes away as it is hurt, and shows what was under it. */
  private comeUndone(isAtLast: boolean): void {
    const { organ } = this.hold;
    const { dt, freeFor } = this.feelings;
    const undone = freeFor ? 1 + 0.2 * smoothstep(freeFor / 2.5) : (1 - organ.hp / organ.maxHp) * 0.96;
    this.loose = approach(this.loose, undone, freeFor ? 1.4 : 2.5, dt);
    this.mood.uLoose.value = this.loose;
    this.plinth.pose(freeFor, this.loose * (0.62 + 0.38 * this.sag));
    this.sag = approach(this.sag, isAtLast ? 1 : 0, 1.2, dt);
    this.face.warmUp(clamp(this.loose * 1.15, 0, 1));
  }

  // ---- Lids, shell, jaws, chambers, fingers: each as its own Hold wears it, in white. ----

  private poseWalls(): void {
    for (let i = LIDS.first; i < LIDS.first + LIDS.count; i++) this.cells.drawArc(i, { height: 26, base: 3 });
    for (let i = SHELL.first; i < SHELL.first + SHELL.count; i++) {
      this.cells.drawArc(i, { height: 40, base: 3 });
      if (this.hold.cells[i]!.hp > 0 && this.cells.sunk(i) < 1) this.drawRim(i);
    }
  }

  private drawRim(i: number): void {
    const cell = this.hold.cells[i]!;
    const at = pointAt(cell, cell.angle, cell.r + 7);
    const height = 34 + cell.charge * 9 - this.cells.sunk(i) * 50;
    this.cells.slabs.add(pose(matrix, at.x, height, at.y, -cell.angle), this.skin.pale, {
      length: 2 * cell.halfAngle * cell.r * 0.99,
      thickness: 17,
      height: 16,
      radius: cell.r + 7,
      heat: cell.charge * 0.8,
      seed: i + 60,
      bevel: 7,
    });
  }

  private poseJaws(): void {
    const { cells, joints, organ } = this.hold;
    const bite = organ.act === 'chew' ? 0.6 : 0;
    const pitch = 0.12 + 0.35 * bite - 0.2 * (joints[JAW_JOINT]?.value ?? 0);
    for (let i = JAWS.first; i < JAWS.first + JAWS.count; i++) {
      const cell = cells[i]!;
      this.cells.drawKnob(i, cell.power ? this.pads : this.teeth, {
        y: 5,
        modelRadius: CELL_MODEL_RADIUS,
        stone: cell.r * 0.66,
        seat: 0.55,
        pitch,
      });
    }
  }

  private poseLimbs(): void {
    const { freeFor } = this.feelings;
    const sunk = freeFor ? smoothstep((freeFor - 0.35) / 1.4) : 0;
    if (sunk >= 1) return;
    for (let limb = 0; limb < LIMBS; limb++) {
      this.poseChamber(limb, sunk);
      this.poseFinger(limb, sunk);
    }
  }

  private poseChamber(limb: number, sunk: number): void {
    const { hold, feelings } = this;
    const i = CHAMBER_CELLS + limb;
    const cell = hold.cells[i]!;
    const joint = hold.joints[limb]!;
    if (cell.hp <= 0 && cell.changedAt === Infinity) return;
    const isLimp = cell.hp <= 0 || feelings.freeFor > 0;
    const limp = this.limpness[limb]!;
    this.limpness[limb] = limp + (Number(isLimp) - limp) * Math.min(1, feelings.dt * 6);
    const yaw = -joint.angle + feelings.tremble(limb, 0.008 * feelings.windUp);
    this.hoses.add(pose(matrix, hold.x, 3 - sunk * 34, hold.y, yaw), {
      start: HOSE_START,
      end: joint.r - 20,
      swelling: clamp(joint.value, 0, 1),
      limp: this.limpness[limb]!,
    });
    this.cells.drawKnob(i, this.bulbs, {
      y: 4,
      modelRadius: CELL_MODEL_RADIUS,
      stone: cell.r * 0.54,
      seat: 1.04,
    });
  }

  private poseFinger(limb: number, sunk: number): void {
    const { hold, feelings, skin } = this;
    const { organ, memory } = hold;
    const firstCell = FINGER_CELLS + limb * BONES;
    const alive = livingFrom(hold.cells, firstCell, BONES);
    if (!alive && hold.cells[firstCell]!.changedAt === Infinity) return;
    const finger = this.fingers[limb]!;
    finger.follow(hold.joints, FINGER_JOINTS + limb * (BONES + 1));
    if (alive) {
      const { x, y } = finger.knuckles[0]!;
      pose(matrix, x, 4 - sunk * 40, y, 0, 1.12, 0.9, 1.12);
      this.pads.add(matrix, color.copy(skin.alt), 0, 0, limb, 30);
    }
    const isGrasping = organ.phase === GRASPING;
    const isActive =
      isGrasping && Boolean(organ.act) && (memory.finger === limb || memory.otherFinger === limb);
    const isFist = isGrasping && organ.act === 'fist';
    let rear = 0;
    if (isActive) rear = rearForSwipe(organ.windUp, Boolean(memory.grip));
    else if (isFist) rear = 0.7 * organ.windUp - 0.1;
    finger.pose(
      {
        rear: rear * (1 - feelings.asleep),
        bones: alive,
        heat: isActive || isFist ? feelings.windUp * 0.8 : 0,
        time: feelings.time + limb,
        sunk: sunk * 60,
      },
      feelings.dt,
    );
    for (let bone = 0; bone < BONES; bone++)
      this.cells.drawKnob(firstCell + bone, this.pads, {
        y: finger.heightAt(bone + 1) + 5,
        modelRadius: CELL_MODEL_RADIUS,
        stone: hold.cells[firstCell + bone]!.r * 0.58,
        yaw: finger.yawOf(bone),
      });
  }
}
