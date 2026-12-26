// The eye: wet, heavy-lidded, and unable to hide what it feels.
import * as THREE from 'three';
import { Heading, Spring, approach, clamp, shortestTurn, smoothstep, wander } from '../../../math/index.ts';
import type { Hold } from '../../model/index.ts';
import { NORMAL_OF_FORM } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import type { FleshBend } from './body/index.ts';
import { HoldBody, Twitch } from './body/index.ts';
import { Eye } from './organs/index.ts';

const EYE_RADIUS = 55;
/** How high the eye's middle sits in its bed. */
const SEAT_HEIGHT = 27;
/** Where it rolls to when it is freed, from its bed. */
const RESTING_PLACE = { x: 126, z: 62 };
const OUTER_ARC_HEIGHT = 22;
const INNER_ARC_HEIGHT = 25;

/** A soft skirt the organ sits in, folded into the ground. */
const MOUND: FleshBend = {
  name: 'mound',
  vertex: /* glsl */ `
uniform float uClock;
varying float vUp;
vec3 form(vec3 point) {
  float angle = atan(point.z, point.x);
  float folds = .035 * sin(angle * 7. + sin(angle * 3.) * 1.5) * smoothstep(0., 14., point.y);
  point.xz *= 1. + folds + .012 * sin(uClock * 1.7);
  return point;
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vUp = point.y;
  normal = normalOf(point, normal);
  point = form(point);
}
`,
  fragment: 'varying float vUp;',
  paint: 'diffuseColor.rgb *= .62 + .38 * smoothstep(0., 20., vUp);',
};

/** Everything about the eye that changes from frame to frame. */
interface Look {
  gaze: number;
  side: number;
  lids: number;
  seam: number;
  squint: number;
  x: number;
  y: number;
  z: number;
  roll: number;
  nod: number;
}

