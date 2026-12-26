// An eye that lives in a mouth. The lips are its lids; when it breathes, it goes down inside.
import * as THREE from 'three';
import { Heading, Spring, clamp, shortestTurn, smoothstep, wander } from '../../../math/index.ts';
import type { Hold } from '../../model/index.ts';
import type { CrystalTray } from '../crystals/index.ts';
import { pose } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Feelings, Mood, Skin } from './body/index.ts';
import { Twitch } from './body/index.ts';
import { Eye, Mouth } from './organs/index.ts';

const MOUTH_RADIUS = 64;
const EYE_RADIUS = 37;
const LIP_COLOR = '#fbeee8';
/** The phase of its organ in which it breathes. */
const BREATHING = 1;
/** From how far away it leans toward you, and from where it braces for a blow. */
const HOPE = { from: 420, over: 260 };
const DREAD = { from: 205, over: 60 };
/** How long it takes to hold out its crystal. Seconds. */
const OFFERING = 3;

const IRIS = { stone: new THREE.Color('#77737d'), alive: new THREE.Color('#ff7a2f') };
const HEART = { stone: new THREE.Color('#bdb9c0'), alive: new THREE.Color('#ffe06a') };

/** An eye that lives in a mouth: what both are after. */
interface Expression {
  gape: number;
  air: number;
  tongueOut: number;
  lick: number;
  /** How high the eye stands in the mouth. */
  eyeHeight: number;
  gaze: number;
  side: number;
  lids: number;
  seam: number;
  pupil: number;
}

/** How it is doing, as the rest of its body knows it. */
export interface Plight {
  /** Nothing left to defend itself with, or free. */
  isAtLast: boolean;
  /** How far it has let itself down. */
  sag: number;
  /** A simulation angle. */
  bearingOfTop: number;
}

const matrix = new THREE.Matrix4();

export class StillFace {
  private readonly mouth: Mouth;
  private readonly eye: Eye;
  private readonly heading = new Heading();
  private readonly gape = new Spring(150, 14);
  private readonly air = new Spring(80, 10);
  private readonly tongueOut = new Spring(70, 10);
  private readonly lick = new Spring(90, 9);
  private readonly eyeHeight = new Spring(60, 11);
  private readonly lids = new Spring(200, 18, 1);
  private readonly pupil = new Spring(110, 13, 0.3);
  private readonly lean = new Spring(60, 9);
  private readonly blink = new Twitch(3, 3, 4);
  /** How far it is holding out its crystal: below 0 it has not thought of it yet. */
  private gift = -0.4;
  /** How far round it has turned since it was freed. */
  private turned = 0;
  /** Set each frame. */
  private plight: Plight = { isAtLast: false, sag: 0, bearingOfTop: 0 };

  constructor(
    parent: THREE.Object3D,
    private readonly hold: Hold,
    private readonly feelings: Feelings,
    skin: Skin,
    mood: Mood,
    private readonly tray: CrystalTray,
  ) {
    this.mouth = new Mouth(parent, MOUTH_RADIUS, new THREE.Color(LIP_COLOR), skin, mood);
    this.eye = new Eye(
      this.mouth.root,
      {
        radius: EYE_RADIUS,
        white: '#fbf3ee',
        iris: '#8f8c94',
        heart: '#d9d6da',
        lid: skin.main,
        fold: new THREE.Color('#e9b7b0'),
        rim: skin.pale,
        surface: 'plaster',
        scale: 0.4,
        glow: skin.glow,
      },
      mood,
    );
  }

  /** It has thought of something to give you. */
  offer(): void {
    this.gift = -0.25;
    this.lids.kick(3);
  }

  /** Its eye takes on colour: 0 stone, 1 alive. */
  warmUp(alive: number): void {
    this.eye.iris.value.copy(IRIS.stone).lerp(IRIS.alive, alive);
    this.eye.heart.value.copy(HEART.stone).lerp(HEART.alive, alive);
  }

  pose(frame: Frame, plight: Plight): void {
    this.plight = plight;
    const { feelings } = this;
    const { isAtLast } = plight;
    const { time, dt, freeFor } = feelings;
    const isAware = feelings.awake > 0.5 && !freeFor;
    const yaw = this.heading.follow(isAware ? this.hold.organ.facing : Math.PI, 9, dt);
    const offAim = isAware ? clamp(shortestTurn(yaw, plight.bearingOfTop), -0.5, 0.5) * 0.7 : 0;
    this.blink.update(
      time,
      dt,
      isAtLast ? { wait: 1, spread: 1.6, fading: 3.4 } : { wait: 2.5, spread: 4, fading: 6 },
    );
    const face = this.holdingOn(yaw, offAim);
    let near = 0;
    let brace = 0;
    if (freeFor) this.lettingGo(face);
    else if (isAtLast && !this.isDormant) {
      const { top } = frame.world;
      const distance = Math.hypot(top.x - this.hold.x, top.y - this.hold.y);
      near = smoothstep((HOPE.from - distance) / HOPE.over);
      brace = smoothstep((DREAD.from - distance) / DREAD.over);
      this.plead(face, near, brace);
      this.holdOutCrystal(yaw);
    }
    this.poseEye(face, yaw);
    this.poseMouth(face, yaw);
    this.leanOver(yaw, near * 0.13 - brace * 0.2);
  }

