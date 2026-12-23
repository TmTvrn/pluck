// All of it. White, enormous, and holding its breath; then, piece by piece, only somebody.
import * as THREE from 'three';
import { pointAt, clamp, shortestTurn } from '../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import type { Frame } from '../stage/index.ts';
import { Finger } from './clutch.ts';
import type { Pool } from './creature-kit.ts';
import { Many, Soft, drift, ease, follow, lathe, lump } from './creature-kit.ts';
import { HoldBody, Heading, T, pose } from './hold-body.ts';
import { Eye } from './looker.ts';
import { CUSHION, Mouth, Tubes, bulb, cushion, sleeve, tooth } from './organs.ts';

/** Where each part starts: lids, jaws, shell, fingers, chambers. */
const AT = { jaw: 8, shell: 22, finger: 36, chamber: 45, fjoint: 5 } as const;
const LAST = 3;
const GREY = new THREE.Color('#77737d');
const GREYER = new THREE.Color('#bdb9c0');
const FIRE = new THREE.Color('#ff7a2f');
const GOLD = new THREE.Color('#ffe06a');
export class Still extends HoldBody {
  private mouth: Mouth;
  private eye: Eye;
  readonly pads: Many;
  private teeth: Many;
  private bulbs: Many;
  readonly bones: Many;
  private tubes: Tubes;
  private fingers: Finger[];
  private yaw = new Heading();
  private gape = new Soft(150, 14);
  private air = new Soft(80, 10);
  private rise = new Soft(60, 11);
  private pupil = new Soft(110, 13, 0.3);
  private lid = new Soft(200, 18, 1);
  private loose = 0;
  private floor = { value: 0 };
  private limp = [0, 0, 0];
  private turned = 0;
  private blinkIn = 3;
  private blink = 0;
  private sag = 0;
  private gift = -0.4;
  private out = new Soft(70, 10);
  private lick = new Soft(90, 9);
  private yearn = new Soft(60, 9);
  private base = new THREE.Group();
  private lifted = { value: 0 };
  private hush = { value: 1 };
  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    this.reach = 480;
    this.root.add(this.base);
    const s = this.skin;
    const o = { color: '#ffffff', mixed: true, scale: 0.4, glow: s.glow } as const;
    lump(
      lathe(
        [
          [0, 2.5],
          [101, 2.5],
          [104, 5],
          [112, 5],
          [115, 3],
          [157, 3],
          [160, 5.4],
          [216, 5.4],
          [219, 3],
          [272, 3],
          [275, 5.4],
          [326, 5.4],
          [336, 0],
        ]
          .reverse()
          .map(([r, y]) => [r!, y!] as const),
        96,
      ),
      { color: s.alt, feel: 'plaster', scale: 0.32, glow: s.glow },
      { ...this.mood, uLoose: this.floor, uFlash: { value: 0 } },
      this.base,
      {
        key: 'plinth',
        uniforms: { uGone: this.lifted, uHush: this.hush },
        frag: 'uniform float uGone;uniform float uHush;',
        after:
          'diffuseColor.rgb=mix(diffuseColor.rgb,pow(diffuseColor.rgb,vec3(1.5))*vec3(.2,.17,.25),uHush);totalEmissiveRadiance*=1.-.75*uHush;',
        paint: 'if(uGone>0.&&length(vObj.xz-vec2(170.,250.))+flake(vObj*.042).y*70.<uGone)discard;',
        vert: 'void shape(inout vec3 p,inout vec3 n){}',
        swap: [['vObj=position;', 'vObj=position+vec3(170.,0.,250.);']],
      },
    ).castShadow = false;
    this.mouth = new Mouth(this.root, this.mood, s, 64, new THREE.Color('#fbeee8'));
    this.eye = new Eye(this.mouth.root, this.mood, {
      r: 37,
      white: '#fbf3ee',
      iris: '#8f8c94',
      heart: '#d9d6da',
      lid: s.main,
      fold: new THREE.Color('#e9b7b0'),
      rim: s.pale,
      feel: 'plaster',
      scale: 0.4,
      glow: s.glow,
    });
    this.pads = new Many(scene, cushion(s, s.dark), 26, o, s.raw, this.mood, cushion(s, s.dark, 10));
    this.teeth = new Many(scene, tooth(s), 16, o, s.raw, this.mood, tooth(s, 10));
    this.bulbs = new Many(scene, bulb(s), 4, o, s.raw, this.mood, bulb(s, 10));
    this.bones = new Many(scene, sleeve(s), 10, { ...o, scale: 14 }, s.raw, this.mood, sleeve(s, 10));
    this.tubes = new Tubes(
      scene,
      3,
      { color: s.main, feel: 'plaster', scale: 0.4, glow: s.glow },
      new THREE.Color('#ffc9a8'),
      this.mood,
    );
    this.fingers = [0, 1, 2].map(() => new Finger(this, 3));
  }
  protected override pools(): Pool[] {
    return [this.pads, this.teeth, this.bulbs, this.bones, this.tubes];
  }
  protected live(frame: Frame, events: readonly GameEvent[]): void {
    const { hold, dt, t, free } = this;
    const organ = hold.organ;
    const s = this.skin;
    const m = hold.memory;
    const last = organ.phase >= LAST || free > 0;
    const asleep = 1 - ease(this.awake);
    const dead = asleep > 0.6;
    const face = organ.facing;
    this.loose +=
      ((free ? 1 + 0.2 * ease(free / 2.5) : (1 - organ.hp / organ.maxHp) * 0.96) - this.loose) *
      follow(free ? 1.4 : 2.5, dt);
    this.mood.uLoose.value = this.loose;
    this.floor.value = this.loose * (0.62 + 0.38 * this.sag);
    this.lifted.value = 420 * ease((free - 0.5) / 1.9);
    this.hush.value = 1 - ease(free / 0.6);
    this.base.visible = free < 2.4;
    /* tile by tile, as the real lands pour in */ this.sag += ((last ? 1 : 0) - this.sag) * follow(1.2, dt);
    // Lids, shell, jaws, chambers, fingers: each as its own Hold wears it, in white.
    for (let i = 0; i < AT.jaw; i++) this.arc(hold.cells[i]!, i, 26, 3);
    for (let i = AT.shell; i < AT.finger; i++) {
      const cell = hold.cells[i]!;
      this.arc(cell, i, 40, 3);
      if (cell.hp > 0 && this.gone(i) < 1) {
        const p = pointAt(cell, cell.angle, cell.r + 7);
        this.slabs.add(
          pose(T.m, p.x, 34 + cell.charge * 9 - this.gone(i) * 50, p.y, -cell.angle),
          2 * cell.halfAngle * cell.r * 0.99,
          17,
          16,
          cell.r + 7,
          s.pale,
          cell.charge * 0.8,
          0,
          i + 60,
          7,
        );
      }
    }
    const g0 = hold.joints[4]?.value ?? 0;
    for (let i = AT.jaw; i < AT.shell; i++) {
      const cell = hold.cells[i]!;
      const bite = organ.act === 'chew' ? 0.6 : 0;
      this.knob(cell, i, cell.power ? this.pads : this.teeth, {
        y: 5,
        unit: CUSHION,
        stone: cell.r * 0.66,
        seat: 0.55,
        pitch: 0.12 + 0.35 * bite - 0.2 * g0,
      });
    }
    const sunk = free ? ease((free - 0.35) / 1.4) : 0;
    for (let k = 0; k < 3; k++) {
      if (sunk >= 1) break;
      const cell = hold.cells[AT.chamber + k]!;
      const joint = hold.joints[k]!;
      if (cell.hp > 0 || cell.changedAt !== Infinity) {
        this.limp[k]! += (Number(cell.hp <= 0 || free > 0) - this.limp[k]!) * Math.min(1, dt * 6);
        this.tubes.add(
          pose(T.m, hold.x, 3 - sunk * 34, hold.y, -joint.angle + this.trembling(k, 0.008 * this.wind)),
          joint.r - 20,
          clamp(joint.value, 0, 1),
          this.limp[k]!,
          84,
        );
        this.knob(cell, AT.chamber + k, this.bulbs, {
          y: 4,
          unit: CUSHION,
          stone: cell.r * 0.54,
          seat: 1.04,
        });
      }
      const j0 = AT.fjoint + k * 4;
      const cells = AT.finger + k * 3;
      let alive = 0;
      while (alive < 3 && hold.cells[cells + alive]!.hp > 0) alive++;
      const active = Boolean(organ.act) && (m.f === k || m.g === k) && organ.phase === 2;
      const fist = organ.act === 'fist' && organ.phase === 2;
      const up =
        (active
          ? organ.windUp > 0
            ? 0.2 + 0.8 * organ.windUp
            : m.grip
              ? 0.75
              : -0.3
          : fist
            ? 0.7 * organ.windUp - 0.1
            : 0) *
        (1 - asleep);
      if (hold.cells[cells]!.changedAt === Infinity && !alive) continue;
      if (alive)
        this.pads.add(
          pose(T.m, hold.joints[j0]!.x, 4 - sunk * 40, hold.joints[j0]!.y, 0, 1.12, 0.9, 1.12),
          T.c.copy(s.alt),
          0,
          0,
          k,
          30,
        );
      const hs = this.fingers[k]!.run(
        (q) => hold.joints[j0 + q]!,
        up,
        alive,
        dt,
        (q) => (q ? hold.cells[cells + q - 1]!.r : 28),
        (q) => T.c.copy(q % 2 ? s.main : s.alt),
        active || fist ? this.wind * 0.8 : 0,
        t + k,
        sunk * 60,
      );
      for (let q = 0; q < 3; q++) {
        const a = hold.joints[j0 + q]!;
        const b = hold.joints[j0 + q + 1]!;
        this.knob(hold.cells[cells + q]!, cells + q, this.pads, {
          y: hs[q + 1]! + 5,
          unit: CUSHION,
          stone: hold.cells[cells + q]!.r * 0.58,
          yaw: -Math.atan2(b.x - a.x, a.y - b.y),
        });
      }
    }
    // An eye that lives in a mouth. The lips are its lids; when it breathes, it goes down inside.
    for (const event of events)
      if (event.type === 'act' && event.holdId === hold.id && event.act === 'offer') {
        this.gift = -0.25;
        this.lid.kick(3);
      }
    const breathing = organ.phase === 1 && !free;
    const beat = organ.beat;
    const alert = this.awake > 0.5;
    let gape = dead
      ? 0.05
      : breathing
        ? clamp(
            Math.max(organ.open * 0.95, beat > 0.05 ? 0.45 + 0.5 * beat : 0, beat < -0.05 ? 0.5 : 0),
            0.06,
            1,
          )
        : organ.open < 0.35
          ? 0.3 + organ.open * 0.5
          : 0.55 + organ.open * 0.5;
    if (organ.act === 'chew') gape = 0.1 + 0.1 * Math.abs(Math.sin(t * 11));
    if (last) gape = 1;
    let up = dead ? -34 : breathing ? -46 : 14 + 11 * clamp(organ.open, 0, 1);
    if (last) up = 30 + 9 * ease(free / 1.5);
    let air = breathing ? beat : organ.windUp * 0.3;
    if (last && !free) air = -0.5 + 0.25 * beat;
    if (free) air = -0.2 + 0.2 * Math.sin(t * 1.3);
    this.blinkIn -= dt;
    if (this.blinkIn < 0) {
      this.blinkIn = last ? 1 + 1.6 * Math.abs(drift(t * 4, 3)) : 2.5 + 4 * Math.abs(drift(t * 4, 3));
      this.blink = 1;
    }
    this.blink = Math.max(0, this.blink - dt * (last ? 3.4 : 6));
    const shutter = Math.sin(this.blink * Math.PI);
    const yaw = this.yaw.to(alert && !free ? face : Math.PI, 9, dt);
    const off = alert && !free ? clamp(shortestTurn(yaw, this.toward(frame)), -0.5, 0.5) * 0.7 : 0;
    let lids = dead ? 0 : last ? 0.74 + 0.08 * Math.sin(t * 2.7) : 1.5;
    let seam = 0.5;
    let gaze = 0.5 - 0.18 * Math.cos(yaw);
    let side = off + 0.12 * drift(t * 2, 5);
    let p =
      organ.act === 'aim' ? 0.12 : last ? 0.62 : organ.mood === 'afraid' ? 0.5 : 0.34 + 0.14 * this.fright;
    const dizzy = organ.stunLeft > 0 ? 1 : 0;
    gaze += dizzy * Math.cos(t * 7) * 0.35;
    side += dizzy * Math.sin(t * 7) * 0.4;
    lids *= 1 - shutter * 0.97;
    if (free) {
      // it holds your look; its eye shuts in a smile; and then the thing that wanted everything to stop begins, slowly, to turn
      const k = free;
      const close = ease((k - 0.9) / 1.3);
      const again = ease((k - 5) / 0.9);
      lids =
        ((0.95 - 0.2 * ease(k * 3 - 1)) * ease(k * 7) * (1 - close) + 0.8 * again) *
        (1 - shutter * 0.97 * Number(k < 0.9 || k > 6));
      seam = 0.5 + 0.44 * close * (1 - 0.35 * again);
      gaze = 0.5;
      side = 0.35 * again * drift(t * 0.6, 8);
      p = 0.5;
      this.turned += dt * 1.15 * ease((k - 2.6) / 5);
    }
    // The last breath. Its tongue is the only hand it has left, so it holds out a green crystal on that: looks at it, looks at you.
    // Come close and it leans toward you; come very close and it shuts its eye tight, because it knows what usually happens next.
    let out = 0;
    let lick = 0;
    const top = frame.world.top;
    const d = Math.hypot(top.x - hold.x, top.y - hold.y);
    const pleading = last && !free && !dead;
    const near = pleading ? ease((420 - d) / 260) : 0;
    const brace = pleading ? ease((205 - d) / 60) : 0;
    if (pleading) {
      this.gift = Math.min(1, this.gift + dt / 3);
      const g = Math.max(0, this.gift);
      out = 0.62 + 0.4 * ease(g * 2);
      lick = 0.35 + 0.62 * ease(g * 1.6) + 0.03 * Math.sin(t * 6);
      const down = Math.max(0, Math.sin(t * 1.15 + 1)) ** 6 * (1 - near) * Number(g > 0.3);
      gaze += 0.42 * down;
      side *= 1 - down;
      p = 0.62 + 0.1 * near;
      lids *= 1 - 0.93 * brace;
      seam = 0.5 - 0.12 * brace;
      if (g > 0.02) {
        const k = 1 - 0.1 * this.sag;
        const r = (0.35 + 1.15 * clamp(this.out.v, 0, 1.3)) * 64 * k * 0.93;
        const y = (46 - 64 * 0.62 * (1 - clamp(this.lick.v, 0, 1)) + 14) * k;
        const q = 15 * ease(g * 1.4);
        this.tray.add(
          'mend',
          pose(
            T.m,
            hold.x + Math.sin(yaw) * r,
            y + 3 + Math.sin(t * 2.2) * 1.2,
            hold.y - Math.cos(yaw) * r,
            t * 0.7,
            q,
            q,
            q,
            0.25,
          ),
          0.25 + 0.2 * Math.sin(t * 2.2),
        );
      }
    } else if (free) {
      out = 0.75 * (1 - ease(free / 0.8));
      lick = out * 0.5;
    }
    const E = this.eye;
    const c = clamp(this.loose * 1.15, 0, 1);
    E.u.uIris.value.copy(GREY).lerp(FIRE, c);
    E.u.uHeart.value.copy(GREYER).lerp(GOLD, c);
    E.u.uFlush.value = last ? 0.35 : 0.5 * this.wind;
    this.pupil.to(p, dt);
    E.u.uPupil.value = clamp(this.pupil.v, 0.07, 0.75);
    E.root.position.set(this.trembling(1, last && !free ? 0.7 : 0), this.rise.to(up, dt), 0);
    E.root.visible = this.rise.v > -30;
    E.set(gaze, side, Math.max(0, this.lid.to(lids, dt)), seam);
    E.head.rotation.y = -yaw + this.turned;
    this.mouth.set(
      yaw + this.turned,
      clamp(this.gape.to(gape, dt), 0.02, 1.04),
      clamp(this.air.to(air, dt), -1, 1.4),
      clamp(this.out.to(out, dt), 0, 1.3),
      clamp(this.lick.to(lick, dt), -0.2, 1.1),
      pleading ? 0.06 * Math.sin(t * 1.3) + this.trembling(3, 0.02) : 0,
    );
    const j = this.organJolt();
    const lean = clamp(this.yearn.to(near * 0.13 - brace * 0.2, dt), -0.15, 0.2);
    const r = this.mouth.root;
    const small = 1 - 0.12 * this.sag;
    const spin = ease((free - 2.6) / 5);
    r.position.set(
      j.x + this.trembling(6, this.wind * 1.5 + (last && !free ? 0.6 : 0)),
      2 + 4 * spin * Math.abs(Math.sin(t * 1.9)),
      j.z,
    );
    r.rotation.set(
      0.07 * spin * Math.sin(t * 1.9) - Math.cos(yaw) * lean,
      -this.turned,
      0.07 * spin * Math.cos(t * 1.9) - Math.sin(yaw) * lean,
      'XZY',
    );
    r.scale.set(
      small * (1 + j.s * 0.1),
      small * (1 - j.s * 0.16) * (1 - 0.1 * this.sag),
      small * (1 + j.s * 0.1),
    );
  }
}
