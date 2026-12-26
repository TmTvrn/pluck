// The heart: fat satin rubber, laced shut down the front with bone clasps, on five hoses.
import * as THREE from 'three';
import { Spring, clamp, smoothstep } from '../../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import type { ToyPiece } from '../geometry/index.ts';
import { fuse, lathe, pose } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import { FleshPool, HoldBody } from './body/index.ts';
import { CELL_MODEL_RADIUS, HEART, Hoses, bulb, heartAt, heartShape, seamAt } from './organs/index.ts';

const CHAMBERS = 5;
const CELLS_PER_CHAMBER = 3;
/** The group of the cells that ring the heart itself. */
const RING_GROUP = 5;
/** Where the hoses leave the heart. */
const HOSE_START = 46;
/** Where the clasps sit along the seam, from notch (0) to tip (1). */
const CLASPS = [0.3, 0.44, 0.58, 0.72];
/** Radians a second of the dance it does when freed. */
const TEMPO = 4.4;

const matrix = new THREE.Matrix4();
const heartMatrix = new THREE.Matrix4();
const color = new THREE.Color();

export class Throb extends HoldBody {
  protected override readonly reach = 380;
  private readonly heart = new THREE.Group();
  /** How hard it is squeezed, and how far its seam has parted. */
  private readonly squeezed = { value: 0 };
  private readonly gap = { value: 0 };
  private readonly squeeze = new Spring(300, 16);
  private readonly parting = new Spring(190, 12);
  private readonly hoses: Hoses;
  private readonly bulbs = this.addToys(16, bulb(this.skin), 0.4);
  private readonly bars: FleshPool;
  private readonly claspSeats = CLASPS.map((along) => heartAt(0, along, new THREE.Vector3()));
  private readonly limpness: number[] = Array.from({ length: CHAMBERS }, () => 0);
  /** Which cells are in each chamber, the biggest first. */
  private readonly chambers: readonly (readonly number[])[];

  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    this.chambers = this.limpness.map((_, chamber) =>
      Array.from({ length: CELLS_PER_CHAMBER }, (_, index) =>
        hold.cells.findIndex((cell) => cell.group === chamber && cell.index === index),
      ).filter((i) => i >= 0),
    );
    this.buildHeart();
    this.buildBed();
    this.hoses = this.addPool(
      (scene) =>
        new Hoses(
          scene,
          CHAMBERS,
          { color: '#8f2740', scale: 0.5, glow: '#ffb09a' },
          new THREE.Color('#ffc15a'),
          this.mood,
        ),
    );
    this.bars = this.addPool(
      (scene) =>
        new FleshPool(
          scene,
          CLASPS.length,
          { near: claspShape(this.skin.alt) },
          { color: '#ffffff', mixed: true, scale: 0.4 },
          this.skin.raw,
          this.mood,
        ),
    );
  }

  private buildHeart(): void {
    this.root.add(this.heart);
    const uniforms = {
      uSqueeze: this.squeezed,
      uPart: this.gap,
      uCore: { value: new THREE.Color('#ffb648') },
    };
    this.addFlesh(
      heartShape(),
      { color: '#dc3148', scale: 0.4, glow: '#ff9d8a' },
      { ...HEART, uniforms },
      this.heart,
    );
    // One great stub between the lobes, and a lesser one: rubber, collared in bone.
    const collar = this.skin.main;
    const stubs = [
      ...vessel({ radius: 14, length: 38, x: 7, z: -34, tip: -0.55, yaw: -0.12, collar }),
      ...vessel({ radius: 9, length: 26, x: -17, z: -36, tip: -0.75, yaw: 0.5, collar }),
    ];
    this.addFlesh(fuse(stubs), { color: '#ffffff', mixed: true, scale: 0.4 }, undefined, this.heart);
  }

  private buildBed(): void {
    const { main, glow } = this.skin;
    const rim = [
      [73, 0],
      [75, 5],
      [71, 12],
      [63, 15],
      [55, 11],
      [50, 4],
    ];
    this.addFlesh(lathe(rim, 0, 72), { color: main, surface: 'glaze', scale: 0.35, glow });
  }

  protected override react(event: GameEvent): void {
    if (event.type === 'act' && event.act.endsWith('!')) this.squeeze.kick(event.act === 'pulse!' ? -26 : 12);
  }

  protected pose(_frame: Frame): void {
    const { hold, feelings } = this;
    const { time, dt, freeFor } = feelings;
    const dancing = freeFor ? smoothstep((freeFor - 1.3) / 1) : 0;
    const wide = freeFor
      ? 0.35 * smoothstep((freeFor - 0.3) / 0.6) * (1 - smoothstep((freeFor - 1.2) / 0.8))
      : this.parted();
    this.squeezed.value = clamp(this.squeeze.pullTo(this.beat(dancing), dt), -1.6, 1.5);
    this.gap.value = clamp(this.parting.pullTo(wide, dt), 0, 1.15);
    hold.cells.forEach((cell, i) => {
      if (cell.group === RING_GROUP) this.cells.drawArc(i, { height: 20 });
    });
    for (let i = 0; i < CHAMBERS; i++) this.poseChamber(i, dancing);
    this.poseHeart(time * TEMPO * 0.5, dancing);
    const undone = freeFor ? smoothstep((freeFor - 0.4) / 0.8) : 0;
    this.poseClasps(Math.max(this.gap.value, undone));
  }

  /** Freed, it skips a beat, then finds a better one of its own. */
  private beat(dancing: number): number {
    const { time, freeFor, asleep } = this.feelings;
    if (freeFor) {
      const step = time * TEMPO;
      const lubDub = Math.max(0, Math.sin(step)) ** 6 + 0.6 * Math.max(0, Math.sin(step - 0.9)) ** 6;
      return dancing * (0.7 - 1.7 * lubDub);
    }
    return asleep > 0.5 ? 0.15 * Math.sin(time * 1.1) : this.hold.organ.beat;
  }

  /** A hose, the bulb at its end, and the small ones beside that. */
  private poseChamber(chamber: number, dancing: number): void {
    const { hold, feelings } = this;
    const { time, dt, freeFor, windUp } = feelings;
    const joint = hold.joints[chamber];
    const cells = this.chambers[chamber]!;
    if (!joint || !cells.length) return;
    const isDead = hold.cells[cells[0]!]!.hp <= 0 && !freeFor;
    const limp = this.limpness[chamber]!;
    this.limpness[chamber] = limp + (Number(isDead) - limp) * Math.min(1, dt * 6);
    const sideStep = Math.sin(time * TEMPO * 0.5 + chamber * 1.26);
    const sway = freeFor ? dancing * sideStep * 0.1 : feelings.tremble(chamber, 0.012 * windUp);
    const bob = freeFor ? dancing * Math.max(0, sideStep) * 13 : 0;
    const swelling = this.swellingIn(chamber, dancing);
    this.hoses.add(pose(matrix, hold.x, 0, hold.y, -(joint.angle + sway)), {
      start: HOSE_START,
      end: joint.r - 22,
      swelling: clamp(swelling, 0, 1),
      limp: this.limpness[chamber]!,
    });
    const swollen = isDead
      ? 1
      : 1 + 0.13 * Math.max(0, swelling > 0.8 ? 1 - (swelling - 0.8) * 5 : swelling * 1.25);
    for (const i of cells) {
      const { r, index } = hold.cells[i]!;
      const isMain = index === 0;
      this.cells.drawKnob(i, this.bulbs, {
        y: 1 + bob * (isMain ? 1 : 0.5),
        modelRadius: CELL_MODEL_RADIUS,
        radius: isMain ? r * swollen : r,
        stone: r * (isMain ? 0.54 : 0.5),
        seat: 1.04,
        color: isMain ? this.skin.main : this.skin.alt,
        staysWhenFree: true,
      });
    }
  }

  /** What is going down a hose, 0 at its far end, 1 arrived. */
  private swellingIn(chamber: number, dancing: number): number {
    const { hold, feelings } = this;
    if (feelings.freeFor) return dancing * ((feelings.time * 0.7 + chamber * 0.2) % 1);
    return hold.organ.stunLeft > 0 ? 0 : hold.joints[chamber]!.value;
  }

  /** Freed, it dances, tip swinging. */
  private poseHeart(step: number, dancing: number): void {
    const { heart, feelings } = this;
    const { asleep, flinch, windUp } = feelings;
    const swing = Math.sin(step);
    const across = 1 + flinch.squash * 0.12;
    heart.position.set(
      flinch.x + feelings.tremble(1, windUp * 1.2) + dancing * 6 * swing,
      dancing * Math.abs(swing) * 11 - 4 * asleep,
      flinch.z,
    );
    heart.rotation.set(0, 0.14 + dancing * 0.3 * swing, dancing * 0.14 * swing + flinch.squash * 0.08);
    heart.scale.set(across, 1 - flinch.squash * 0.18 - 0.06 * asleep, across);
  }

  /** The clasps ride on the heart. Undone, they flip open to the sides, one after another. */
  private poseClasps(undone: number): void {
    const { hold, heart, claspSeats } = this;
    const squeezed = this.squeezed.value;
    heart.updateMatrix();
    heartMatrix.makeTranslation(hold.x, 0, hold.y).multiply(heart.matrix);
    claspSeats.forEach((seat, i) => {
      const side = i % 2 ? 1 : -1;
      const spread = 1 + squeezed * 0.13;
      const flip = smoothstep(undone * 1.15 - i * 0.05) * 2.2;
      pose(
        matrix,
        (seamAt(seat.z) + side * (12.5 + undone * 15)) * spread,
        8 + (seat.y - 5 + undone * 1.5 - 8) * (1 + squeezed * 0.08),
        seat.z * spread,
        side > 0 ? Math.PI + flip * 0.9 : -flip * 0.9,
        0.92,
        0.92,
        0.92,
        0,
        0.1 - undone * 0.2,
      );
      this.bars.add(
        matrix.premultiply(heartMatrix),
        color.copy(this.skin.pale),
        this.feelings.windUp * 0.5,
        0,
        i,
      );
    });
  }
}