  /** While it still wants everything to stop. */
  private holdingOn(yaw: number, offAim: number): Expression {
    const { organ } = this.hold;
    const { time } = this.feelings;
    const dizzy = organ.stunLeft > 0 ? 1 : 0;
    const lids = this.isDormant ? 0 : this.plight.isAtLast ? 0.74 + 0.08 * Math.sin(time * 2.7) : 1.5;
    return {
      gape: this.gapeWanted(),
      air: this.airWanted(),
      tongueOut: 0,
      lick: 0,
      eyeHeight: this.eyeHeightWanted(),
      gaze: 0.5 - 0.18 * Math.cos(yaw) + dizzy * Math.cos(time * 7) * 0.35,
      side: offAim + 0.12 * wander(time * 2, 5) + dizzy * Math.sin(time * 7) * 0.4,
      lids: lids * (1 - this.blink.swing * 0.97),
      seam: 0.5,
      pupil: this.pupilWanted(),
    };
  }

  private gapeWanted(): number {
    const { organ } = this.hold;
    if (this.plight.isAtLast) return 1;
    if (organ.act === 'chew') return 0.1 + 0.1 * Math.abs(Math.sin(this.feelings.time * 11));
    if (this.isDormant) return 0.05;
    const { open, beat } = organ;
    if (organ.phase === BREATHING) {
      const breath = beat > 0.05 ? 0.45 + 0.5 * beat : beat < -0.05 ? 0.5 : 0;
      return clamp(Math.max(open * 0.95, breath), 0.06, 1);
    }
    return open < 0.35 ? 0.3 + open * 0.5 : 0.55 + open * 0.5;
  }

  private airWanted(): number {
    const { organ } = this.hold;
    const { time, freeFor } = this.feelings;
    if (freeFor) return -0.2 + 0.2 * Math.sin(time * 1.3);
    if (this.plight.isAtLast) return -0.5 + 0.25 * organ.beat;
    return organ.phase === BREATHING ? organ.beat : organ.windUp * 0.3;
  }

  private eyeHeightWanted(): number {
    const { organ } = this.hold;
    if (this.plight.isAtLast) return 30 + 9 * smoothstep(this.feelings.freeFor / 1.5);
    if (this.isDormant) return -34;
    return organ.phase === BREATHING ? -46 : 14 + 11 * clamp(organ.open, 0, 1);
  }

  private pupilWanted(): number {
    const { organ } = this.hold;
    if (organ.act === 'aim') return 0.12;
    if (this.plight.isAtLast) return 0.62;
    return organ.mood === 'afraid' ? 0.5 : 0.34 + 0.14 * this.feelings.fright;
  }

  /**
   * It holds your look; its eye shuts in a smile; and then the thing that wanted everything to stop begins,
   * slowly, to turn.
   */
  private lettingGo(face: Expression): void {
    const { time, dt, freeFor } = this.feelings;
    const smiling = smoothstep((freeFor - 0.9) / 1.3);
    const openAgain = smoothstep((freeFor - 5) / 0.9);
    const steadyLook = (0.95 - 0.2 * smoothstep(freeFor * 3 - 1)) * smoothstep(freeFor * 7);
    const mayBlink = freeFor < 0.9 || freeFor > 6;
    face.lids =
      (steadyLook * (1 - smiling) + 0.8 * openAgain) * (1 - this.blink.swing * 0.97 * Number(mayBlink));
    face.seam = 0.5 + 0.44 * smiling * (1 - 0.35 * openAgain);
    face.gaze = 0.5;
    face.side = 0.35 * openAgain * wander(time * 0.6, 8);
    face.pupil = 0.5;
    face.tongueOut = 0.75 * (1 - smoothstep(freeFor / 0.8));
    face.lick = face.tongueOut * 0.5;
    this.turned += dt * 1.15 * smoothstep((freeFor - 2.6) / 5);
  }

