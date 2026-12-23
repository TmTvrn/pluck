// OWNER: Sculptor. You: polished steel, ivory rubber, a little mint, and a jewel that shows how alive you are.
import * as THREE from 'three';
import { TAU, clamp, mod, shortestTurn } from '../../types.ts';
import type { GameEvent, Power, Top, World } from '../../types.ts';
import { matte, steel } from '../materials.ts';
import { ROLE } from '../palette.ts';
import { FIELD, bladesOf } from '../../sim/powers.ts';
import type { Frame } from '../stage.ts';
import {
  Hoops,
  NORMAL_OF,
  Soft,
  ease,
  follow,
  lathe,
  merge,
  plain,
  shaped,
  solid,
  spring,
  trayOf,
} from '../holds/clay.ts';
import type { Shape, Tray } from '../holds/clay.ts';

/** How big the top looks, and how far its open field reaches. The Mechanic's numbers, kept here so a view never steers the game. */
export const LOOKS = { scale: 0.94, field: FIELD.reach + 7 } as const;
const K = LOOKS.scale;
const PETALS = 12;
const INK = '#241226';
const IVORY = new THREE.Color(ROLE.ivory);
const MINT = new THREE.Color(ROLE.mint);
const DULL = new THREE.Color('#7f8a86');
const WHITE = new THREE.Color('#ffffff');
const uFacet = { value: 1 };
const uBlur = { value: 0 };
const uSing = { value: 0 };
const uHurt = { value: 0 };
/** Flutes milled into the steel. At speed they melt into bands, as they do on a real top. */
const FLUTED: Shape = {
  key: 'fluted',
  uniforms: { uFacet, uBlur },
  vert: `uniform float uFacet;varying vec3 vTop;vec3 form(vec3 p){float r=length(p.xz);if(r<.5)return p;float a=atan(p.z,p.x);float m=smoothstep(11.,14.,r)*(1.-smoothstep(23.,27.,r));float w=1.-abs(sin(a*4.5));p.y-=uFacet*m*3.4*pow(w,3.);p.xz*=1.-uFacet*.1*step(p.y,20.)*smoothstep(5.,9.,r)*pow(w,2.);return p;}${NORMAL_OF}void shape(inout vec3 p,inout vec3 n){vTop=p;vec3 q=n;n=normalOf(p,n);if(dot(n,q)<0.)n=-n;p=form(p);}`,
  frag: 'varying vec3 vTop;uniform float uBlur;',
  paint:
    'float tr=length(vTop.xz);diffuseColor.rgb*=1.-uBlur*.55*(.5+.5*sin(tr*1.9))*smoothstep(9.,13.,tr);roughnessFactor=mix(roughnessFactor,.3,uBlur*.6);',
};
/** Lozenges let into the tyre. Slow, you can count them; fast, they are one pale mint band. */
const TYRE: Shape = {
  key: 'tyre',
  uniforms: { uBlur, uSing, uHurt },
  vert: 'attribute vec3 color;attribute float hot;varying vec3 vTone;varying float vHot;varying vec3 vTop;void shape(inout vec3 p,inout vec3 n){vTop=p;vTone=color;vHot=hot;}',
  frag: 'varying vec3 vTop;varying vec3 vTone;varying float vHot;uniform float uBlur;uniform float uSing;uniform float uHurt;',
  paint: `diffuseColor.rgb=vTone;{float a=atan(vTop.z,vTop.x);float r=length(vTop.xz);float d=abs(fract(a*1.27324)-.5)*2.;float z=smoothstep(.40,.34,d+abs(r-28.)*.055);float band=.42*smoothstep(4.,2.,abs(r-28.));float k=mix(z,band,uBlur)*step(.5,vHot)*step(vHot,1.5);vec3 mint=vec3(.018,.745,.434);diffuseColor.rgb=mix(diffuseColor.rgb,mint,k);totalEmissiveRadiance+=mint*(k*(.12+.5*uSing)+step(1.5,vHot)*(.1+.55*uSing));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.09,.05),uHurt*.75);totalEmissiveRadiance+=vec3(1.,.05,.03)*uHurt*.5;}`,
};

