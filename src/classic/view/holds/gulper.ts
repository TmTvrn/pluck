// The mouth: foam lips open to the sky, two rows of teeth that slide shut, and a tongue with opinions.
import * as THREE from 'three';
import { Heading, Spring, clamp, smoothstep, wander } from '../../../math/index.ts';
import type { GameEvent } from '../../model/index.ts';
import { pose } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import { HoldBody, Twitch } from './body/index.ts';
import { CELL_MODEL_RADIUS, Mouth, cushion, tooth } from './organs/index.ts';

const LIP_COLOR = new THREE.Color('#ffb59a');
const MOUTH_RADIUS = 66;
const GUM_RADIUS = 162;
const GUM_THICKNESS = 50;
const GUMS_PER_SIDE = 3;
const MOST_CELLS = 22;
/** Just enough to start a swallow; it runs on to 1 by itself. */
const FIRST_GULP = 0.001;

/** What the lips and tongue are after. */
interface Expression {
  gape: number;
  air: number;
  tongueOut: number;
  lick: number;
  facing: number;
}

const matrix = new THREE.Matrix4();
const color = new THREE.Color();

export class Gulper extends HoldBody {
  protected override readonly reach = 340;
  private readonly mouth = new Mouth(this.root, MOUTH_RADIUS, LIP_COLOR, this.skin, this.mood);
  private readonly cushions = this.addToys(MOST_CELLS, cushion(this.skin), 0.5);
  private readonly teeth = this.addToys(MOST_CELLS, tooth(this.skin), 0.5);
  private readonly heading = new Heading();
  private readonly gape = new Spring(170, 15);
  private readonly air = new Spring(90, 10);
  private readonly tongueOut = new Spring(120, 11, 0.2);
  private readonly lick = new Spring(90, 7);
  /** The tip of its tongue shows now and then. */
  private readonly peep = new Twitch(4, 7, 2);
  private gulp = 0;
  private snap = 0;

  protected override react(event: GameEvent): void {
    if (event.type === 'organ-hit' || event.type === 'grab') this.gulp = FIRST_GULP;
    if (event.type !== 'act') return;
    if (event.act === 'spit!' || event.act === 'blow!') {
      this.peep.strength = 1;
      this.lick.kick(9);
    }
    if (event.act === 'chew!') this.snap = 1;
  }

  protected pose(_frame: Frame): void {
    const { time, dt, freeFor } = this.feelings;
    if (this.gulp > 0) this.gulp += dt * 1.3;
    if (this.gulp > 1) this.gulp = 0;
    this.snap = Math.max(0, this.snap - dt * 3);
    this.peep.update(time, dt, { wait: 3, spread: 5, fading: 0.8 });
    const lying = freeFor ? smoothstep((freeFor - 0.5) / 1.5) : 0;
    this.poseGums(lying);
    this.poseTeeth(lying);
    this.poseMouth(freeFor ? this.sighing() : this.eating());
  }

  /** How far the jaws are apart, in radians each way. */
  private get jaw(): number {
    return this.hold.joints[0]?.value ?? 0;
  }

  /** The gum the teeth stand in runs from the front of each jaw to the hinge behind. */
  private poseGums(lying: number): void {
    const { hold, skin } = this;
    const { facing, beat } = hold.organ;
    const open = this.jaw * 1.05;
    const span = (Math.PI - open) / GUMS_PER_SIDE;
    for (const side of [-1, 1])
      for (let i = 0; i < GUMS_PER_SIDE; i++) {
        const angle = facing + side * (open + span * (i + 0.5));
        const x = hold.x + Math.sin(angle) * GUM_RADIUS;
        const z = hold.y - Math.cos(angle) * GUM_RADIUS;
        this.cells.slabs.add(pose(matrix, x, -1, z, -angle), color.copy(skin.dark).lerp(skin.raw, 0.25), {
          length: span * GUM_RADIUS * 0.995,
          thickness: GUM_THICKNESS,
          height: 10 + this.waveAt(angle, lying) * 0.5 + 2 * Math.max(0, beat),
          radius: GUM_RADIUS,
          seed: i,
          bevel: 4,
        });
      }
  }

