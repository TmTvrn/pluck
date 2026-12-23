// Three small toys with moods. All of them carry a hot black splinter, so you know not to touch.
import * as THREE from 'three';
import { TAU, angleOf } from '../../math/index.ts';
import type { Minion, MinionKind, World } from '../../model/index.ts';
import { ROLE_COLOR } from '../../theme/index.ts';
import type { Shape } from '../holds/index.ts';
import { Soft, plain, sculpt, shadowOf, shaped, spring } from '../holds/index.ts';
import { matte } from '../materials/index.ts';
import type { Frame } from '../stage/index.ts';
import { glassMaterial, joined, spike } from './shots-view.ts';

const MAX = 40;
/** aMood: how hot, how swollen with warning, how flashed by a blow, how far the mouth is open. */
const TOY: Shape = {
  key: 'toy',
  uniforms: { uWarn: { value: new THREE.Color(ROLE_COLOR.warn) } },
  vert: 'attribute vec4 aMood;attribute vec3 color;attribute float hot;varying vec4 vMood;varying vec3 vTone;varying float vHot;void shape(inout vec3 p,inout vec3 n){vMood=aMood;vTone=color;vHot=hot;}',
  frag: 'varying vec4 vMood;varying vec3 vTone;varying float vHot;uniform vec3 uWarn;',
  paint:
    'diffuseColor.rgb=mix(vTone,vec3(1.),vMood.z);totalEmissiveRadiance+=vec3(1.,.07,.03)*vHot*(.12+1.7*vMood.x)+uWarn*vMood.y*.55*(1.-vHot)*(.4+.6*pow(1.-abs(normal.z),1.5))+vec3(.8)*vMood.z;',
};
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** Front is -z. Each is modelled at its real size. */
const SOFT: Record<MinionKind, () => THREE.BufferGeometry> = {
  // A pompom with a cleft: half bud, half pocket.
  mote: () => {
    const body = new THREE.SphereGeometry(13, 28, 20);
    sculpt(body, (v) => {
      const a = Math.atan2(v.x, v.y);
      const k = Math.max(0, -v.z / 13);
      v.multiplyScalar(1 + 0.07 * Math.sin(a * 6) * (1 - k));
      v.z += k ** 5 * 7;
    });
    return joined([
      plain(body, '#b06a86'),
      plain(new THREE.TorusGeometry(6.4, 2.3, 10, 24).translate(0, 0, -10.2), '#5a2742'),
      plain(new THREE.SphereGeometry(5, 14, 10).scale(1, 1, 0.6).translate(0, 0, -8.6), '#ff4a2a', 1),
      ...[0, 1, 2].map((i) =>
        plain(
          new THREE.SphereGeometry(4.6, 12, 10)
            .scale(1, 0.8, 1.5)
            .translate(0, -8, 8)
            .rotateZ((i / 3) * TAU + 0.5),
          '#5a2742',
        ),
      ),
    ]);
  },
  // A soft saddle on a cruel wheel.
  burr: () =>
    joined([
      plain(new THREE.TorusGeometry(12, 6.4, 14, 32).rotateX(Math.PI / 2), '#a75a4e'),
      plain(new THREE.SphereGeometry(10.5, 24, 14).scale(1, 0.72, 1), '#ff4a2a', 1),
      plain(new THREE.TorusGeometry(8.4, 2.4, 8, 28).rotateX(Math.PI / 2).translate(0, 5, 0), '#4b1b2c'),
    ]),
  // A lump of dough that has been sat on, and minds.
  lump: () => {
    const body = new THREE.SphereGeometry(21, 36, 26);
    sculpt(body, (v) => {
      const n = v.clone().normalize();
      v.y *= 0.78;
      v.multiplyScalar(1 + 0.1 * Math.sin(n.x * 5 + 1) * Math.cos(n.z * 4 + 2) + 0.05 * Math.sin(n.y * 9));
      if (v.y < 0) v.multiplyScalar(1 + 0.14 * -n.y);
      const m = Math.exp(-((n.x / 0.42) ** 2) - ((n.y - 0.22) / 0.13) ** 2);
      if (n.z < 0) v.z += m * 7;
    });
    return joined([
      plain(body, '#8d6f9a'),
      plain(
        new THREE.SphereGeometry(9, 18, 12).scale(0.92, 0.34, 0.5).translate(0, 4.2, -14.5),
        '#ff4a2a',
        1,
      ),
      ...[-1, 1].map((s) =>
        plain(
          new THREE.SphereGeometry(6.5, 14, 10).scale(1, 0.72, 1.1).translate(s * 14, -11, -8),
          '#5b3f6b',
        ),
      ),
    ]);
  },
};
const HARD: Record<MinionKind, () => THREE.BufferGeometry> = {
  mote: () =>
    joined([
      spike(V(0, 0.1, -1), 17, 3.4, 0.4, 8),
      spike(V(0.5, 0.5, 0.9), 12, 3, 1, 9),
      spike(V(-0.55, 0.45, 0.9), 13, 3, 2, 9),
      spike(V(0, 0.9, 0.4), 10, 3, 2.2, 10),
    ]),
  burr: () =>
    joined(
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * TAU;
        return spike(V(Math.cos(a), 0.06 * ((i % 3) - 1), Math.sin(a)), i % 2 ? 13 : 17, 4.6, i, 13);
      }),
    ),
  lump: () =>
    joined([
      spike(V(0.3, 1, 0.3), 13, 4.4, 1, 14),
      spike(V(-0.55, 0.8, 0.2), 11, 4, 2, 15),
      spike(V(0.75, 0.55, 0.5), 12, 4, 0.4, 16),
      spike(V(-0.2, 0.75, 0.75), 14, 4, 0.9, 15),
      spike(V(-0.85, 0.35, 0.5), 10, 3.6, 2.9, 17),
    ]),
};
interface Life {
  hot: number;
  hop: Soft;
  turn: number;
  seen: number;
  born: number;
}
class Sort {
  soft: THREE.InstancedMesh;
  hard: THREE.InstancedMesh;
  mood: THREE.InstancedBufferAttribute;
  n = 0;
  constructor(kind: MinionKind, scene: THREE.Scene, hard: THREE.Material) {
    const geometry = SOFT[kind]();
    this.mood = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
    geometry.setAttribute('aMood', this.mood);
    this.soft = new THREE.InstancedMesh(
      geometry,
      shaped(
        matte({
          color: '#ffffff',
          feel: kind === 'mote' ? 'flock' : kind === 'burr' ? 'ribbed' : 'hide',
          scale: kind === 'burr' ? 0.8 : 0.55,
          glow: '#ffc4b0',
        }),
        TOY,
      ),
      MAX,
    );
    this.soft.customDepthMaterial = shadowOf(TOY);
    this.hard = new THREE.InstancedMesh(HARD[kind](), hard, MAX);
    for (const mesh of [this.soft, this.hard]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
  }
  end(): void {
    for (const mesh of [this.soft, this.hard]) {
      mesh.count = this.n;
      mesh.visible = this.n > 0;
      if (this.n) mesh.instanceMatrix.needsUpdate = true;
    }
    this.mood.needsUpdate = true;
  }
}
export class MinionsView {
  private sorts: Record<MinionKind, Sort>;
  private lives = new Map<number, Life>();
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    const hard = glassMaterial();
    this.sorts = {
      mote: new Sort('mote', scene, hard),
      burr: new Sort('burr', scene, hard),
      lump: new Sort('lump', scene, hard),
    };
  }
  reset(_world: World): void {
    this.lives.clear();
  }
  update(frame: Frame): void {
    const dt = Math.min(0.05, frame.dt);
    for (const k of Object.values(this.sorts)) k.n = 0;
    for (const minion of frame.world.minions) {
      let l = this.lives.get(minion.id);
      if (!l)
        this.lives.set(
          minion.id,
          (l = { hot: 0, hop: new Soft(260, 14), turn: 0, seen: 0, born: frame.time }),
        );
      l.seen = frame.time;
      if (Math.hypot(minion.x - frame.visible.x, minion.y - frame.visible.y) < frame.visible.r + 60)
        this.one(frame, minion, l, dt);
    }
    if (this.lives.size > frame.world.minions.length)
      for (const [id, l] of this.lives) if (l.seen < frame.time) this.lives.delete(id);
    for (const k of Object.values(this.sorts)) k.end();
  }
  private one(frame: Frame, minion: Minion, l: Life, dt: number): void {
    const k = this.sorts[minion.kind];
    if (k.n >= MAX) return;
    const v = Math.hypot(minion.vx, minion.vy);
    const warn = minion.mode === 'warning';
    const awake = minion.mode === 'hunting' ? 1 : minion.mode === 'patrol' ? 0.55 : warn ? 0.4 : 0.05;
    l.hot += (awake - l.hot) * Math.min(1, dt * 9);
    const t = frame.calm ? 0 : frame.time + minion.id * 1.7;
    const grow = spring(Math.min(1, (frame.time - l.born) * 2.2));
    const shake = warn && !frame.calm ? Math.sin(t * 46) * 1.3 : 0;
    const flash = minion.mode !== 'warning' ? Math.min(1, minion.flash) : 0;
    let y = 16;
    let yaw = minion.facing;
    let pitch = 0;
    let roll = 0;
    let sx = 1;
    let sy = 1;
    let sz = 1;
    const g = frame.ground(minion.x, minion.y);
    if (minion.kind === 'mote') {
      y = minion.mode === 'docked' ? 30 + Math.sin(t * 2) * 1.2 : 26 + Math.sin(t * 5) * 3;
      pitch = -Math.min(0.5, v / 420);
      roll = Math.sin(t * 6) * 0.2 * awake;
      const c = minion.mode === 'docked' ? 0.84 + 0.04 * Math.sin(t * 2.2) : warn ? 1.18 : 1;
      sx = sy = c;
      sz = c * (1 + Math.min(0.3, v / 700));
    } else if (minion.kind === 'burr') {
      l.turn += dt * (2 + v * 0.03);
      y = 15;
      yaw = -l.turn;
      roll = 0;
      const tip = Math.min(0.32, v / 900);
      pitch = tip;
      sy = warn ? 1.25 : 1;
    } else {
      const hop = minion.mode === 'hunting' ? Math.abs(Math.sin(t * 6.5)) : 0;
      const q = l.hop.to(
        minion.mode === 'hunting' ? hop * 0.36 - 0.13 : warn ? -0.26 : 0.05 * Math.sin(t * 1.8),
        dt,
      );
      y = 14 + hop * 17;
      sy = 1 + q;
      sx = sz = 1 - q * 0.55;
      if (v > 30) yaw = angleOf(minion.vx, minion.vy);
    }
    this.e.set(pitch, -yaw, roll, 'YXZ');
    this.m.compose(
      this.v.set(minion.x + shake, g + y, minion.y),
      this.q.setFromEuler(this.e),
      this.s.set(sx * grow, sy * grow, sz * grow),
    );
    k.soft.setMatrixAt(k.n, this.m);
    k.hard.setMatrixAt(k.n, this.m);
    k.mood.setXYZW(k.n++, l.hot, warn ? 0.4 + 0.6 * Math.min(1, minion.flash || 0.6) : 0, flash, 0);
  }
}
