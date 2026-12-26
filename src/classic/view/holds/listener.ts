// The ear: a coil of amber silicone round a drum, under a hood that turns to hear you.
import * as THREE from 'three';
import { Heading, Spring, approach, pointAt, smoothstep, wander } from '../../../math/index.ts';
import type { Cell, GameEvent, Hold } from '../../model/index.ts';
import { lathe, pose, taperedTube } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import { FleshPool, HoldBody, Twitch } from './body/index.ts';
import { DRUM, DRUM_RADIUS, coilPath, hair } from './listener-shapes.ts';
import { Hood, leaf } from './organs/index.ts';

const HAIRS_PER_CELL = 4;
const MOST_HAIRS = 110;
/** How long it stays pricked up after a noise. Seconds. */
const ALERT = 0.5;

const UP = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const color = new THREE.Color();
const root = new THREE.Vector3();
const lean = new THREE.Vector3();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();

export class Listener extends HoldBody {
  protected override readonly reach = 400;
  /** Everything that turns to listen. */
  private readonly ear = new THREE.Group();
  /** How hard the skin of the drum shakes, and how far it bulges. */
  private readonly drumShake = { value: 0 };
  private readonly drumBulge = { value: 0 };
  private readonly hood: Hood;
  private readonly innerHood: Hood;
  private readonly hairs: FleshPool;
  private readonly heading = new Heading();
  private readonly curl = new Spring(120, 13, 1);
  private readonly flick = new Twitch(3, 2, 3);
  private buzz = 0;
  /** When it last heard something, and last cried out. By the picture's clock. */
  private heardAt = -9;
  private criedAt = -9;

  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    // Its wall lies down instead, soft and low.
    this.cells.sinkWhenFree = false;
    this.root.add(this.ear);
    this.buildCoilRoot();
    this.buildDrum();
    const { main, raw, pale, glow } = this.skin;
    this.hood = new Hood(
      this.ear,
      {
        leaves: leaf({ width: 250, thickness: 7, height: 88, taper: 0.16, spansAcross: 46, spansUp: 20 }),
        inside: raw.clone().lerp(pale, 0.35),
        radius: 58,
        foot: 8,
        ribs: 2.1,
      },
      { color: main, scale: 0.4, glow },
      this.mood,
    );
    this.innerHood = new Hood(
      this.ear,
      {
        leaves: leaf({ width: 158, thickness: 6, height: 54, taper: 0.25, spansAcross: 32, spansUp: 14 }),
        inside: raw.clone().lerp(pale, 0.55),
        radius: 49,
        foot: 14,
        ribs: 0.8,
      },
      { color: pale, glow },
      this.mood,
    );
    this.hairs = this.addPool(
      (scene) =>
        new FleshPool(scene, MOST_HAIRS, { near: hair() }, { color: '#ffffff', glow }, raw, this.mood),
    );
  }

  /** The root the wall grows from: one long fold along the coil. */
  private buildCoilRoot(): void {
    const { raw, dark, glow } = this.skin;
    const girth = (t: number): number => 25 * Math.min(1, 0.3 + 5 * Math.sin(Math.min(t, 1 - t) * 3));
    this.addFlesh(taperedTube(coilPath(this.hold.cells), girth, 150, 14).scale(1, 0.2, 1), {
      color: raw.clone().lerp(dark, 0.55),
      surface: 'glaze',
      scale: 0.3,
      glow,
    });
  }

  private buildDrum(): void {
    const { main, raw, glow } = this.skin;
    const rim = [
      [60, 0],
      [62, 6],
      [58, 14],
      [52, 18],
      [55, 25],
      [51, 31],
      [45, 32.5],
      [40, 29],
      [40, 20],
    ];
    this.addFlesh(
      lathe(rim, 0, 64),
      { color: main, surface: 'ribbed', scale: 0.6, glow },
      undefined,
      this.ear,
    );
    this.addFlesh(
      new THREE.RingGeometry(0.5, DRUM_RADIUS, 48, 16).rotateX(-Math.PI / 2),
      { color: raw, surface: 'glaze', scale: 0.35, glow: '#ffc0c0' },
      { ...DRUM, uniforms: { uAmp: this.drumShake, uPush: this.drumBulge, uClock: this.mood.uClock } },
      this.ear,
    );
  }

  /** It hears every loud thing in the world. */
  protected override hear(event: GameEvent, frame: Frame): void {
    if (!isLoud(event)) return;
    this.heardAt = frame.time;
    this.buzz = Math.max(this.buzz, 0.7);
  }

  protected override react(event: GameEvent, frame: Frame): void {
    if (event.type === 'act') this.criedAt = event.act.endsWith('!') ? frame.time : -9;
  }

  protected pose(frame: Frame): void {
    this.shakeDrum(frame);
    this.poseWall();
    this.poseHood(frame);
    this.poseEar();
  }

  private shakeDrum(frame: Frame): void {
    const { organ } = this.hold;
    const { time, dt, awake, isCalm } = this.feelings;
    if (organ.act === 'shriek') this.buzz = Math.max(this.buzz, 0.5 + organ.windUp);
    if (frame.time - this.criedAt < 0.05) this.buzz = 1.4;
    this.buzz *= Math.exp(-dt * 2.6);
    this.drumShake.value = isCalm ? Math.min(0.3, this.buzz) : this.buzz + 0.04 * awake;
    const bulge = (organ.open > 0.35 ? 0.8 : 0) + 0.25 * Math.sin(time * 2.2);
    this.drumBulge.value = approach(this.drumBulge.value, bulge, 8, dt);
  }

  private poseWall(): void {
    const { cells } = this.hold;
    const { freeFor, worldTime } = this.feelings;
    const lying = freeFor ? smoothstep((freeFor - 0.4) / 1.8) : 0;
    cells.forEach((cell, i) => {
      const height = (42 - (12 * i) / cells.length) * (1 - 0.68 * lying);
      this.cells.drawArc(i, { height, stone: 14.5 });
      const age = worldTime - cell.changedAt;
      const isSpringingUp = age >= 0 && age < 0.4;
      if (cell.hp <= 0 || isSpringingUp) return;
      if (!cell.power || lying > 0) this.drawRim(cell, i, height);
      if (!cell.power) this.drawHairs(cell, i, height);
    });
  }

  /** A rolled edge along the top of the wall. */
  private drawRim(cell: Cell, i: number, height: number): void {
    const { pale, main } = this.skin;
    const at = pointAt(cell, cell.angle, cell.r + 6);
    this.cells.slabs.add(
      pose(matrix, at.x, height - 9 + cell.charge * 9, at.y, -cell.angle),
      color.copy(pale).lerp(main, 0.2),
      {
        length: 2 * cell.halfAngle * cell.r * 0.985,
        thickness: 15,
        height: 15,
        radius: cell.r + 6,
        heat: cell.charge * 0.8,
        seed: i + 40,
        bevel: 7,
      },
    );
  }

  /** Hairs lean toward whatever it is listening to. */
  private drawHairs(cell: Cell, i: number, height: number): void {
    const { hold, feelings } = this;
    const { pale, raw } = this.skin;
    const heard = hold.joints[0];
    const heardX = heard ? heard.x - hold.x : 0;
    const heardY = heard ? heard.y - hold.y : 1;
    const interest = (heard?.value ?? 0) * feelings.awake;
    for (let k = 0; k < HAIRS_PER_CELL; k++) {
      const along = (k + 0.5) / HAIRS_PER_CELL - 0.5;
      const angle = cell.angle + along * 2 * cell.halfAngle * 0.86;
      const at = pointAt(cell, angle, cell.r - 8);
      const x = heardX + hold.x - at.x;
      const y = heardY + hold.y - at.y;
      const distance = Math.hypot(x, y) || 1;
      const reach = 0.2 + 0.75 * interest;
      const sway = this.swayOfHair(i, k, angle);
      lean.set((x / distance) * reach + sway * 0.5, 1, (y / distance) * reach + sway * 0.4);
      matrix.compose(
        root.set(at.x, height - 3, at.y),
        turn.setFromUnitVectors(UP, lean.normalize()),
        size.setScalar(0.9 + 0.25 * interest),
      );
      this.hairs.add(matrix, color.copy(pale).lerp(raw, 0.25 + 0.3 * (k % 2)), interest * 0.25, 0, i);
    }
  }

  private swayOfHair(i: number, k: number, angle: number): number {
    const { time, freeFor, isCalm } = this.feelings;
    if (freeFor) return Math.sin(time * 1.5 + angle * 3) * 0.3;
    const buzzing = this.buzz * 0.5 * (isCalm ? 0 : Math.sin(time * 47 + i * 3 + k * 5));
    return buzzing + 0.06 * Math.sin(time * 2 + k + i);
  }

  /** Curled over the drum when shut, thrown back when it can be hurt. */
  private poseHood(frame: Frame): void {
    const { organ } = this.hold;
    const { time, dt, freeFor, isCalm, asleep, windUp } = this.feelings;
    this.flick.update(time, dt, { wait: 1.5, spread: 4, fading: 4 });
    const wide = freeFor ? smoothstep(freeFor / 1.6) : this.parted();
    const shy = organ.mood === 'afraid' ? 0.25 : 0;
    const alert = frame.time - this.heardAt < ALERT ? 1 : 0;
    let curl =
      0.0215 * (1 - wide) -
      0.006 * wide +
      shy * 0.02 * (1 - wide) -
      windUp * 0.004 +
      alert * -0.003 +
      asleep * 0.006;
    if (freeFor) curl = -0.009 + 0.004 * Math.sin(time * 0.9);
    else if (organ.stunLeft > 0) curl -= 0.004 * Math.sin(time * 9);
    const curled = this.curl.pullTo(curl * 40, dt) / 40;
    const { strength } = this.flick;
    const twitch = isCalm ? 0 : Math.sin(strength * 19) * strength * 0.004;
    this.hood.pose(curled + twitch, 0.12 + 0.42 * wide);
    this.innerHood.pose(curled * 1.25 + twitch * 0.5, 0.05 + 0.42 * wide);
  }

  private poseEar(): void {
    const { feelings, ear } = this;
    const { organ } = this.hold;
    const { time, dt, freeFor, asleep, flinch } = feelings;
    const isAware = feelings.awake > 0.4;
    const roaming = Math.PI + wander(time * 0.25, 2) * 0.4;
    const yaw = this.heading.follow(
      freeFor ? Math.PI + Math.sin(time * 0.45) * 0.5 : isAware ? organ.facing : roaming,
      9,
      dt,
    );
    const shiver = feelings.tremble(4, feelings.windUp * 1.6 + (organ.mood === 'afraid' ? 0.8 : 0));
    const breath = feelings.isCalm ? 0 : Math.sin(time * 1.5) * 0.008;
    const across = 1 + flinch.squash * 0.1 + breath;
    ear.position.set(flinch.x + shiver, -5 * asleep, flinch.z);
    ear.scale.set(across, 1 - flinch.squash * 0.15 - breath - 0.08 * asleep, across);
    ear.rotation.set(freeFor ? 0.05 * Math.sin(time * 0.9) : 0.05 * this.flick.strength, -yaw, 0);
  }
}

const isLoud = ({ type }: GameEvent): boolean =>
  type === 'surge' || type === 'part' || type === 'break' || type === 'throw';
