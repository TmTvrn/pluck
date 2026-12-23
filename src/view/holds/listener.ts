// The ear: a coil of amber silicone round a drum, under a hood that turns to hear you.
import * as THREE from 'three';
import { TAU, pointAt, clamp } from '../../math/index.ts';
import type { GameEvent, Hold } from '../../model/index.ts';
import type { Frame } from '../stage/index.ts';
import type { Pool } from './creature-kit.ts';
import { NORMAL_OF, Many, Soft, drift, ease, follow, lathe, lump, tube } from './creature-kit.ts';
import { HoldBody, Heading, T, pose } from './hold-body.ts';
import { Hood, leaf } from './organs.ts';

export class Listener extends HoldBody {
  private hood: Hood;
  private inner: Hood;
  private hub = new THREE.Group();
  private skinU = { uAmp: { value: 0 }, uPush: { value: 0 } };
  private nubs: Many;
  private yaw = new Heading();
  private turn = new Soft(90, 9);
  private curl = new Soft(120, 13, 1);
  private buzz = 0;
  private flick = 0;
  private flickIn = 3;
  private noisy = -9;
  constructor(hold: Hold, scene: THREE.Scene) {
    super(hold, scene);
    this.reach = 400;
    const s = this.skin;
    const c = this.hold.cells;
    // The root the wall grows from: one long fold along the coil.
    const path = Array.from({ length: 60 }, (_, i) => {
      const k = (i / 59) * (c.length - 1 + 0.9) - 0.45;
      const n = clamp(Math.floor(k), 0, c.length - 2);
      const f = k - n;
      const cell = c[n]!;
      const otherCell = c[n + 1]!;
      let d = otherCell.angle - cell.angle;
      if (d < 0) d += TAU;
      const p = pointAt({ x: 0, y: 0 }, cell.angle + d * f, cell.r + (otherCell.r - cell.r) * f);
      return new THREE.Vector3(p.x, 0, p.y);
    });
    lump(
      tube(path, (k) => 25 * Math.min(1, 0.3 + 5 * Math.sin(Math.min(k, 1 - k) * 3)), 150, 14).scale(
        1,
        0.2,
        1,
      ),
      { color: s.raw.clone().lerp(s.dark, 0.55), feel: 'glaze', scale: 0.3, glow: s.glow },
      this.mood,
      this.root,
    );
    this.root.add(this.hub);
    const D = this.hub;
    lump(
      lathe(
        [
          [60, 0],
          [62, 6],
          [58, 14],
          [52, 18],
          [55, 25],
          [51, 31],
          [45, 32.5],
          [40, 29],
          [40, 20],
        ],
        64,
      ),
      { color: s.main, feel: 'ribbed', scale: 0.6, glow: s.glow },
      this.mood,
      D,
    );
    const rings = new THREE.RingGeometry(0.5, 43, 48, 16).rotateX(-Math.PI / 2);
    lump(rings, { color: s.raw, feel: 'glaze', scale: 0.35, glow: '#ffc0c0' }, this.mood, D, {
      key: 'drum',
      uniforms: { ...this.skinU, uT: this.mood.uT },
      vert: `uniform float uAmp;uniform float uPush;uniform float uT;varying float vDr;vec3 form(vec3 p){float r=length(p.xz)/43.;float e=1.-r*r;return vec3(p.x,30.+e*(5.+uPush*9.)-7.*exp(-r*r*40.)+e*uAmp*3.4*sin(r*15.-uT*44.),p.z);}${NORMAL_OF}void shape(inout vec3 p,inout vec3 n){vDr=length(p.xz)/43.;n=normalOf(p,n);if(n.y<0.)n=-n;p=form(p);}`,
      frag: 'varying float vDr;',
      paint:
        'diffuseColor.rgb*=.72+.5*smoothstep(1.,.2,vDr);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.35,exp(-vDr*vDr*60.));diffuseColor.rgb*=1.-.18*smoothstep(.6,1.,abs(sin(vDr*17.)));',
    });
    this.hood = new Hood(
      D,
      this.mood,
      { color: s.main, feel: 'rubber', scale: 0.4, glow: s.glow },
      s.raw.clone().lerp(s.pale, 0.35),
      58,
      8,
      leaf(250, 7, 88, 0, 0.16, 46, 20),
      2.1,
    );
    this.inner = new Hood(
      D,
      this.mood,
      { color: s.pale, feel: 'rubber', glow: s.glow },
      s.raw.clone().lerp(s.pale, 0.55),
      49,
      14,
      leaf(158, 6, 54, 0, 0.25, 32, 14),
      0.8,
    );
    this.nubs = new Many(
      scene,
      lathe(
        [
          [0, 0],
          [3.6, 0.4],
          [3.4, 5],
          [2.7, 10],
          [3.5, 13],
          [3.1, 16],
          [0, 17.4],
        ],
        10,
      ),
      110,
      { color: '#ffffff', feel: 'rubber', glow: s.glow },
      s.raw,
      this.mood,
    );
  }
  protected override pools(): Pool[] {
    return [this.nubs];
  }
  /** The wall never goes away when it is freed: it lies down, soft and low. */
  protected override gone(): number {
    return 0;
  }
  protected live(frame: Frame, events: readonly GameEvent[]): void {
    const { hold, dt, t } = this;
    const organ = hold.organ;
    const ear = hold.joints[0];
    const free = this.free;
    const asleep = 1 - ease(this.awake);
    for (const event of events)
      if (
        event.type === 'surge' ||
        event.type === 'part' ||
        event.type === 'break' ||
        event.type === 'throw'
      ) {
        this.noisy = frame.time;
        this.buzz = Math.max(this.buzz, 0.7);
      }
    if (organ.act === 'shriek') this.buzz = Math.max(this.buzz, 0.5 + organ.windUp);
    if (this.act.endsWith('!') && frame.time - this.actAt < 0.05) this.buzz = 1.4;
    this.buzz *= Math.exp(-dt * 2.6);
    this.skinU.uAmp.value = this.calm ? Math.min(0.3, this.buzz) : this.buzz + 0.04 * this.awake;
    const lie = free ? ease((free - 0.4) / 1.8) : 0;
    const pull = ear ? { x: ear.x - hold.x, y: ear.y - hold.y } : { x: 0, y: 1 };
    hold.cells.forEach((cell, i) => {
      const high = (42 - (12 * i) / hold.cells.length) * (1 - 0.68 * lie);
      this.arc(cell, i, high, 0, 14.5);
      if (cell.hp <= 0) return;
      const s = this.skin;
      const yaw = -cell.angle;
      const age = this.time - cell.changedAt;
      if (age >= 0 && age < 0.4) return;
      const q = cell.charge;
      const p = pointAt(cell, cell.angle, cell.r + 6);
      if (!cell.power || lie > 0)
        this.slabs.add(
          pose(T.m, p.x, high - 9 + q * 9, p.y, yaw),
          2 * cell.halfAngle * cell.r * 0.985,
          15,
          15,
          cell.r + 6,
          T.c.copy(s.pale).lerp(s.main, 0.2),
          q * 0.8,
          0,
          i + 40,
          7,
        ); // set below: rolled rim
      if (cell.power) return;
      const n = 4;
      for (let k = 0; k < n; k++) {
        const a = cell.angle + ((k + 0.5) / n - 0.5) * 2 * cell.halfAngle * 0.86;
        const b = pointAt(cell, a, cell.r - 8);
        const wx = pull.x + hold.x - b.x;
        const wy = pull.y + hold.y - b.y;
        const wl = Math.hypot(wx, wy) || 1;
        const v = (ear?.value ?? 0) * this.awake;
        const sway = free
          ? Math.sin(t * 1.5 + a * 3) * 0.3
          : this.buzz * 0.5 * (this.calm ? 0 : Math.sin(t * 47 + i * 3 + k * 5)) +
            0.06 * Math.sin(t * 2 + k + i);
        T.v.set(b.x, high - 3, b.y);
        T.q.setFromUnitVectors(
          UPV,
          T.s
            .set((wx / wl) * (0.2 + 0.75 * v) + sway * 0.5, 1, (wy / wl) * (0.2 + 0.75 * v) + sway * 0.4)
            .normalize(),
        );
        T.m.compose(T.v, T.q, T.s.setScalar(0.9 + 0.25 * v));
        this.nubs.add(T.m, T.c.copy(s.pale).lerp(s.raw, 0.25 + 0.3 * (k % 2)), v * 0.25, 0, i);
      }
    });
    // The hood: curled over the drum when shut, thrown back when it can be hurt.
    this.flickIn -= dt;
    if (this.flickIn < 0) {
      this.flickIn = 1.5 + 4 * Math.abs(drift(t * 3, 2));
      this.flick = 1;
    }
    this.flick = Math.max(0, this.flick - dt * 4);
    const alert = frame.time - this.noisy < 0.5 ? 1 : 0;
    const shy = organ.mood === 'afraid' ? 0.25 : 0;
    const wide = free ? ease(free / 1.6) : this.parted();
    let want =
      0.0215 * (1 - wide) -
      0.006 * wide +
      shy * 0.02 * (1 - wide) -
      this.wind * 0.004 +
      alert * -0.003 +
      asleep * 0.006;
    if (organ.stunLeft > 0 && !free) want -= 0.004 * Math.sin(t * 9);
    if (free) want = -0.009 + 0.004 * Math.sin(t * 0.9);
    const c = this.curl.to(want * 40, dt) / 40;
    const twitch = this.calm ? 0 : Math.sin(this.flick * 19) * this.flick * 0.004;
    this.hood.set(c + twitch, 0.12 + 0.42 * wide);
    this.inner.set(c * 1.25 + twitch * 0.5, 0.05 + 0.42 * wide);
    this.skinU.uPush.value +=
      ((organ.open > 0.35 ? 0.8 : 0) + 0.25 * Math.sin(t * 2.2) - this.skinU.uPush.value) * follow(8, dt);
    const to = this.yaw.to(
      free
        ? Math.PI + Math.sin(t * 0.45) * 0.5
        : this.awake > 0.4
          ? organ.facing
          : Math.PI + drift(t * 0.25, 2) * 0.4,
      9,
      dt,
    );
    this.turn.to(0, dt);
    const j = this.organJolt();
    const shiver = this.trembling(4, this.wind * 1.6 + (organ.mood === 'afraid' ? 0.8 : 0));
    const d = this.hub;
    const b = this.calm ? 0 : Math.sin(t * 1.5) * 0.008;
    d.position.set(j.x + shiver, -5 * asleep, j.z);
    d.scale.set(1 + j.s * 0.1 + b, 1 - j.s * 0.15 - b - 0.08 * asleep, 1 + j.s * 0.1 + b);
    d.rotation.set(0, -to, 0);
    d.rotation.x = free ? 0.05 * Math.sin(t * 0.9) : 0.05 * this.flick;
  }
}
const UPV = new THREE.Vector3(0, 1, 0);