  /**
   * The last breath. Its tongue is the only hand it has left, so it holds out a green crystal on that: looks at it,
   * looks at you. Come close and it leans toward you; come very close and it shuts its eye tight, because it knows
   * what usually happens next.
   */
  private plead(face: Expression, near: number, brace: number): void {
    const { time, dt } = this.feelings;
    this.gift = Math.min(1, this.gift + dt / OFFERING);
    const offered = Math.max(0, this.gift);
    const looksDown = Math.max(0, Math.sin(time * 1.15 + 1)) ** 6 * (1 - near) * Number(offered > 0.3);
    face.tongueOut = 0.62 + 0.4 * smoothstep(offered * 2);
    face.lick = 0.35 + 0.62 * smoothstep(offered * 1.6) + 0.03 * Math.sin(time * 6);
    face.gaze += 0.42 * looksDown;
    face.side *= 1 - looksDown;
    face.pupil = 0.62 + 0.1 * near;
    face.lids *= 1 - 0.93 * brace;
    face.seam = 0.5 - 0.12 * brace;
  }

  /** On the tip of its tongue. */
  private holdOutCrystal(yaw: number): void {
    const { hold } = this;
    const { time } = this.feelings;
    if (this.gift <= 0.02) return;
    const sagged = 1 - 0.1 * this.plight.sag;
    const out = (0.35 + 1.15 * clamp(this.tongueOut.value, 0, 1.3)) * MOUTH_RADIUS * sagged * 0.93;
    const height = (46 - MOUTH_RADIUS * 0.62 * (1 - clamp(this.lick.value, 0, 1)) + 14) * sagged;
    const size = 15 * smoothstep(this.gift * 1.4);
    pose(
      matrix,
      hold.x + Math.sin(yaw) * out,
      height + 3 + Math.sin(time * 2.2) * 1.2,
      hold.y - Math.cos(yaw) * out,
      time * 0.7,
      size,
      size,
      size,
      0.25,
    );
    this.tray.add('mend', matrix, 0.25 + 0.2 * Math.sin(time * 2.2));
  }

  private poseEye(face: Expression, yaw: number): void {
    const { eye, feelings } = this;
    const { dt, windUp } = feelings;
    eye.flush.value = this.plight.isAtLast ? 0.35 : 0.5 * windUp;
    eye.pupil.value = clamp(this.pupil.pullTo(face.pupil, dt), 0.07, 0.75);
    const height = this.eyeHeight.pullTo(face.eyeHeight, dt);
    eye.root.position.set(feelings.tremble(1, this.isPleading ? 0.7 : 0), height, 0);
    eye.root.visible = height > -30;
    const { gaze, side, seam } = face;
    eye.pose({ gaze, side, lids: Math.max(0, this.lids.pullTo(face.lids, dt)), seam });
    eye.head.rotation.y = -yaw + this.turned;
  }

  private poseMouth(face: Expression, yaw: number): void {
    const { feelings } = this;
    const { time, dt } = feelings;
    const isBegging = this.isPleading && !this.isDormant;
    this.mouth.pose({
      yaw: yaw + this.turned,
      gape: clamp(this.gape.pullTo(face.gape, dt), 0.02, 1.04),
      air: clamp(this.air.pullTo(face.air, dt), -1, 1.4),
      tongueOut: clamp(this.tongueOut.pullTo(face.tongueOut, dt), 0, 1.3),
      lick: clamp(this.lick.pullTo(face.lick, dt), -0.2, 1.1),
      wag: isBegging ? 0.06 * Math.sin(time * 1.3) + feelings.tremble(3, 0.02) : 0,
    });
  }

  /** Mouth and eye together: they lean toward you or away, sag, and when freed sway like a top. */
  private leanOver(yaw: number, toward: number): void {
    const { root } = this.mouth;
    const { feelings } = this;
    const { sag } = this.plight;
    const { time, dt, freeFor, flinch, windUp } = feelings;
    const lean = clamp(this.lean.pullTo(toward, dt), -0.15, 0.2);
    const spinning = smoothstep((freeFor - 2.6) / 5);
    const size = 1 - 0.12 * sag;
    const across = size * (1 + flinch.squash * 0.1);
    root.position.set(
      flinch.x + feelings.tremble(6, windUp * 1.5 + (this.isPleading ? 0.6 : 0)),
      2 + 4 * spinning * Math.abs(Math.sin(time * 1.9)),
      flinch.z,
    );
    root.rotation.set(
      0.07 * spinning * Math.sin(time * 1.9) - Math.cos(yaw) * lean,
      -this.turned,
      0.07 * spinning * Math.cos(time * 1.9) - Math.sin(yaw) * lean,
      'XZY',
    );
    root.scale.set(across, size * (1 - flinch.squash * 0.16) * (1 - 0.1 * sag), across);
  }

  private get isDormant(): boolean {
    return this.feelings.asleep > 0.6;
  }

  /** Nothing left to fight with, and not yet freed. */
  private get isPleading(): boolean {
    return this.plight.isAtLast && !this.feelings.freeFor;
  }
}