export class Looker extends HoldBody {
  private readonly eye = this.makeEye();
  private readonly heading = new Heading();
  private readonly lids = new Spring(260, 20);
  private readonly pupil = new Spring(130, 13, 0.3);
  private readonly blink = new Twitch(2, 9, 5);
  /**
   * Now and then it glances about: how long until the next, how far aside, and where its side look has got
   * to.
   */
  private readonly glance = { secondsToNext: 0, aside: 0, side: 0 };

  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    const { alt, raw, glow } = this.skin;
    this.addFlesh(
      new THREE.TorusGeometry(58, 19, 22, 84).rotateX(Math.PI / 2).translate(0, 8, 0),
      { color: alt, surface: 'hide', scale: 0.42, glow },
      { ...MOUND, uniforms: { uClock: this.mood.uClock } },
    );
    this.addFlesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2).translate(0, 3, 0), {
      color: raw.clone().multiplyScalar(0.55),
      surface: 'glaze',
    });
  }

  private makeEye(): Eye {
    const { main, raw, pale, glow } = this.skin;
    const look = {
      radius: EYE_RADIUS,
      white: '#ffe2cb',
      iris: '#ff7a2f',
      heart: '#ffe06a',
      lid: main,
      fold: raw,
      rim: pale,
      surface: 'hide',
      scale: 0.42,
      glow,
    } as const;
    return new Eye(this.root, look, this.mood);
  }

  protected pose(frame: Frame): void {
    this.hold.cells.forEach((cell, i) =>
      this.cells.drawArc(i, { height: cell.group ? OUTER_ARC_HEIGHT : INNER_ARC_HEIGHT }),
    );
    const { feelings, eye } = this;
    const { dt } = feelings;
    this.updateBlink();
    this.updateFlush();
    const look = this.lookAbout(frame);
    if (feelings.freeFor) this.lookFree(look);
    eye.pupil.value = clamp(this.pupil.pullTo(this.pupilSize(), dt), 0.07, 0.75);
    look.lids = Math.max(0, this.lids.pullTo(look.lids, dt));
    eye.pose(look);
    eye.head.rotation.y = -this.heading.angle;
    this.place(look);
  }

  /** What it does with itself while it holds on. */
  private lookAbout(frame: Frame): Look {
    const { hold, feelings } = this;
    const { organ } = hold;
    const { time, dt, asleep, flinch } = feelings;
    // Attention: its aim when it has one, else you; when idle it glances about.
    const isAware = feelings.awake > 0.5 && !feelings.freeFor;
    const yaw = this.heading.follow(
      isAware ? organ.facing : Math.PI + wander(time * 0.3, 1) * 0.3,
      organ.windUp > 0 ? 18 : 9,
      dt,
    );
    const offAim = isAware ? clamp(shortestTurn(yaw, this.bearingOfTop(frame)), -0.6, 0.6) : 0;
    const dizzy = organ.stunLeft > 0 ? smoothstep(organ.stunLeft) : 0;
    const seat = 0.5 - 0.2 * Math.cos(yaw);
    return {
      gaze: seat + dizzy * Math.cos(time * 7) * 0.4,
      side: this.lookAside(offAim) + dizzy * Math.sin(time * 7) * 0.45,
      lids: this.lidsWanted(),
      seam: seat - 0.02 + asleep * 0.35,
      squint: organ.windUp > 0 ? 0.35 * Math.sin(Math.min(1, organ.windUp * 3) * Math.PI) : 0,
      x: flinch.x,
      y: SEAT_HEIGHT,
      z: flinch.z,
      roll: 0,
      nod: 0,
    };
  }

  private lookAside(offAim: number): number {
    const { glance, feelings } = this;
    const { time, dt } = feelings;
    glance.secondsToNext -= dt;
    if (glance.secondsToNext <= 0) {
      glance.secondsToNext = 0.5 + Math.abs(wander(time, 3)) * 2.2;
      glance.aside = this.hold.organ.windUp > 0 ? 0 : wander(time * 7, 5) * 0.22;
    }
    glance.side = approach(glance.side, clamp(offAim * 0.6 + glance.aside, -0.5, 0.5), 26, dt);
    return glance.side;
  }

  /** Heavy lids say whether it can be hurt: a slit is shut, wide is open. Fright and aim pull them up. */
  private lidsWanted(): number {
    const { organ } = this.hold;
    const { asleep, fright } = this.feelings;
    const isOpen = organ.open > 0.35;
    const tired = organ.hp / organ.maxHp < 0.3 ? 0.12 : 0;
    const open = organ.open < 0.35 ? 0.13 + organ.open * 0.5 : 0.3 + (organ.open - 0.35) * 1.25;
    const startled = isOpen ? fright * 0.55 : 0;
    const wanted = Math.max(open, startled) * (1 - asleep) + 0.02 * asleep - tired * organ.open;
    return wanted * (1 - this.blink.swing * 0.96);
  }

  private pupilSize(): number {
    const { organ } = this.hold;
    const { feelings } = this;
    if (organ.stunLeft > 0) return 0.44;
    if (organ.act === 'aim' && organ.windUp) return 0.44 - 0.33 * smoothstep(organ.windUp * 2.4);
    if (organ.mood === 'afraid') return 0.58 + feelings.tremble(1, 0.02);
    if (organ.mood === 'angry') return 0.24;
    return 0.36 + 0.08 * wander(feelings.time, 2) + 0.16 * feelings.fright;
  }

  private updateBlink(): void {
    const { time, dt } = this.feelings;
    this.blink.update(time, dt, { wait: 1.6, spread: 5, fading: 6.5 }, this.hold.organ.windUp === 0);
  }

  private updateFlush(): void {
    const { eye, feelings } = this;
    const { organ } = this.hold;
    const isAngry = organ.mood === 'angry' || organ.windUp > 0;
    eye.flush.value = approach(eye.flush.value, isAngry ? 0.8 : organ.phase * 0.35, 5, feelings.dt);
    if (feelings.freeFor) eye.flush.value *= 0.9;
  }

  /**
   * It looks at you once, properly; its lids come down in a smile; it rolls out of its bed and stays there,
   * rocking.
   */
  private lookFree(look: Look): void {
    const { time, dt, freeFor } = this.feelings;
    const smiling = smoothstep((freeFor - 0.9) / 1.1);
    const wide = smoothstep(freeFor / 0.4) * (1 - smiling);
    const peek = freeFor > 6 ? Math.max(0, wander(time * 0.35, 4) - 0.45) * 1.1 : 0;
    const rolled = smoothstep((freeFor - 1.9) / 1.6);
    const isRocking = freeFor > 3.5;
    this.heading.follow(Math.PI, 5, dt);
    look.squint = 0;
    look.lids = 0.62 * wide + peek * 0.55 * (1 - this.blink.swing);
    look.seam = 0.5 + 0.6 * smiling;
    look.gaze = 0.55;
    look.side = peek ? wander(time * 0.5, 6) * 0.5 : 0;
    look.x = RESTING_PLACE.x * rolled + (isRocking ? 5 * Math.sin(time * 1.4) : 0);
    look.y = SEAT_HEIGHT + 24 * rolled + Math.sin(rolled * Math.PI) * 30;
    look.z = RESTING_PLACE.z * rolled;
    look.roll = -rolled * Math.PI * 2 + (isRocking ? 0.13 * Math.sin(time * 1.4) : 0);
    look.nod = isRocking ? 0.05 * Math.sin(time * 2.1) : 0;
  }

  private place({ x, y, z, nod, roll }: Look): void {
    const { feelings } = this;
    const { root } = this.eye;
    const { squash } = feelings.flinch;
    const breath = feelings.isCalm ? 0 : Math.sin(feelings.time * 1.7) * 0.008;
    root.position.set(
      x + feelings.tremble(0, this.hold.organ.mood === 'afraid' ? 0.8 : 0),
      y - Math.abs(squash) * 5 - 8 * (1 - feelings.awake),
      z + feelings.tremble(3, feelings.windUp * 1.2),
    );
    const across = 1 + squash * 0.12 + breath;
    root.scale.set(across, 1 - squash * 0.16 - breath, across);
    root.rotation.set(nod, 0, roll);
  }
}
