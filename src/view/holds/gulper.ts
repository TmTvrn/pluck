// The mouth: foam lips open to the sky, two rows of teeth that slide shut, and a tongue with opinions.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Pool } from './creature-kit.ts';
import { Many, Soft, drift, ease } from './creature-kit.ts';
import { HoldBody, Heading, T, pose } from './hold-body.ts';
import { CUSHION, Mouth, cushion, tooth } from './organs.ts';

export class Gulper extends HoldBody {
  private mouth: Mouth;
  private pads: Many;
  private teeth: Many;
  private yaw = new Heading();
  private gape = new Soft(170, 15);
  private fill = new Soft(90, 10);
  private out = new Soft(120, 11, 0.2);
  private lick = new Soft(90, 7);
  private gulp = 0;
  private blep = 0;
  private blepIn = 4;
  private snap = 0;
  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    this.reach = 340;
    const s = this.skin;
    this.mouth = new Mouth(this.root, this.mood, s, 66, new THREE.Color('#ffb59a'));
    this.pads = new Many(
      scene,
      cushion(s),
      22,
      { color: '#ffffff', mixed: true, scale: 0.5, glow: s.glow },
      s.raw,
      this.mood,
      cushion(s, s.pale, 10),
    );
    this.teeth = new Many(
      scene,
      tooth(s),
      22,
      { color: '#ffffff', mixed: true, scale: 0.5, glow: s.glow },
      s.raw,
      this.mood,
      tooth(s, 10),
    );
  }
  protected override pools(): Pool[] {
    return [this.pads, this.teeth];
  }
  protected live(_frame: Frame, events: readonly GameEvent[]): void {
    const { hold, dt, t, free } = this;
    const organ = hold.organ;
    const s = this.skin;
    const asleep = 1 - ease(this.awake);
    const beat = organ.beat;
    for (const event of events) {
      if (event.type === 'act' && event.holdId === hold.id) {
        if (event.act === 'spit!' || event.act === 'blow!') {
          this.blep = 1;
          this.lick.kick(9);
        }
        if (event.act === 'chew!') this.snap = 1;
      }
      if (event.type === 'organ-hit' && event.holdId === hold.id) this.gulp = 0.001;
      if (event.type === 'grab' && event.holdId === hold.id) this.gulp = 0.001;
    }
    if (this.gulp > 0) {
      this.gulp += dt * 1.3;
      if (this.gulp > 1) this.gulp = 0;
    }
    this.snap = Math.max(0, this.snap - dt * 3);
    const g0 = hold.joints[0]?.value ?? 0;
    // The gum the teeth stand in runs from the front of each jaw to the hinge behind.
    const open = g0 * 1.05;
    const lying = free ? ease((free - 0.5) / 1.5) : 0;
    const wave = (a: number): number => (free ? Math.sin(t * 1.6 + a * 2) * 2.4 * lying : 0);
    const face = organ.facing;
    for (const side of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const span = (Math.PI - open) / 3;
        const a = face + side * (open + span * (k + 0.5));
        this.slabs.add(
          pose(T.m, hold.x + Math.sin(a) * 162, -1, hold.y - Math.cos(a) * 162, -a),
          span * 162 * 0.995,
          50,
          10 + wave(a) * 0.5 + 2 * Math.max(0, beat),
          162,
          T.c.copy(s.dark).lerp(s.raw, 0.25),
          0,
          0,
          k,
          4,
        );
      }
    const bite = this.snap + (organ.act === 'chew' ? 0.7 : 0);
    hold.cells.forEach((cell, i) => {
      const lean =
        0.1 +
        0.35 * bite -
        0.55 * g0 * Number(cell.group < 2 && cell.index < 7) * 0.5 -
        0.5 * lying +
        this.trembling(i, this.wind * 0.05);
      const y = 5 + wave(cell.angle) + (this.calm ? 0 : Math.max(0, beat) * 2 * Math.sin(t * 5 + i));
      if (cell.power && cell.hp > 0 && free < 1.2)
        this.knob(cell, i, this.pads, {
          y,
          unit: CUSHION,
          stone: cell.r * 0.68,
          seat: 0.55,
          pitch: lean * 0.6,
          stay: true,
        });
      else this.knob(cell, i, this.teeth, { y, unit: CUSHION, pitch: lean, stay: true, color: s.main });
    });
    // Lips and throat.
    this.blepIn -= dt;
    if (this.blepIn < 0) {
      this.blepIn = 3 + 5 * Math.abs(drift(t * 2, 7));
      this.blep = 1;
    }
    this.blep = Math.max(0, this.blep - dt * 0.8);
    let gape = clamp(
      Math.max(organ.open, g0 * 0.55, beat > 0.05 ? 0.35 + 0.4 * beat : 0, beat < -0.05 ? 0.5 : 0),
      0,
      1,
    );
    if (organ.act === 'chew') gape = 0.1 + 0.12 * Math.abs(Math.sin(t * 11));
    if (organ.windUp > 0) gape = Math.min(gape, 0.12 + 0.3 * organ.windUp);
    gape = gape * (1 - asleep) + 0.1 * asleep;
    let fill = beat + (organ.windUp > 0 && organ.act !== 'inhale' ? organ.windUp * 0.8 : 0);
    let out =
      asleep > 0.6 ? 0.42 : organ.stunLeft > 0 ? 1.15 : gape > 0.5 ? 0.35 + 0.35 * Math.max(0, beat) : 0;
    if (this.blep > 0 && gape < 0.5) {
      gape = Math.max(gape, 0.2);
      out = 0.5 * Math.sin(Math.min(1, this.blep) * Math.PI);
    }
    let lift = beat > 0 ? 0.5 * beat : 0;
    let yaw = organ.facing;
    if (free) {
      // one enormous breath in, one long sigh, and then only small ones
      const k = free;
      const inn = ease(k / 0.9);
      const sigh = ease((k - 1) / 1.6);
      fill =
        1.5 * inn * (1 - sigh) -
        0.35 * sigh * (1 - ease((k - 2.6) / 1)) +
        (k > 3.4 ? 0.22 * Math.sin(t * 1.1) : 0);
      gape = 0.2 + 0.75 * inn * (1 - sigh) + 0.32 * sigh;
      out = 0.15 + 0.95 * sigh + 0.06 * Math.sin(t * 1.1);
      lift = k > 3 ? 0.18 * Math.max(0, Math.sin(t * 0.7)) : 0;
      yaw = Math.PI + 0.35;
    }
    this.mouth.set(
      this.yaw.to(yaw, 6, dt),
      clamp(this.gape.to(gape, dt), 0.02, 1.05),
      clamp(this.fill.to(fill, dt), -1.2, 1.7),
      clamp(this.out.to(out, dt), 0, 1.3),
      clamp(this.lick.to(lift, dt), -0.4, 1.2),
      0.35 * drift(t * (organ.stunLeft > 0 ? 3 : 0.8), 4) + this.trembling(2, 0.05 * Math.max(0, beat)),
      this.gulp,
    );
    const j = this.organJolt();
    const r = this.mouth.root;
    r.position.set(j.x + this.trembling(5, this.wind * 1.6), -3 * asleep, j.z);
    r.scale.set(1 + j.s * 0.12, 1 - j.s * 0.18, 1 + j.s * 0.12);
  }
}
