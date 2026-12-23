// OWNER: Sculptor. Everything in the air. Crystal in an ivory collar is yours to take; black glass is not; what you threw is heavy.
import * as THREE from 'three';
import { TAU, angleOf } from '../../types.ts';
import type { Power, Shot, World } from '../../types.ts';
import { ROLE } from '../palette.ts';
import type { Frame } from '../stage.ts';
import { Hoops, plain, shaped, shadowOf, spring, trayOf } from '../holds/clay.ts';
import type { Shape, Tray } from '../holds/clay.ts';
import { FIELD } from '../../sim/powers.ts';

const HIGH = 27;
const HOT = FIELD.hot; // the last moment, in seconds: a catch inside it is hot
const IVORY = new THREE.Color(ROLE.ivory);
const MINT = new THREE.Color(ROLE.mint);
const WHITE = new THREE.Color('#ffffff');
const uBeat = { value: 0 };
export const GLASS: Shape = {
  key: 'glass',
  uniforms: { uBeat },
  vert: 'attribute float hot;varying float vHot;void shape(inout vec3 p,inout vec3 n){vHot=hot;}',
  frag: 'varying float vHot;uniform float uBeat;',
  paint:
    'totalEmissiveRadiance+=mix(vec3(1.,.02,.01),vec3(1.,.42,.12),smoothstep(.75,1.,vHot))*pow(vHot,1.6)*(2.1+uBeat*.7);',
};
export const glassMaterial = (): THREE.MeshPhysicalMaterial =>
  shaped(
    new THREE.MeshPhysicalMaterial({
      color: ROLE.glass,
      roughness: 0.09,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.7,
      flatShading: true,
    }),
    GLASS,
  );