  private poseTeeth(lying: number): void {
    const { hold, feelings } = this;
    const { time, freeFor, windUp, isCalm } = feelings;
    const { organ } = hold;
    const bite = this.snap + (organ.act === 'chew' ? 0.7 : 0);
    hold.cells.forEach((cell, i) => {
      const isFront = cell.group < 2 && cell.index < 7;
      const lean =
        0.1 +
        0.35 * bite -
        (isFront ? 0.55 * this.jaw * 0.5 : 0) -
        0.5 * lying +
        feelings.tremble(i, windUp * 0.05);
      const bob = isCalm ? 0 : Math.max(0, organ.beat) * 2 * Math.sin(time * 5 + i);
      const common = {
        y: 5 + this.waveAt(cell.angle, lying) + bob,
        modelRadius: CELL_MODEL_RADIUS,
        staysWhenFree: true,
      };
      if (cell.power && cell.hp > 0 && freeFor < 1.2)
        this.cells.drawKnob(i, this.cushions, {
          ...common,
          stone: cell.r * 0.68,
          seat: 0.55,
          pitch: lean * 0.6,
        });
      else this.cells.drawKnob(i, this.teeth, { ...common, pitch: lean, color: this.skin.main });
    });
  }

  /** Freed, its jaws ripple. */
  private waveAt(angle: number, lying: number): number {
    const { time, freeFor } = this.feelings;
    return freeFor ? Math.sin(time * 1.6 + angle * 2) * 2.4 * lying : 0;
  }

  /** While it holds on, it is all appetite. */
  private eating(): Expression {
    const { organ } = this.hold;
    const { time, asleep } = this.feelings;
    const { beat, windUp } = organ;
    const breathing = beat > 0.05 ? 0.35 + 0.4 * beat : beat < -0.05 ? 0.5 : 0;
    let gape = clamp(Math.max(organ.open, this.jaw * 0.55, breathing), 0, 1);
    if (organ.act === 'chew') gape = 0.1 + 0.12 * Math.abs(Math.sin(time * 11));
    if (windUp > 0) gape = Math.min(gape, 0.12 + 0.3 * windUp);
    gape = gape * (1 - asleep) + 0.1 * asleep;
    let tongueOut = gape > 0.5 ? 0.35 + 0.35 * Math.max(0, beat) : 0;
    if (organ.stunLeft > 0) tongueOut = 1.15;
    if (asleep > 0.6) tongueOut = 0.42;
    if (this.peep.strength > 0 && gape < 0.5) {
      gape = Math.max(gape, 0.2);
      tongueOut = 0.5 * this.peep.swing;
    }
    return {
      gape,
      air: beat + (windUp > 0 && organ.act !== 'inhale' ? windUp * 0.8 : 0),
      tongueOut,
      lick: beat > 0 ? 0.5 * beat : 0,
      facing: organ.facing,
    };
  }

  /** Freed: one enormous breath in, one long sigh, and then only small ones. */
  private sighing(): Expression {
    const { time, freeFor } = this.feelings;
    const breathIn = smoothstep(freeFor / 0.9);
    const sigh = smoothstep((freeFor - 1) / 1.6);
    const smallBreaths = freeFor > 3.4 ? 0.22 * Math.sin(time * 1.1) : 0;
    return {
      gape: 0.2 + 0.75 * breathIn * (1 - sigh) + 0.32 * sigh,
      air: 1.5 * breathIn * (1 - sigh) - 0.35 * sigh * (1 - smoothstep((freeFor - 2.6) / 1)) + smallBreaths,
      tongueOut: 0.15 + 0.95 * sigh + 0.06 * Math.sin(time * 1.1),
      lick: freeFor > 3 ? 0.18 * Math.max(0, Math.sin(time * 0.7)) : 0,
      facing: Math.PI + 0.35,
    };
  }

  private poseMouth(wanted: Expression): void {
    const { mouth, feelings } = this;
    const { time, dt, asleep, flinch } = feelings;
    const { beat, stunLeft } = this.hold.organ;
    mouth.pose({
      yaw: this.heading.follow(wanted.facing, 6, dt),
      gape: clamp(this.gape.pullTo(wanted.gape, dt), 0.02, 1.05),
      air: clamp(this.air.pullTo(wanted.air, dt), -1.2, 1.7),
      tongueOut: clamp(this.tongueOut.pullTo(wanted.tongueOut, dt), 0, 1.3),
      lick: clamp(this.lick.pullTo(wanted.lick, dt), -0.4, 1.2),
      wag: 0.35 * wander(time * (stunLeft > 0 ? 3 : 0.8), 4) + feelings.tremble(2, 0.05 * Math.max(0, beat)),
      gulp: this.gulp,
    });
    const shiver = feelings.tremble(5, feelings.windUp * 1.6);
    const across = 1 + flinch.squash * 0.12;
    mouth.root.position.set(flinch.x + shiver, -3 * asleep, flinch.z);
    mouth.root.scale.set(across, 1 - flinch.squash * 0.18, across);
  }
}
