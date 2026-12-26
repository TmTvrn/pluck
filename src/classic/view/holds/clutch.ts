// The hand: woven sleeves, stitched pads, and something small and warm in the palm it would rather you did not see.
import * as THREE from 'three';
import type { Vec } from '../../../math/index.ts';
import { Spring, TAU, clamp, smoothstep } from '../../../math/index.ts';
import type { Hold } from '../../model/index.ts';
import { fuse, lathe, moveVertices, sheet } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import type { ToyShape } from './body/index.ts';
import { HoldBody } from './body/index.ts';
import { MUSCLE, STRAP } from './clutch.glsl.ts';
import { CELL_MODEL_RADIUS, Finger, cushion, livingFrom, rearForSwipe, sleeve } from './organs/index.ts';

const FINGERS = 5;
const BONES = 4;
const JOINTS = BONES + 1;
/** Of each bone, once the hand is free and the simulation no longer moves it. */
const BONE_LENGTHS = [42, 48, 44, 40];
/** How far from its middle a free finger grows. */
const PALM_RADIUS = 80;
/** Of the finger where it leaves the palm. */
const ROOT_RADIUS = 32;
/** How much of a wave each finger makes: some are shy. */
const WAVING = [1, 0.35, 0.35, 1, 0.35];
const STRAPS = 3;

