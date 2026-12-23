// Everything in the air. Crystal in an ivory collar is yours to take; black glass is not; what you threw is heavy.
import * as THREE from 'three';
import { TAU, angleOf } from '../../math/index.ts';
import type { Power, Shot, World } from '../../model/index.ts';
import { FIELD } from '../../sim/powers/index.ts';
import { ROLE_COLOR } from '../../theme/index.ts';
import type { Shape, GemTray } from '../holds/index.ts';
import { Hoops, plain, shaped, shadowOf, spring, sharedGemTray } from '../holds/index.ts';
import type { Frame } from '../stage/index.ts';

const HIGH = 27;
const HOT = FIELD.hot; // the last moment, in seconds: a catch inside it is hot
const IVORY = new THREE.Color(ROLE_COLOR.ivory);
const MINT = new THREE.Color(ROLE_COLOR.mint);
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
      color: ROLE_COLOR.glass,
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
  const geometry = plain(
    new THREE.ConeGeometry(wide, long, 4, 2).translate(0, long / 2, 0).rotateY(seed),
    '#000',
    0,
  );
  const p = geometry.attributes.position!;
  const h = geometry.attributes.hot!;
  for (let i = 0; i < p.count; i++) {
    const k = p.getY(i) / long;
    h.setX(i, hot * Math.max(0, 1 - k * 2.4) ** 1.4);
    p.setX(i, p.getX(i) + k * k * wide * 0.5 * Math.sin(seed * 3));
  }
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
  );
  geometry.translate(dir.x * root, dir.y * root, dir.z * root);
  geometry.computeVertexNormals();
  return geometry;
}
export function joined(g: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const n = g.reduce((a, geometry) => a + geometry.attributes.position!.count, 0);
  const out = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color', 'hot'] as const) {
    const size = k === 'hot' ? 1 : 3;
    const a = new Float32Array(n * size);
    let o = 0;
    for (const geometry of g) {
      a.set(geometry.attributes[k]!.array as Float32Array, o);
      o += geometry.attributes[k]!.array.length;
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
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geometry.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(
      p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  geometry.setIndex(x);
  return geometry;
}

export class ShotsView {
  private tray: GemTray;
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
    this.tray = sharedGemTray(scene);
    this.hoops = new Hoops(scene, 90, { feel: 'rubber', scale: 0.9, glow: '#ffffff' }, true, 36);
    this.glass = new THREE.InstancedMesh(shardGeometry(), glassMaterial(), 160);
    const geometry = waveGeometry();
    const four = (): THREE.InstancedBufferAttribute =>
      new THREE.InstancedBufferAttribute(new Float32Array(48), 4);
    geometry.setAttribute('aWave', (this.wave = four()));
    this.gaps = [four(), four()];
    geometry.setAttribute('aGapA', this.gaps[0]!);
    geometry.setAttribute('aGapB', this.gaps[1]!);
    this.waves = new THREE.InstancedMesh(
      geometry,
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
    for (const mesh of [this.glass, this.waves]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
  }
  update(frame: Frame): void {
    const { world: world } = frame;
    let glass = 0;
    let waves = 0;
    uBeat.value = frame.calm ? 0.5 : 0.5 + 0.5 * Math.sin(frame.time * 17);
    this.hoops.begin();
    for (const shot of world.shots) {
      if (shot.ring) {
        if (waves < 12) this.swell(shot, waves++);
        continue;
      }
      if (Math.hypot(shot.x - frame.visible.x, shot.y - frame.visible.y) > frame.visible.r + 80) continue;
      const h = frame.ground(shot.x, shot.y) + HIGH;
      if (shot.fromPlayer) this.thrown(frame, shot, h);
      else if (shot.power) this.offered(frame, world, shot, shot.power, h);
      else if (glass < 160) {
        this.e.set(0, -angleOf(shot.vx, shot.vy), frame.calm ? 0 : frame.time * 7 + shot.id, 'YXZ');
        this.glass.setMatrixAt(
          glass++,
          this.m.compose(
            this.v.set(shot.x, h, shot.y),
            this.q.setFromEuler(this.e),
            this.s.setScalar(Math.max(9, shot.r) * 1.5 * spring(Math.min(1, shot.age * 5 + 0.2))),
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
  private swell(shot: Shot, i: number): void {
    const g = shot.ring!.gaps;
    const near = Math.min(1, shot.r / 60, (shot.ring!.max - shot.r) / 60);
    this.waves.setMatrixAt(i, this.m.makeTranslation(shot.x, 0, shot.y));
    this.wave.setXYZW(i, shot.r, Math.max(0, near), 0, 0);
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
  private offered(frame: Frame, world: World, shot: Shot, power: Power, h: number): void {
    const pop = spring(Math.min(1, shot.age / 0.35 + 0.15));
    const r = Math.max(11, shot.r) * 1.2 * pop;
    const a = angleOf(shot.vx, shot.vy);
    const top = world.top;
    const vx = shot.vx - top.vx * 0.6;
    const vy = shot.vy - top.vy * 0.6;
    const d = Math.hypot(top.x - shot.x, top.y - shot.y) || 1;
    const closing = ((top.x - shot.x) * vx + (top.y - shot.y) * vy) / d;
    const away = d - FIELD.reach - shot.r;
    const eta = closing > 30 && away > 0 ? away / closing : away <= 0 ? 0 : 9;
    const now = eta < HOT && world.phase === 'play' && top.held.length < 3;
    if (power === 'bore') this.e.set(0, -a, frame.calm ? 0 : frame.time * 4, 'YXZ');
    else
      this.e.set(
        frame.calm ? 0.5 : 0.5 + 0.35 * Math.sin(frame.time * 2.3 + shot.id),
        frame.time * 2.1 + shot.id,
        0.3,
        'YXZ',
      );
    this.tray.add(
      power,
      this.m.compose(this.v.set(shot.x, h, shot.y), this.q.setFromEuler(this.e), this.s.setScalar(r)),
      now ? 0.8 : 0.14,
    );
    this.e.set(0.16 * Math.sin(frame.time * 3 + shot.id), 0, 0.16 * Math.cos(frame.time * 3 + shot.id));
    this.m.compose(this.v.set(shot.x, h - 2, shot.y), this.q.setFromEuler(this.e), this.s.setScalar(1));
    const rim = r * 1.42 + 2;
    this.hoops.add(this.m, rim, 3.1 * pop, now ? WHITE : IVORY, now ? 0.6 : 0.08);
    if (eta < 0.8 && top.held.length < 3) {
      const k = Math.max(0, (eta - HOT) / (0.8 - HOT));
      this.hoops.add(this.m, rim + 5.5 + 34 * k, now ? 3.6 : 2.4, MINT, now ? 0.8 : 0.35);
    }
  }
  /** Yours now. Heavier, quicker, and dragging the shape of itself. */
  private thrown(frame: Frame, shot: Shot, h: number): void {
    const power = shot.power ?? 'push';
    const v = Math.hypot(shot.vx, shot.vy) || 1;
    const a = angleOf(shot.vx, shot.vy);
    const fade = shot.splinter ? Math.min(1, (shot.life - shot.age) * 4) : 1;
    const r = Math.max(9, shot.r) * (shot.splinter ? 1.1 : shot.hot ? 1.7 : 1.4) * fade;
    const n = frame.calm ? 2 : shot.splinter ? 2 : 4;
    const far = Math.min(shot.age * v, shot.splinter ? 26 : shot.hot ? 104 : 78);
    for (let i = 0; i < n; i++) {
      const k = i / n;
      const back = k * far;
      const spin = frame.time * (shot.splinter ? 19 : 13) + shot.id;
      if (power === 'bore') this.e.set(0, -a, spin, 'YXZ');
      else this.e.set(spin * 0.8 - k * 2, -a + spin * 0.35 - k * 2, 0, 'YXZ');
      this.m.compose(
        this.v.set(shot.x - (shot.vx / v) * back, h, shot.y - (shot.vy / v) * back),
        this.q.setFromEuler(this.e),
        this.s.setScalar(r * (k ? 0.62 - k * 0.5 : 1)),
      );
      this.tray.add(power, this.m, (shot.hot ? 0.95 : 0.55) * (1 - k * 0.5));
    }
    if (shot.splinter) return;
    this.m.compose(
      this.v.set(shot.x, h, shot.y),
      this.q.setFromEuler(this.e.set(-Math.PI / 2 + 0.25, -a, 0, 'YXZ')),
      this.s.setScalar(1),
    );
    this.hoops.add(this.m, r * 1.12, shot.hot ? 4 : 2.6, shot.hot ? MINT : IVORY, shot.hot ? 0.7 : 0.15);
  }
}
