// The hand: woven sleeves, stitched pads, and something small and warm in the palm it would rather you did not see.
import * as THREE from 'three';
import type { Vec } from '../../math/index.ts';
import { TAU, clamp } from '../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import { fuse } from '../geometry/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Pool } from './creature-kit.ts';
import { Many, NORMAL_OF, Soft, ease, lathe, lump, sheet } from './creature-kit.ts';
import { HoldBody, T, pose } from './hold-body.ts';
import { CUSHION, cushion, sleeve } from './organs.ts';
import { muscle } from './throb.ts';

/** Three broad straps over the palm. As it opens they go slack and slide off to the sides. */
const STRAP = (u: Record<string, THREE.IUniform>) => ({
  key: 'strap',
  uniforms: u,
  vert: `uniform float uSlack;uniform float uTug;varying float vSx;varying float vSz;vec3 form(vec3 p){float s=p.z/88.;float x=p.x+uSlack*(1.-s*s*.55)*60.;float d=length(vec2(x,p.z))/92.;float y=9.+37.*sqrt(max(0.,1.-d*d))*(1.-uSlack*.45)+uTug*3.*sin(p.z*.2);y=max(y,4.);return vec3(x,y+p.y,p.z*(1.+uSlack*.03));}${NORMAL_OF}void shape(inout vec3 p,inout vec3 n){vSx=p.x;vSz=p.z;vec3 q=p;n=normalOf(p,n);p=form(q);}`,
  frag: 'varying float vSx;varying float vSz;uniform vec3 uStitch;',
  paint:
    'float st=smoothstep(1.3,.6,abs(abs(abs(vSx)-13.)-7.))*step(.42,fract(vSz*.14));diffuseColor.rgb=mix(diffuseColor.rgb,uStitch,st*.85);',
});
/** One finger, however many knuckles: shared with the Still. Heights are ours; places are the simulation's. */
export class Finger {
  private lift = new Soft(150, 13);
  private p: { x: number; y: number; h: number }[] = [];
  constructor(
    private body: { pads: Many; bones: Many },
    private n: number,
    private wide = 1,
  ) {}
  /** `up`: -0.3 pressed flat, 0 at rest, 1 reared back. `last`: living knuckles. */
  run(
    place: (k: number) => Vec,
    up: number,
    last: number,
    dt: number,
    radius: (k: number) => number,
    color: (k: number) => THREE.Color,
    heat: number,
    t: number,
    sunk = 0,
  ): number[] {
    const l = this.lift.to(up, dt);
    const n = this.n;
    const hs: number[] = [];
    for (let k = 0; k <= n; k++) {
      const q = place(k);
      const s = k / n;
      const h =
        16 +
        Math.sin(Math.min(1, s * 1.15) * Math.PI) * 15 * (1 - Math.max(0, -l) * 2) +
        Math.max(0, l) * s * 52 -
        s * 6 +
        Math.sin(t * 1.8 + k) * 0.7;
      this.p[k] = { x: q.x, y: q.y, h: Math.max(8, h) - sunk };
      hs.push(Math.max(8, h));
    }
    for (let k = 0; k < last; k++) {
      const a = this.p[k]!;
      const b = this.p[k + 1]!;
      const dx = b.x - a.x;
      const dz = b.y - a.y;
      const dy = b.h - a.h;
      const flat = Math.hypot(dx, dz) || 1;
      const long = Math.hypot(flat, dy);
      const w = (radius(k) * 0.35 + radius(k + 1) * 0.35) * this.wide * clamp(52 / long, 0.8, 1.2);
      this.body.bones.add(
        pose(T.m, a.x, a.h - 3, a.y, Math.atan2(-dx, -dz), w, w, long, Math.atan2(dy, flat)),
        color(k),
        heat,
        0,
        k,
        w,
      );
    }
    return hs;
  }
}
export class Clutch extends HoldBody {
  readonly pads: Many;
  readonly bones: Many;
  private tips: Many;
  private fingers: Finger[];
  private straps: THREE.Mesh[] = [];
  private slack = { value: 0 };
  private tug = { value: 0 };
  private part = new Soft(230, 17);
  private core = new THREE.Group();
  private sq = { value: 0 };
  private still: Vec[] | undefined;
  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    this.reach = 420;
    const s = this.skin;
    const o = { color: '#ffffff', mixed: true, scale: 0.55, glow: s.glow } as const;
    this.pads = new Many(scene, cushion(s, s.raw), 26, o, s.raw, this.mood, cushion(s, s.raw, 10));
    this.bones = new Many(scene, sleeve(s), 24, { ...o, scale: 14 }, s.raw, this.mood, sleeve(s, 10));
    this.tips = new Many(
      scene,
      fuse([
        {
          g: lathe(
            [
              [0, 0],
              [20, 0],
              [25, 5],
              [26.5, 14],
              [23, 24],
              [14, 30],
              [0, 32],
            ],
            32,
          ),
          color: '#ffffff',
          feel: 'rubber',
          tint: true,
          foot: [0.3, 8],
        },
      ]),
      8,
      o,
      s.raw,
      this.mood,
    );
    this.fingers = [0, 1, 2, 3, 4].map(() => new Finger(this, 4));
    const cup = lathe(
      [
        [88, 0],
        [91, 7],
        [86, 15],
        [74, 20],
        [64, 18],
        [50, 12],
        [0, 9],
      ],
      72,
    );
    const p = cup.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getX(i), -p.getZ(i));
      const k = 1 + 0.035 * Math.cos(a * 5);
      p.setX(i, p.getX(i) * k);
      p.setZ(i, p.getZ(i) * k);
    }
    cup.computeVertexNormals();
    this.cup = lump(
      fuse([
        { g: cup, color: s.main, feel: 'weave' },
        {
          g: new THREE.TorusGeometry(80, 3.4, 10, 80).rotateX(Math.PI / 2).translate(0, 18.5, 0),
          color: s.raw,
          feel: 'rubber',
        },
      ]),
      { ...o },
      this.mood,
      this.root,
    );
    this.root.add(this.core);
    lump(
      new THREE.SphereGeometry(30, 40, 28).scale(1, 0.92, 0.94).translate(0, 26, 0),
      { color: s.raw, feel: 'rubber', scale: 0.4, glow: '#ffe0a0' },
      this.mood,
      this.core,
      muscle(this.mood, this.sq, this.slack),
    );
    lump(
      new THREE.TorusGeometry(35, 10, 14, 52).rotateX(Math.PI / 2).translate(0, 12, 0),
      { color: s.pale, feel: 'rubber', glow: s.glow },
      this.mood,
      this.root,
    );
    const geometry = sheet(34, 7, 176, 3.3, 10, 30);
    const u = { uSlack: this.slack, uTug: this.tug, uStitch: { value: s.pale } };
    for (let i = 0; i < 3; i++) {
      const mesh = lump(
        geometry,
        {
          color: i === 1 ? s.dark.clone().lerp(s.main, 0.25) : s.dark,
          feel: 'weave',
          scale: 0.7,
          glow: s.glow,
        },
        this.mood,
        this.root,
        STRAP(u),
      );
      this.straps.push(mesh);
    }
  }
  private cup: THREE.Mesh;
  protected override pools(): Pool[] {
    return [this.pads, this.bones, this.tips];
  }
  protected live(_frame: Frame, _events: readonly GameEvent[]): void {
    const { hold, dt, t, free } = this;
    const organ = hold.organ;
    const s = this.skin;
    const m = hold.memory;
    const asleep = 1 - ease(this.awake);
    const base = Math.atan2((hold.joints[0]?.x ?? hold.x) - hold.x, hold.y - (hold.joints[0]?.y ?? hold.y));
    if (free && !this.still) this.still = hold.joints.map((joint) => ({ x: joint.x, y: joint.y }));
    if (!free) this.still = undefined;
    const let1 = ease((free - 0.2) / 1.6);
    const waving =
      ease((free - 1.9) / 0.6) * (free < 6.5 ? 1 : 0.35 + 0.65 * ease(Math.sin(t * 0.33) * 3 - 1.6));
    const fist = organ.act === 'fist';
    const going = organ.windUp === 0;
    for (let f = 0; f < 5; f++) {
      const j0 = f * 5;
      let last = 0;
      while (last < 4 && hold.cells[f * 4 + last]!.hp > 0) last++;
      const alive = free ? 4 : last;
      const active = organ.act && !fist && (m.f === f || m.g === f);
      let up = active
        ? organ.act === 'fence' || organ.act === 'pinch'
          ? 0.25
          : going
            ? m.grip
              ? 0.75
              : -0.3
            : 0.2 + 0.8 * organ.windUp
        : fist
          ? going
            ? -0.25
            : 0.7 * organ.windUp
          : 0;
      if (organ.stunLeft > 0) up = 0.12 * Math.sin(t * 9 + f);
      up = up * (1 - asleep) - 0.12 * asleep;
      const a = base + (f * TAU) / 5;
      const waver = f === 1 || f === 2 || f === 4 ? 0.35 : 1;
      const hello = waving * waver;
      if (free) up = 0.15 + hello * (0.75 + 0.2 * Math.sin(t * 5 + f));
      const flex = 0.16 + 0.1 * Math.sin(t * 1.2 + f);
      let px = 0;
      let py = 0;
      let lean = a;
      const own: Vec[] = [];
      if (free) {
        px = hold.x + Math.sin(a) * 80;
        py = hold.y - Math.cos(a) * 80;
        own.push({ x: px, y: py });
        for (let k = 0; k < 4; k++) {
          lean = a + hello * 0.34 * Math.sin(t * 5.2 + f - k * 0.5) + flex * (k - 1) * 0.5;
          const l = [42, 48, 44, 40][k]!;
          px += Math.sin(lean) * l;
          py -= Math.cos(lean) * l;
          own.push({ x: px, y: py });
        }
      }
      const place = (k: number): Vec => {
        const joint = hold.joints[j0 + k]!;
        if (!free) return joint;
        const q = this.still![j0 + k]!;
        const w = own[k]!;
        return { x: q.x + (w.x - q.x) * let1, y: q.y + (w.y - q.y) * let1 };
      };
      const heat = active || fist ? this.wind * 0.8 : 0;
      const hs = this.fingers[f]!.run(
        place,
        up,
        alive,
        dt,
        (k) => (k ? hold.cells[f * 4 + k - 1]!.r : 32),
        (k) => T.c.copy(k % 2 ? s.main : s.alt),
        heat,
        t + f,
      );
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        const cell = hold.cells[i]!;
        const p = place(k + 1);
        const ox = cell.x;
        const oy = cell.y;
        if (free) {
          cell.x = p.x;
          cell.y = p.y;
        }
        const y = hs[k + 1]! + 5;
        const prev = place(k);
        const yaw = -Math.atan2(p.x - prev.x, prev.y - p.y);
        if (cell.hp > 0 || free || cell.reload > 0)
          this.knob(cell, i, k === 3 && !cell.power ? this.tips : this.pads, {
            y,
            unit: CUSHION,
            stone: cell.r * 0.58,
            seat: 0.6,
            stay: true,
            yaw,
            color: k % 2 ? s.main : s.pale,
          });
        if (free) {
          cell.x = ox;
          cell.y = oy;
        }
      }
    }
    // The palm.
    const wide = free ? ease((free - 0.5) / 1.3) : this.parted();
    this.slack.value = clamp(this.part.to(wide, dt), -0.05, 1.25);
    this.tug.value = this.trembling(2, this.wind) + (this.calm ? 0 : Math.sin(t * 2.2) * 0.15);
    this.straps.forEach((mesh, i) => {
      mesh.rotation.y = -base + (i * TAU) / 3 + 0.3;
      mesh.position.y = i * 2.2 - this.slack.value * i * 0.6;
    });
    const beat = Math.max(0, Math.sin(t * (free ? 2.4 : 4 + 5 * this.wind + 3 * this.fright))) ** 4;
    this.sq.value = (beat * 1.2 - 0.3) * (1 - asleep * 0.8);
    const j = this.organJolt();
    this.core.position.set(j.x, 9 * wide - 5 * asleep, j.z);
    this.core.scale.set(
      1 + j.s * 0.14 + wide * 0.14,
      1 - j.s * 0.2 + wide * 0.08,
      1 + j.s * 0.14 + wide * 0.14,
    );
    this.cup.rotation.y = -base;
    this.cup.position.set(j.x * 0.4, 0, j.z * 0.4);
  }
}