/** One jagged splinter: black at the point, glowing where it was broken off. */
export function spike(
  dir: THREE.Vector3,
  long: number,
  wide: number,
  seed: number,
  root = 0.2,
  hot = 1,
): THREE.BufferGeometry {
  const g = plain(
    new THREE.ConeGeometry(wide, long, 4, 2).translate(0, long / 2, 0).rotateY(seed),
    '#000',
    0,
  );
  const p = g.attributes.position!;
  const h = g.attributes.hot!;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / long;
    h.setX(i, hot * Math.max(0, 1 - k * 2.4) ** 1.4);
    p.setX(i, p.getX(i) + k * k * wide * 0.5 * Math.sin(seed * 3));
  }
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
  );
  g.translate(dir.x * root, dir.y * root, dir.z * root);
  g.computeVertexNormals();
  return g;
}
export function joined(g: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const n = g.reduce((a, q) => a + q.attributes.position!.count, 0);
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'hot'] as const) {
    const size = k === 'hot' ? 1 : 3;
    const a = new Float32Array(n * size);
    let o = 0;
    for (const q of g) {
      a.set(q.attributes[k]!.array as Float32Array, o);
      o += q.attributes[k]!.array.length;
    }
    out.setAttribute(k, new THREE.BufferAttribute(a, size));
  }
  return out;
}
/** Points -z first. About one unit to its shoulders. */
function shardGeometry(): THREE.BufferGeometry {
  const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const heart = plain(new THREE.IcosahedronGeometry(0.62, 0).scale(1, 0.85, 1.15), '#000', 1);
  return joined([
    heart,
    spike(V(0.05, 0.12, -1), 2, 0.42, 0.4, 0.25),
    spike(V(-0.1, -0.05, 1), 2.5, 0.36, 1.2, 0.2),
    spike(V(1, 0.15, -0.5), 1.15, 0.36, 2, 0.25),
    spike(V(-1, -0.05, -0.42), 1.3, 0.34, 0.9, 0.25),
    spike(V(0.95, -0.1, 0.65), 1.35, 0.32, 3.1, 0.25),
    spike(V(-0.9, 0.2, 0.75), 1.1, 0.36, 0.2, 0.25),
    spike(V(0.25, 1, 0.45), 0.75, 0.3, 1.7, 0.3),
    spike(V(-0.2, -1, 0.1), 0.8, 0.34, 1, 0.3),
  ]);
}
/** A swell running through the ground: dark rubber with a hot crest, and clean gaps to stand in. */
const WAVE: Shape = {
  key: 'wave',
  uniforms: { uBeat },
  vert: 'attribute vec4 aWave;attribute vec4 aGapA;attribute vec4 aGapB;varying float vCrest;varying float vFade;float gap(float a,vec2 g){if(g.y<=0.)return 1.;float d=abs(mod(a-g.x+3.14159265,6.2831853)-3.14159265)-g.y;return smoothstep(0.,1.,clamp(d*aWave.x/17.+.0,0.,1.));}vec3 form(vec3 p){float a=p.x;float k=min(min(gap(a,aGapA.xy),gap(a,aGapA.zw)),min(gap(a,aGapB.xy),gap(a,aGapB.zw)));k*=aWave.y;float v=p.z;float w=mix(3.,17.,k);float y=pow(max(0.,1.-v*v),.8)*24.*sqrt(k)*k-3.;float r=aWave.x+v*w-max(0.,1.-v*v)*5.;vFade=k;return vec3(sin(a)*r,y,-cos(a)*r);}void shape(inout vec3 p,inout vec3 n){vec3 q=p;vCrest=1.-abs(q.z);p=form(q);vec3 A=form(q+vec3(.01,0.,0.))-p,B=form(q+vec3(0.,0.,.04))-p;n=normalize(cross(A,-B));if(n.y<0.)n=-n;}',
  frag: 'varying float vCrest;varying float vFade;uniform float uBeat;',
  paint:
    'if(vFade<.02)discard;totalEmissiveRadiance+=vec3(1.,.05,.02)*smoothstep(.62,.95,vCrest)*(1.2+.4*uBeat)*vFade;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.012,.03),smoothstep(.2,.7,vCrest));',
};
function waveGeometry(): THREE.BufferGeometry {
  const A = 150;
  const B = 10;
  const p: number[] = [];
  const x: number[] = [];
  for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) p.push((i / A) * TAU, 0, (j / B) * 2 - 1);
  for (let i = 0; i < A; i++)
    for (let j = 0; j < B; j++) {
      const q = i * (B + 1) + j;
      x.push(q, q + B + 1, q + 1, q + 1, q + B + 1, q + B + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setIndex(x);
  return g;
}

export class ShotsView {
  private tray: Tray;
  private hoops: Hoops;
  private glass: THREE.InstancedMesh;
  private waves: THREE.InstancedMesh;
  private wave: THREE.InstancedBufferAttribute;
  private gaps: THREE.InstancedBufferAttribute[];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  constructor(scene: THREE.Scene) {
    this.tray = trayOf(scene);
    this.hoops = new Hoops(scene, 90, { feel: 'rubber', scale: 0.9, glow: '#ffffff' }, true, 36);
    this.glass = new THREE.InstancedMesh(shardGeometry(), glassMaterial(), 160);
    const g = waveGeometry();
    const four = (): THREE.InstancedBufferAttribute =>
      new THREE.InstancedBufferAttribute(new Float32Array(48), 4);
    g.setAttribute('aWave', (this.wave = four()));
    this.gaps = [four(), four()];
    g.setAttribute('aGapA', this.gaps[0]!);
    g.setAttribute('aGapB', this.gaps[1]!);
    this.waves = new THREE.InstancedMesh(
      g,
      shaped(
        new THREE.MeshPhysicalMaterial({
          color: '#12080f',
          roughness: 0.5,
          clearcoat: 0.5,
          side: THREE.DoubleSide,
        }),
        WAVE,
      ),
      12,
    );
    this.waves.customDepthMaterial = shadowOf(WAVE);
    for (const q of [this.glass, this.waves]) {
      q.castShadow = q.receiveShadow = true;
      q.frustumCulled = false;
      scene.add(q);
    }
  }
  update(f: Frame): void {
    const { world: w } = f;
    let glass = 0;
    let waves = 0;
    uBeat.value = f.calm ? 0.5 : 0.5 + 0.5 * Math.sin(f.time * 17);
    this.hoops.begin();
    for (const s of w.shots) {
      if (s.ring) {
        if (waves < 12) this.swell(s, waves++);
        continue;
      }
      if (Math.hypot(s.x - f.visible.x, s.y - f.visible.y) > f.visible.r + 80) continue;
      const h = f.ground(s.x, s.y) + HIGH;
      if (s.fromPlayer) this.thrown(f, s, h);
      else if (s.power) this.offered(f, w, s, s.power, h);
      else if (glass < 160) {
        this.e.set(0, -angleOf(s.vx, s.vy), f.calm ? 0 : f.time * 7 + s.id, 'YXZ');
        this.glass.setMatrixAt(
          glass++,
          this.m.compose(
            this.v.set(s.x, h, s.y),
            this.q.setFromEuler(this.e),
            this.s.setScalar(Math.max(9, s.r) * 1.5 * spring(Math.min(1, s.age * 5 + 0.2))),
          ),
        );
      }
    }
    this.hoops.end();
    this.glass.count = glass;
    this.glass.visible = glass > 0;
    if (glass) this.glass.instanceMatrix.needsUpdate = true;
    this.waves.count = waves;
    this.waves.visible = waves > 0;
    if (waves) {
      this.waves.instanceMatrix.needsUpdate = true;
      this.wave.needsUpdate = this.gaps[0]!.needsUpdate = this.gaps[1]!.needsUpdate = true;
    }
  }
  private swell(s: Shot, i: number): void {
    const g = s.ring!.gaps;
    const near = Math.min(1, s.r / 60, (s.ring!.max - s.r) / 60);
    this.waves.setMatrixAt(i, this.m.makeTranslation(s.x, 0, s.y));
    this.wave.setXYZW(i, s.r, Math.max(0, near), 0, 0);
    for (let k = 0; k < 2; k++)
      this.gaps[k]!.setXYZW(
        i,
        g[k * 2]?.angle ?? 0,
        g[k * 2]?.halfAngle ?? 0,
        g[k * 2 + 1]?.angle ?? 0,
        g[k * 2 + 1]?.halfAngle ?? 0,
      );
  }
  /** The mark that says catch me: an ivory collar. A mint one closes on it, and when they meet, that is the moment. */
  private offered(f: Frame, w: World, s: Shot, power: Power, h: number): void {
    const pop = spring(Math.min(1, s.age / 0.35 + 0.15));
    const r = Math.max(11, s.r) * 1.2 * pop;
    const a = angleOf(s.vx, s.vy);
    const top = w.top;
    const vx = s.vx - top.vx * 0.6;
    const vy = s.vy - top.vy * 0.6;
    const d = Math.hypot(top.x - s.x, top.y - s.y) || 1;
    const closing = ((top.x - s.x) * vx + (top.y - s.y) * vy) / d;
    const away = d - FIELD.reach - s.r;
    const eta = closing > 30 && away > 0 ? away / closing : away <= 0 ? 0 : 9;
    const now = eta < HOT && w.phase === 'play' && top.held.length < 3;
    if (power === 'bore') this.e.set(0, -a, f.calm ? 0 : f.time * 4, 'YXZ');
    else
      this.e.set(f.calm ? 0.5 : 0.5 + 0.35 * Math.sin(f.time * 2.3 + s.id), f.time * 2.1 + s.id, 0.3, 'YXZ');
    this.tray.add(
      power,
      this.m.compose(this.v.set(s.x, h, s.y), this.q.setFromEuler(this.e), this.s.setScalar(r)),
      now ? 0.8 : 0.14,
    );
    this.e.set(0.16 * Math.sin(f.time * 3 + s.id), 0, 0.16 * Math.cos(f.time * 3 + s.id));
    this.m.compose(this.v.set(s.x, h - 2, s.y), this.q.setFromEuler(this.e), this.s.setScalar(1));
    const rim = r * 1.42 + 2;
    this.hoops.add(this.m, rim, 3.1 * pop, now ? WHITE : IVORY, now ? 0.6 : 0.08);
    if (eta < 0.8 && top.held.length < 3) {
      const k = Math.max(0, (eta - HOT) / (0.8 - HOT));
      this.hoops.add(this.m, rim + 5.5 + 34 * k, now ? 3.6 : 2.4, MINT, now ? 0.8 : 0.35);
    }
  }
  /** Yours now. Heavier, quicker, and dragging the shape of itself. */
  private thrown(f: Frame, s: Shot, h: number): void {
    const p = s.power ?? 'push';
    const v = Math.hypot(s.vx, s.vy) || 1;
    const a = angleOf(s.vx, s.vy);
    const fade = s.splinter ? Math.min(1, (s.life - s.age) * 4) : 1;
    const r = Math.max(9, s.r) * (s.splinter ? 1.1 : s.hot ? 1.7 : 1.4) * fade;
    const n = f.calm ? 2 : s.splinter ? 2 : 4;
    const far = Math.min(s.age * v, s.splinter ? 26 : s.hot ? 104 : 78);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const back = k * far;
      const spin = f.time * (s.splinter ? 19 : 13) + s.id;
      if (p === 'bore') this.e.set(0, -a, spin, 'YXZ');
      else this.e.set(spin * 0.8 - k * 2, -a + spin * 0.35 - k * 2, 0, 'YXZ');
      this.m.compose(
        this.v.set(s.x - (s.vx / v) * back, h, s.y - (s.vy / v) * back),
        this.q.setFromEuler(this.e),
        this.s.setScalar(r * (k ? 0.62 - k * 0.5 : 1)),
      );
      this.tray.add(p, this.m, (s.hot ? 0.95 : 0.55) * (1 - k * 0.5));
    }
    if (s.splinter) return;
    this.m.compose(
      this.v.set(s.x, h, s.y),
      this.q.setFromEuler(this.e.set(-Math.PI / 2 + 0.25, -a, 0, 'YXZ')),
      this.s.setScalar(1),
    );
    this.hoops.add(this.m, r * 1.12, s.hot ? 4 : 2.6, s.hot ? MINT : IVORY, s.hot ? 0.7 : 0.15);
  }
}