function petal(): THREE.BufferGeometry {
  // a spoon of rubber, hinge at the origin, reaching along -z
  const g = new THREE.SphereGeometry(1, 14, 10);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = (1 - z) / 2;
    const w = 0.55 + 0.75 * Math.sin(Math.min(1, k * 1.05) * 2.6);
    p.setXYZ(i, x * w * 9.2, y * 1.7 + k * k * 9 + x * x * 7 * k, -k * 38 + 2);
  }
  g.computeVertexNormals();
  return g;
}
interface Puff {
  power: Power;
  at: number;
  x: number;
  y: number;
  r: number;
}

export class TopView {
  private root = new THREE.Group();
  private lean = new THREE.Group();
  private spin = new THREE.Group();
  private jewel: THREE.Mesh;
  private ghost: THREE.Mesh;
  private petals: THREE.InstancedMesh;
  private rings: Hoops;
  private tray: Tray;
  private lx = new Soft(150, 13);
  private ly = new Soft(150, 13);
  private squash = new Soft(420, 15);
  private open = new Soft(300, 19);
  private sx = 0;
  private sy = 1;
  private vx = 0;
  private vy = 0;
  private ax = 0;
  private ay = 0;
  private downFor = 0;
  private gait = 0;
  private high = 0;
  private breath = 1;
  private fieldTurn = 0;
  private pop = 0;
  private queue: { a: number; r: number; s: number }[] = [0, 1, 2].map(() => ({ a: 0, r: 40, s: 0 }));
  private ghosts: { x: number; y: number; h: number; k: number }[] = [];
  private ghostWait = 0;
  private struck = -9;
  private time = 0;
  private fresh = true;
  private puffs: Puff[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private t = new THREE.Matrix4();
  private c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    this.tray = trayOf(scene);
    this.rings = new Hoops(scene, 24, { feel: 'rubber' }, false, 40);
    solid(
      lathe(
        [
          [0, 0],
          [1.6, 0.6],
          [2.6, 3],
          [4.5, 9],
          [9, 14],
          [19, 18],
          [26, 21],
          [27, 24],
          [24.5, 27.4],
          [19, 27.8],
          [14, 28.6],
          [10, 31],
          [6.4, 33],
          [5.4, 37],
          [5.6, 42],
          [8, 44.2],
          [8.6, 46.4],
          [7, 48.4],
          [0, 49],
        ],
        108,
      ),
      shaped(steel(0.12), FLUTED),
      this.spin,
    );
    const tyre = new THREE.TorusGeometry(28, 6.2, 18, 72)
      .rotateX(Math.PI / 2)
      .scale(1, 1.05, 1)
      .translate(0, 23.5, 0);
    const gasket = new THREE.TorusGeometry(33.6, 4.7, 12, 72).rotateX(Math.PI / 2).translate(0, 18.6, 0);
    const collar = new THREE.TorusGeometry(11, 2.9, 12, 48).rotateX(Math.PI / 2).translate(0, 31.4, 0);
    const cuff = new THREE.TorusGeometry(6.4, 1.7, 10, 32).rotateX(Math.PI / 2).translate(0, 41.4, 0);
    solid(
      merge([
        plain(tyre, ROLE.ivory, 1),
        plain(gasket, INK, 0),
        plain(collar, ROLE.mint, 2),
        plain(cuff, ROLE.ivory, 0),
      ]),
      shaped(matte({ color: '#ffffff', feel: 'rubber', scale: 0.7, glow: '#ffd7b8' }), TYRE),
      this.spin,
    );
    this.jewel = solid(
      new THREE.IcosahedronGeometry(5.2, 0).scale(1, 0.9, 1).translate(0, 50, 0),
      new THREE.MeshPhysicalMaterial({
        color: '#0a7a5e',
        emissive: ROLE.mint,
        emissiveIntensity: 0.5,
        roughness: 0.08,
        clearcoat: 1,
        flatShading: true,
        envMapIntensity: 1.6,
      }),
      this.spin,
    );
    this.lean.add(this.spin);
    this.root.add(this.lean);
    this.root.matrixAutoUpdate = false;
    scene.add(this.root);
    // Behind something? Then a mint ring shows through it. Depth is judged some way in front, so you never cover yourself.
    this.ghost = new THREE.Mesh(
      new THREE.TorusGeometry(29, 4.2, 8, 56).rotateX(Math.PI / 2).translate(0, 23, 0),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthFunc: THREE.GreaterDepth,
        uniforms: { c: { value: new THREE.Color('#b8ffe9') } },
        vertexShader:
          'void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;vec4 q=projectionMatrix*(m+vec4(0.,0.,74.,0.));gl_Position.z=q.z/q.w*gl_Position.w;}',
        fragmentShader: 'uniform vec3 c;void main(){gl_FragColor=vec4(c,.85);}',
      }),
    );
    this.ghost.renderOrder = 20;
    this.lean.add(this.ghost);
    this.petals = new THREE.InstancedMesh(
      petal(),
      matte({ color: '#ffffff', feel: 'rubber', scale: 0.6, glow: '#d6fff2' }),
      PETALS,
    );
    this.petals.castShadow = this.petals.receiveShadow = true;
    this.petals.frustumCulled = false;
    this.petals.setColorAt(0, MINT);
    scene.add(this.petals);
  }
  reset(w: World): void {
    this.vx = w.top.vx;
    this.vy = w.top.vy;
    this.ghosts.length = 0;
    this.puffs.length = 0;
    this.downFor = 0;
    this.high = 0;
    this.time = w.time;
    this.fresh = true;
  }
  private hit(nx: number, ny: number, speed: number): void {
    const l = Math.hypot(nx, ny);
    if (l > 0.01) {
      this.sx = nx / l;
      this.sy = ny / l;
    }
    this.squash.kick(clamp(speed / 60, 2, 9));
  }

  update(f: Frame, events: readonly GameEvent[]): void {
    const { world: w } = f;
    const s = w.top;
    const skip = w.time - this.time;
    this.time = w.time;
    const dt = skip > 0.25 || this.fresh ? 2 : Math.min(0.05, f.dt);
    this.fresh = false;
    const calm = f.calm;
    for (const e of events) {
      if (e.type === 'part' || e.type === 'bump') {
        if (Math.hypot(e.x - s.x, e.y - s.y) < 130) this.hit(e.nx, e.ny, e.speed);
      } else if (e.type === 'latch') this.hit(0, 1, 200);
      else if (e.type === 'hit') {
        this.struck = f.time;
        const d = Math.hypot(s.vx, s.vy) || 1;
        this.hit(s.vx / d, s.vy / d, 500);
      } else if (e.type === 'surge') {
        this.squash.kick(-6);
        this.sx = Math.sin(e.angle);
        this.sy = -Math.cos(e.angle);
      } else if (e.type === 'catch') this.pop = 1;
      else if (e.type === 'throw') {
        this.squash.kick(3.4);
        this.sx = Math.sin(e.angle);
        this.sy = -Math.cos(e.angle);
        this.queue.push(this.queue.shift()!);
        this.queue[2]!.s = 0;
      } else if (e.type === 'wear') this.puffs.push({ power: e.power, at: f.time, x: e.x, y: e.y, r: 120 });
      else if (e.type === 'clear-glass') {
        for (const p of this.puffs) if (p.power === 'burst') p.r = e.r;
      } else if (e.type === 'reset') {
        this.ghosts.length = 0;
        this.squash.kick(8);
      }
    }
    this.pop = Math.max(0, this.pop - dt * 4);
    // Lean into every change of speed; let the pull of the turn carry the head over.
    if (dt > 0) {
      const k = follow(14, dt);
      this.ax += (clamp((s.vx - this.vx) / dt, -2600, 2600) - this.ax) * k;
      this.ay += (clamp((s.vy - this.vy) / dt, -2600, 2600) - this.ay) * k;
      this.vx = s.vx;
      this.vy = s.vy;
    }
    const down = s.mode === 'down' || w.phase === 'down';
    this.downFor = down ? this.downFor + dt : Math.max(0, Math.min(1, this.downFor) - dt * 2.5);
    const fall = ease(this.downFor / 0.7);
    const spin = down ? s.spin * (1 - fall) : s.spin;
    const wob = down ? 1 : Math.max(s.wobble, clamp((0.3 - spin) / 0.3, 0, 1) * 0.55);
    this.gait += dt * (down ? 11 - 6 * fall : 6.5 + spin * 5);
    const sway = 0.035 + wob * 0.34;
    const roll = fall * 0.57;
    let tx = this.ax * 0.00021 + s.vx * 0.00034;
    let ty = this.ay * 0.00021 + s.vy * 0.00034;
    const tl = Math.hypot(tx, ty);
    if (tl > 0.5) {
      tx *= 0.5 / tl;
      ty *= 0.5 / tl;
    }
    const lx =
      this.lx.to(tx, dt) * (1 - fall) +
      Math.sin(this.gait) * (calm ? Math.min(0.12, sway) : sway) * (1 - fall) +
      Math.sin(this.gait * 0.6) * roll;
    const ly =
      this.ly.to(ty, dt) * (1 - fall) +
      Math.cos(this.gait) * (calm ? Math.min(0.12, sway) : sway) * (1 - fall) +
      Math.cos(this.gait * 0.6) * roll;
    const tilt = Math.hypot(lx, ly);
    if (tilt > 1e-4)
      this.lean.quaternion.setFromAxisAngle(this.v.set(ly / tilt, 0, -lx / tilt), Math.min(1.35, tilt));
    else this.lean.quaternion.identity();
    this.spin.rotation.y = -mod(s.totalTurn, 1) * TAU;
    const blur = ease((spin - 0.28) / 0.45);
    uBlur.value = blur;
    uFacet.value = 1 - 0.95 * blur;
    uSing.value += (Number(s.spin >= 0.8 && !down) - uSing.value) * follow(8, dt);
    const since = f.time - this.struck;
    uHurt.value = down ? 0 : 1 - ease((since - 0.2) / 0.3);
    const blink = s.safeFor > 0 && since > 0.45 && since < 1.4 && !calm && !down && mod(since * 7, 1) < 0.3;
    this.spin.visible = !blink;
    (this.jewel.material as THREE.MeshPhysicalMaterial).emissiveIntensity =
      0.06 + spin * spin * 1.5 + uSing.value * 0.6;
    const g = f.ground(s.x, s.y);
    let on = s.mode === 'rail' ? 13 : 1.5;
    if (s.mode === 'held') for (const k of w.holds) if (k.memory.grip) on = 44;
    this.high += (on - this.high) * follow(16, dt);
    const h = g + this.high;
    // Squash along the line of the blow, bulge across it.
    const q = clamp(this.squash.to(0, dt), -0.45, 0.5) * (calm ? 0.5 : 1);
    const a = Math.atan2(this.sx, this.sy);
    this.m.makeRotationY(a);
    this.t.makeScale((1 + q * 0.55) * K, (1 + q * 0.35) * K, (1 - q * 0.8) * K);
    this.m.multiply(this.t);
    this.t.makeRotationY(-a);
    this.m.multiply(this.t);
    this.root.matrix.copy(this.m).setPosition(s.x, h, s.y);
    this.root.matrixWorldNeedsUpdate = true;
    this.field(f, s, h, dt, down);
    this.carry(f, s, h, dt);
    this.worn(f, s, h);
    // A surge leaves rings of itself behind.
    this.ghostWait -= dt;
    const quick = s.surgeLeft > 0 || s.worn?.power === 'bore';
    if (quick && this.ghostWait <= 0) {
      this.ghosts.push({ x: s.x, y: s.y, h: h + 23, k: 1 });
      this.ghostWait = 0.035;
      if (this.ghosts.length > (calm ? 3 : 9)) this.ghosts.shift();
    }
    this.rings.begin();
    for (const o of this.ghosts) {
      o.k -= dt * 3.6;
      if (o.k > 0)
        this.rings.add(
          this.m.makeTranslation(o.x, o.h - (1 - o.k) * 8, o.y),
          8 + 21 * o.k,
          0.5 + 3.4 * o.k,
          MINT,
          0.35 * o.k,
        );
    }
    while (this.ghosts.length && this.ghosts[0]!.k <= 0) this.ghosts.shift();
    for (let i = 0; i < 3; i++) {
      const k = this.queue[i]!;
      if (s.held[i]?.hot && k.s > 0.3) {
        this.m.compose(
          this.v.set(s.x + Math.sin(k.a) * k.r, h + 31, s.y - Math.cos(k.a) * k.r),
          this.q.setFromEuler(
            this.e.set(0.35 * Math.sin(f.time * 5 + i), 0, 0.35 * Math.cos(f.time * 5 + i)),
          ),
          this.s.setScalar(1),
        );
        this.rings.add(this.m, 15.5 * k.s, 1.7, WHITE, 0.75);
      }
    }
    this.rings.end();
  }
  /** A flower of rubber under the tyre. Open, it is as wide as what it can catch; each petal is a twelfth of your breath. */
  private field(f: Frame, s: Top, h: number, dt: number, down: boolean): void {
    const o = this.open.to(s.fieldUp ? 1 : 0, dt);
    this.breath += (s.breath - this.breath) * follow(20, dt);
    this.fieldTurn -= dt * (s.fieldUp ? 1.1 : 3.4) * (0.3 + s.spin);
    const live = this.breath * PETALS;
    const show = !down;
    this.petals.visible = show;
    if (!show) return;
    const reach = (LOOKS.field - 20) / 38;
    for (let i = 0; i < PETALS; i++) {
      const full = clamp(live - i, 0, 1);
      const a = (i / PETALS) * TAU;
      const breathe = f.calm ? 0 : Math.sin(f.time * 9 + i * 1.7) * 0.03 * o;
      const fold =
        -0.95 + 1.02 * clamp(o, -0.1, 1.25) - (1 - full) * 0.42 * o + breathe - this.pop * 0.34 * o;
      const size = 0.36 + (reach - 0.36) * clamp(o, 0, 1.2);
      this.m.makeRotationY(this.fieldTurn + a);
      this.t.makeTranslation(0, 0, -21 + 4 * (1 - o));
      this.m.multiply(this.t);
      this.t.makeRotationX(fold);
      this.m.multiply(this.t);
      this.t.makeScale(0.5 + 0.62 * o, 1, size);
      this.m.multiply(this.t);
      this.t
        .makeTranslation(s.x, h + 13, s.y)
        .multiply(
          this.lean.matrix.makeRotationFromQuaternion(this.q.copy(this.lean.quaternion).slerp(ID, 0.55)),
        );
      this.m.premultiply(this.t);
      this.petals.setMatrixAt(i, this.m);
      this.petals.setColorAt(
        i,
        this.c
          .copy(DULL)
          .lerp(MINT, full)
          .lerp(IVORY, this.pop * 0.8),
      );
    }
    this.petals.instanceMatrix.needsUpdate = true;
    this.petals.instanceColor!.needsUpdate = true;
  }
  /** What you carry sits round you in throwing order: the next one is in front, where it will go. */
  private carry(f: Frame, s: Top, h: number, dt: number): void {
    for (let i = 0; i < 3; i++) {
      const k = this.queue[i]!;
      const held = s.held[i];
      const away = s.facing + [0, 1.05, 1.95][i]!;
      k.a += shortestTurn(k.a, away) * follow(15, dt);
      k.s += ((held ? [1, 0.8, 0.66][i]! : 0) - k.s) * follow(held ? 13 : 26, dt);
      k.r += ((s.fieldUp ? 52 : 41) - (i ? 3 : 0) - k.r) * follow(12, dt);
      if (!held || k.s < 0.03) continue;
      const bob = f.calm ? 0 : Math.sin(f.time * 4 + i * 2) * 2;
      this.e.set(
        held.power === 'bore' ? 0 : 0.5,
        held.power === 'bore' ? -k.a : f.time * (held.hot ? 5 : 1.6) + i,
        held.power === 'bore' ? f.time * 3 : 0,
        'YXZ',
      );
      this.m.compose(
        this.v.set(s.x + Math.sin(k.a) * k.r, h + 31 + bob, s.y - Math.cos(k.a) * k.r),
        this.q.setFromEuler(this.e),
        this.s.setScalar(13 * k.s * (1 + this.pop * 0.35)),
      );
      this.tray.add(held.power, this.m, held.hot ? 0.9 : 0.35);
    }
  }
  private worn(f: Frame, s: Top, h: number): void {
    const p = s.worn;
    const T = this.tray;
    if (p?.power === 'push')
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + f.time * 0.9;
        const low = p.left < 3 ? 0.5 + 0.5 * Math.sin(p.left * 14) : 1;
        this.m.compose(
          this.v.set(s.x + Math.sin(a) * 41, h + 22, s.y - Math.cos(a) * 41),
          this.q.setFromEuler(this.e.set(-0.25, -a, 0, 'YXZ')),
          this.s.set(17, 13, 4.6),
        );
        T.add('push', this.m, 0.18 + 0.4 * low);
      }
    if (p?.power === 'split')
      for (const b of bladesOf(f.world)) {
        this.m.compose(
          this.v.set(b.x, h + 20, b.y),
          this.q.setFromEuler(this.e.set(0, -f.time * 16, 0)),
          this.s.set(16, 5, 16),
        );
        T.add('split', this.m, 0.7);
      }
    if (p?.power === 'bore') {
      const a = Math.atan2(s.vx, -s.vy);
      for (let i = 0; i < 5; i++) {
        const b = f.time * 14 + (i / 5) * TAU;
        const sx = Math.cos(b) * 19;
        this.m.compose(
          this.v.set(
            s.x + Math.sin(a) * 34 + Math.cos(a) * sx,
            h + 22 + Math.sin(b) * 19,
            s.y - Math.cos(a) * 34 + Math.sin(a) * sx,
          ),
          this.q.setFromEuler(this.e.set(0, -a, 0)),
          this.s.set(12, 12, 24),
        );
        T.add('bore', this.m, 0.8);
      }
    }
    for (const o of this.puffs) {
      const k = (f.time - o.at) / 0.5;
      if (k > 1) continue;
      if (o.power === 'burst')
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU;
          const r = 26 + (o.r - 26) * (1 - (1 - k) ** 3);
          this.m.compose(
            this.v.set(o.x + Math.sin(a) * r, h + 14 + Math.sin(k * Math.PI) * 26, o.y - Math.cos(a) * r),
            this.q.setFromEuler(this.e.set(k * 9, i, k * 7)),
            this.s.setScalar(17 * Math.sin(Math.min(1, k * 1.15) * Math.PI) + 0.01),
          );
          T.add('burst', this.m, 0.9 * (1 - k));
        }
      if (o.power === 'mend')
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + k * 5;
          const r = 74 * (1 - ease(k));
          this.m.compose(
            this.v.set(s.x + Math.sin(a) * r, h + 20 + 40 * Math.sin(k * Math.PI), s.y - Math.cos(a) * r),
            this.q.setFromEuler(this.e.set(0.6, a, 0)),
            this.s.setScalar(11 * spring(k * 2) * (1 - k * k) + 0.01),
          );
          T.add('mend', this.m, 0.7);
        }
    }
    while (this.puffs.length && f.time - this.puffs[0]!.at > 0.5) this.puffs.shift();
  }
}
const ID = new THREE.Quaternion();