interface Vessel {
  radius: number;
  length: number;
  x: number;
  z: number;
  /** How far it leans, then which way, in radians. */
  tip: number;
  yaw: number;
  collar: THREE.Color;
}

function vessel({ radius, length, x, z, tip, yaw, collar }: Vessel): ToyPiece[] {
  const stand = (geometry: THREE.BufferGeometry): THREE.BufferGeometry =>
    geometry.rotateX(tip).rotateY(yaw).translate(x, 34, z);
  const pipe = [
    [radius * 1.1, 0],
    [radius, length * 0.5],
    [radius, length],
    [radius * 0.8, length + 2],
    [radius * 0.62, length - 2],
    [radius * 0.6, length * 0.4],
  ];
  const lip = new THREE.TorusGeometry(radius * 1.02, radius * 0.26, 12, 32)
    .rotateX(Math.PI / 2)
    .translate(0, length, 0);
  return [
    { geometry: stand(lathe(pipe, 0, 32)), color: '#a92244' },
    { geometry: stand(lip), color: collar, surface: 'glaze' },
  ];
}

/** A bar with a ball at its hinge. The bar is white, to be tinted. */
const claspShape = (hinge: THREE.Color): THREE.BufferGeometry =>
  fuse([
    {
      geometry: new THREE.CapsuleGeometry(4.2, 21, 6, 14).rotateZ(Math.PI / 2).translate(12.5, 3.5, 0),
      color: '#ffffff',
      surface: 'glaze',
      tint: true,
    },
    {
      geometry: new THREE.SphereGeometry(6, 16, 10).scale(1, 0.75, 1).translate(0, 3.6, 0),
      color: hinge,
      surface: 'glaze',
    },
  ]);
