// OWNER: Sculptor. All of it. White, enormous, and holding its breath; then, piece by piece, only somebody.
import * as THREE from 'three';
import { pointAt, clamp, shortestTurn } from '../../types.ts';
import type { GameEvent, Hold } from '../../types.ts';
import type { Frame } from '../stage.ts';
import { Many, Soft, drift, ease, follow, lathe, lump } from './clay.ts';
import type { Pool } from './clay.ts';
import { Body, Heading, T, pose } from './body.ts';
import { CUSHION, Mouth, Tubes, bulb, cushion, sleeve, tooth } from './organs.ts';
import { Eye } from './looker.ts';
import { Finger } from './clutch.ts';

/** Where each part starts: lids, jaws, shell, fingers, chambers. */
const AT = { jaw: 8, shell: 22, finger: 36, chamber: 45, fjoint: 5 } as const;
const LAST = 3;
const GREY = new THREE.Color('#77737d');
const GREYER = new THREE.Color('#bdb9c0');
const FIRE = new THREE.Color('#ff7a2f');
const GOLD = new THREE.Color('#ffe06a');
export class Still extends Body {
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
  constructor(h: Hold, scene: THREE.Scene) {
    super(h, scene);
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
  protected live(f: Frame, events: readonly GameEvent[]): void {
    const { h, dt, t, free } = this;
    const o = h.organ;
    const s = this.skin;
    const m = h.memory;
    const last = o.phase >= LAST || free > 0;
    const asleep = 1 - ease(this.awake);
    const dead = asleep > 0.6;
    const face = o.facing;
    this.loose +=
      ((free ? 1 + 0.2 * ease(free / 2.5) : (1 - o.hp / o.maxHp) * 0.96) - this.loose) *
      follow(free ? 1.4 : 2.5, dt);
    this.mood.uLoose.value = this.loose;
    this.floor.value = this.loose * (0.62 + 0.38 * this.sag);
    this.lifted.value = 420 * ease((free - 0.5) / 1.9);
    this.hush.value = 1 - ease(free / 0.6);
    this.base.visible = free < 2.4;
    /* tile by tile, as the real lands pour in */ this.sag += ((last ? 1 : 0) - this.sag) * follow(1.2, dt);
    // Lids, shell, jaws, chambers, fingers: each as its own Hold wears it, in white.
    for (let i = 0; i < AT.jaw; i++) this.arc(h.cells[i]!, i, 26, 3);
    for (let i = AT.shell; i < AT.finger; i++) {
      const c = h.cells[i]!;
      this.arc(c, i, 40, 3);
      if (c.hp > 0 && this.gone(i) < 1) {
        const p = pointAt(c, c.angle, c.r + 7);
        this.slabs.add(
          pose(T.m, p.x, 34 + c.charge * 9 - this.gone(i) * 50, p.y, -c.angle),
          2 * c.halfAngle * c.r * 0.99,
          17,
          16,
          c.r + 7,
          s.pale,
          c.charge * 0.8,
          0,
          i + 60,
          7,
        );
      }
    }
    const g0 = h.joints[4]?.value ?? 0;
    for (let i = AT.jaw; i < AT.shell; i++) {
      const c = h.cells[i]!;
      const bite = o.act === 'chew' ? 0.6 : 0;
      this.knob(c, i, c.power ? this.pads : this.teeth, {
        y: 5,
        unit: CUSHION,
        stone: c.r * 0.66,
        seat: 0.55,
        pitch: 0.12 + 0.35 * bite - 0.2 * g0,
      });
    }
    const sunk = free ? ease((free - 0.35) / 1.4) : 0;
    for (let k = 0; k < 3; k++) {
      if (sunk >= 1) break;
      const c = h.cells[AT.chamber + k]!;
      const j = h.joints[k]!;
      if (c.hp > 0 || c.changedAt !== Infinity) {
        this.limp[k]! += (Number(c.hp <= 0 || free > 0) - this.limp[k]!) * Math.min(1, dt * 6);
        this.tubes.add(
          pose(T.m, h.x, 3 - sunk * 34, h.y, -j.angle + this.trembling(k, 0.008 * this.wind)),
          j.r - 20,
          clamp(j.value, 0, 1),
          this.limp[k]!,
          84,
        );
        this.knob(c, AT.chamber + k, this.bulbs, { y: 4, unit: CUSHION, stone: c.r * 0.54, seat: 1.04 });
      }
      const j0 = AT.fjoint + k * 4;
      const cells = AT.finger + k * 3;
      let alive = 0;
      while (alive < 3 && h.cells[cells + alive]!.hp > 0) alive++;
      const active = Boolean(o.act) && (m.f === k || m.g === k) && o.phase === 2;
      const fist = o.act === 'fist' && o.phase === 2;
      const up =
        (active
          ? o.windUp > 0
            ? 0.2 + 0.8 * o.windUp
            : m.grip
              ? 0.75
              : -0.3
          : fist
            ? 0.7 * o.windUp - 0.1
            : 0) *
        (1 - asleep);
      if (h.cells[cells]!.changedAt === Infinity && !alive) continue;
      if (alive)
        this.pads.add(
          pose(T.m, h.joints[j0]!.x, 4 - sunk * 40, h.joints[j0]!.y, 0, 1.12, 0.9, 1.12),
          T.c.copy(s.alt),
          0,
          0,
          k,
          30,
        );
      const hs = this.fingers[k]!.run(
        (q) => h.joints[j0 + q]!,
        up,
        alive,
        dt,
        (q) => (q ? h.cells[cells + q - 1]!.r : 28),
        (q) => T.c.copy(q % 2 ? s.main : s.alt),
        active || fist ? this.wind * 0.8 : 0,
        t + k,
        sunk * 60,
      );
      for (let q = 0; q < 3; q++) {
        const a = h.joints[j0 + q]!;
        const b = h.joints[j0 + q + 1]!;
        this.knob(h.cells[cells + q]!, cells + q, this.pads, {
          y: hs[q + 1]! + 5,
          unit: CUSHION,
          stone: h.cells[cells + q]!.r * 0.58,
          yaw: -Math.atan2(b.x - a.x, a.y - b.y),
        });
      }
    }
    // An eye that lives in a mouth. The lips are its lids; when it breathes, it goes down inside.
    for (const e of events)
      if (e.type === 'act' && e.holdId === h.id && e.act === 'offer') {
        this.gift = -0.25;
        this.lid.kick(3);
      }
    const breathing = o.phase === 1 && !free;
    const beat = o.beat;
    const alert = this.awake > 0.5;
    let gape = dead
      ? 0.05
      : breathing
        ? clamp(Math.max(o.open * 0.95, beat > 0.05 ? 0.45 + 0.5 * beat : 0, beat < -0.05 ? 0.5 : 0), 0.06, 1)
        : o.open < 0.35
          ? 0.3 + o.open * 0.5
          : 0.55 + o.open * 0.5;
    if (o.act === 'chew') gape = 0.1 + 0.1 * Math.abs(Math.sin(t * 11));
    if (last) gape = 1;
    let up = dead ? -34 : breathing ? -46 : 14 + 11 * clamp(o.open, 0, 1);
    if (last) up = 30 + 9 * ease(free / 1.5);
    let air = breathing ? beat : o.windUp * 0.3;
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
    const off = alert && !free ? clamp(shortestTurn(yaw, this.toward(f)), -0.5, 0.5) * 0.7 : 0;
    let lids = dead ? 0 : last ? 0.74 + 0.08 * Math.sin(t * 2.7) : 1.5;
    let seam = 0.5;
    let gaze = 0.5 - 0.18 * Math.cos(yaw);
    let side = off + 0.12 * drift(t * 2, 5);
    let p = o.act === 'aim' ? 0.12 : last ? 0.62 : o.mood === 'afraid' ? 0.5 : 0.34 + 0.14 * this.fright;
    const dizzy = o.stunLeft > 0 ? 1 : 0;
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
    const s2 = f.world.top;
    const d = Math.hypot(s2.x - h.x, s2.y - h.y);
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
            h.x + Math.sin(yaw) * r,
            y + 3 + Math.sin(t * 2.2) * 1.2,
            h.y - Math.cos(yaw) * r,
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