export class Clutch extends HoldBody {
  protected override readonly reach = 420;
  private readonly pads = this.addToys(26, cushion(this.skin, this.skin.raw), 0.55);
  private readonly tips = this.addToys(8, fingertip(), 0.55);
  private readonly fingers: readonly Finger[];
  private readonly cup: THREE.Mesh;
  private readonly heart = new THREE.Group();
  private readonly straps: readonly THREE.Mesh[];
  /**
   * How far the straps have slid off, how hard something pulls at them, and how the heart under them beats.
   */
  private readonly slack = { value: 0 };
  private readonly tug = { value: 0 };
  private readonly squeezed = { value: 0 };
  private readonly parting = new Spring(230, 17);
  /** Where its joints were when it let go. */
  private lastJoints: Vec[] | undefined;

  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    const bones = this.addToys(FINGERS * BONES + 4, sleeve(this.skin), 14);
    this.fingers = Array.from({ length: FINGERS }, (_, f) => {
      const radiusAt = (knuckle: number): number =>
        knuckle ? hold.cells[f * BONES + knuckle - 1]!.r : ROOT_RADIUS;
      return new Finger(BONES, bones, this.skin, radiusAt);
    });
    this.cup = this.buildCup();
    this.buildHeart();
    this.straps = this.buildStraps();
  }

  private buildCup(): THREE.Mesh {
    const { main, raw, glow } = this.skin;
    const outline = [
      [88, 0],
      [91, 7],
      [86, 15],
      [74, 20],
      [64, 18],
      [50, 12],
      [0, 9],
    ];
    const cup = moveVertices(lathe(outline, 0, 72), (point) => {
      // A little wider toward each finger.
      const swell = 1 + 0.035 * Math.cos(Math.atan2(point.x, -point.z) * FINGERS);
      point.x *= swell;
      point.z *= swell;
    });
    cup.computeVertexNormals();
    const welt = new THREE.TorusGeometry(80, 3.4, 10, 80).rotateX(Math.PI / 2).translate(0, 18.5, 0);
    return this.addFlesh(
      fuse([
        { geometry: cup, color: main, surface: 'weave' },
        { geometry: welt, color: raw },
      ]),
      { color: '#ffffff', mixed: true, scale: 0.55, glow },
    );
  }

  private buildHeart(): void {
    const { raw, pale, glow } = this.skin;
    this.root.add(this.heart);
    this.addFlesh(
      new THREE.SphereGeometry(30, 40, 28).scale(1, 0.92, 0.94).translate(0, 26, 0),
      { color: raw, scale: 0.4, glow: '#ffe0a0' },
      { ...MUSCLE, uniforms: { uSqueeze: this.squeezed, uBare: this.slack } },
      this.heart,
    );
    this.addFlesh(new THREE.TorusGeometry(35, 10, 14, 52).rotateX(Math.PI / 2).translate(0, 12, 0), {
      color: pale,
      glow,
    });
  }

  private buildStraps(): THREE.Mesh[] {
    const { main, dark, pale, glow } = this.skin;
    const shape = sheet(34, 7, 176, 3.3, 10, 30);
    const uniforms = { uSlack: this.slack, uTug: this.tug, uStitch: { value: pale } };
    return Array.from({ length: STRAPS }, (_, i) =>
      this.addFlesh(
        shape,
        { color: i === 1 ? dark.clone().lerp(main, 0.25) : dark, surface: 'weave', scale: 0.7, glow },
        { ...STRAP, uniforms },
      ),
    );
  }

  protected pose(_frame: Frame): void {
    const { hold, feelings } = this;
    const { x, y } = hold.joints[0] ?? hold;
    const facing = Math.atan2(x - hold.x, hold.y - y);
    if (!feelings.freeFor) this.lastJoints = undefined;
    else this.lastJoints ??= hold.joints.map((joint) => ({ x: joint.x, y: joint.y }));
    for (let f = 0; f < FINGERS; f++) this.poseFinger(f, facing + (f * TAU) / FINGERS);
    this.posePalm(facing);
  }

  private poseFinger(f: number, angle: number): void {
    const { hold, feelings, skin } = this;
    const { organ, memory } = hold;
    const { time, freeFor, windUp } = feelings;
    const finger = this.fingers[f]!;
    const isFist = organ.act === 'fist';
    const isActive = Boolean(organ.act) && !isFist && (memory.finger === f || memory.otherFinger === f);
    const hello = freeFor ? this.greeting() * WAVING[f]! : 0;
    if (freeFor) this.placeFree(f, angle, hello);
    else finger.follow(hold.joints, f * JOINTS);
    finger.pose(
      {
        rear: freeFor ? 0.15 + hello * (0.75 + 0.2 * Math.sin(time * 5 + f)) : this.rear(f, isActive, isFist),
        bones: freeFor ? BONES : livingFrom(hold.cells, f * BONES, BONES),
        heat: isActive || isFist ? windUp * 0.8 : 0,
        time: time + f,
      },
      feelings.dt,
    );
    for (let bone = 0; bone < BONES; bone++) {
      const i = f * BONES + bone;
      const cell = hold.cells[i]!;
      if (cell.hp <= 0 && !freeFor && cell.reload <= 0) continue;
      const isTip = bone === BONES - 1 && !cell.power;
      this.cells.drawKnob(i, isTip ? this.tips : this.pads, {
        at: freeFor ? finger.knuckles[bone + 1]! : cell,
        y: finger.heightAt(bone + 1) + 5,
        modelRadius: CELL_MODEL_RADIUS,
        stone: cell.r * 0.58,
        yaw: finger.yawOf(bone),
        color: bone % 2 ? skin.main : skin.pale,
        staysWhenFree: true,
      });
    }
  }

  private rear(f: number, isActive: boolean, isFist: boolean): number {
    const { organ, memory } = this.hold;
    const { asleep, time } = this.feelings;
    let rear = 0;
    if (organ.stunLeft > 0) rear = 0.12 * Math.sin(time * 9 + f);
    else if (isFist) rear = organ.windUp === 0 ? -0.25 : 0.7 * organ.windUp;
    else if (isActive && (organ.act === 'fence' || organ.act === 'pinch')) rear = 0.25;
    else if (isActive) rear = rearForSwipe(organ.windUp, Boolean(memory.grip));
    return rear * (1 - asleep) - 0.12 * asleep;
  }

  /** Freed, each finger leaves where it was caught and finds a place of its own, to wave from. */
  private placeFree(f: number, angle: number, hello: number): void {
    const { hold, feelings } = this;
    const { time } = feelings;
    const { knuckles } = this.fingers[f]!;
    const settled = smoothstep((feelings.freeFor - 0.2) / 1.6);
    const flex = 0.16 + 0.1 * Math.sin(time * 1.2 + f);
    let x = hold.x + Math.sin(angle) * PALM_RADIUS;
    let y = hold.y - Math.cos(angle) * PALM_RADIUS;
    knuckles.forEach((knuckle, k) => {
      if (k > 0) {
        const bone = k - 1;
        const lean = angle + hello * 0.34 * Math.sin(time * 5.2 + f - bone * 0.5) + flex * (bone - 1) * 0.5;
        x += Math.sin(lean) * BONE_LENGTHS[bone]!;
        y -= Math.cos(lean) * BONE_LENGTHS[bone]!;
      }
      const from = this.lastJoints![f * JOINTS + k]!;
      knuckle.x = from.x + (x - from.x) * settled;
      knuckle.y = from.y + (y - from.y) * settled;
    });
  }

  /** It waves; later only now and then. */
  private greeting(): number {
    const { time, freeFor } = this.feelings;
    const nowAndThen = freeFor < 6.5 ? 1 : 0.35 + 0.65 * smoothstep(Math.sin(time * 0.33) * 3 - 1.6);
    return smoothstep((freeFor - 1.9) / 0.6) * nowAndThen;
  }

  private posePalm(facing: number): void {
    const { feelings, heart, cup, slack } = this;
    const { time, dt, freeFor, isCalm, asleep, windUp, fright, flinch } = feelings;
    const wide = freeFor ? smoothstep((freeFor - 0.5) / 1.3) : this.parted();
    slack.value = clamp(this.parting.pullTo(wide, dt), -0.05, 1.25);
    this.tug.value = feelings.tremble(2, windUp) + (isCalm ? 0 : Math.sin(time * 2.2) * 0.15);
    this.straps.forEach((strap, i) => {
      strap.rotation.y = -facing + (i * TAU) / STRAPS + 0.3;
      strap.position.y = i * 2.2 - slack.value * i * 0.6;
    });
    const pulse = freeFor ? 2.4 : 4 + 5 * windUp + 3 * fright;
    const beat = Math.max(0, Math.sin(time * pulse)) ** 4;
    this.squeezed.value = (beat * 1.2 - 0.3) * (1 - asleep * 0.8);
    const across = 1 + flinch.squash * 0.14 + wide * 0.14;
    heart.position.set(flinch.x, 9 * wide - 5 * asleep, flinch.z);
    heart.scale.set(across, 1 - flinch.squash * 0.2 + wide * 0.08, across);
    cup.rotation.y = -facing;
    cup.position.set(flinch.x * 0.4, 0, flinch.z * 0.4);
  }
}

const fingertip = (): ToyShape => ({
  near: fuse([
    {
      geometry: lathe(
        [
          [0, 0],
          [20, 0],
          [25, 5],
          [26.5, 14],
          [23, 24],
          [14, 30],
          [0, 32],
        ],
        0,
        32,
      ),
      color: '#ffffff',
      tint: true,
      foot: [0.3, 8],
    },
  ]),
});
