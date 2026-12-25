// What bursts, splashes, and roars: porcelain shards with ring momentum, paint crowns, chain escalation, and a roaring blast beam.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { GameEvent } from '../model/index.ts';
import { TINTS } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { MINT, TIME, TINT_COLORS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

const PIECES = 700;
const RINGS = 16;

const CROWN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Splash crown of paint + glossy glaze ripple instead of a flat see-through ring. */
const CROWN_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform float uAge;
uniform float uSeed;

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float ang = atan(vUv.y, vUv.x);
  // Organic paint crown scallops + secondary trailing ripple.
  float teeth = 0.055 * sin(ang * 11.0 + uSeed) + 0.032 * cos(ang * 19.0 - uSeed * 1.7);
  float front = 0.88 + teeth;
  float crown = smoothstep(front - 0.16, front - 0.02, r) * (1.0 - smoothstep(front - 0.01, front + 0.04, r));
  float ripple = smoothstep(0.56, 0.64, r) * (1.0 - smoothstep(0.65, 0.72, r)) * 0.48;
  float droplets = smoothstep(0.92, 0.99, sin(ang * 23.0 + uSeed * 3.0) * 0.5 + 0.5) * smoothstep(front - 0.06, front + 0.02, r) * (1.0 - smoothstep(front + 0.02, front + 0.07, r));

  float fade = (1.0 - uAge) * (1.0 - uAge * 0.45);
  float alpha = clamp((crown * 0.88 + ripple + droplets * 0.75) * fade, 0.0, 0.92);
  if (alpha < 0.01) discard;

  // Glossy bright highlight along the leading splash rim.
  vec3 highlight = mix(uColor, vec3(1.0, 0.98, 0.94), smoothstep(front - 0.05, front, r) * 0.45);
  gl_FragColor = vec4(highlight, alpha);
  #include <colorspace_fragment>
}`;

const BEAM_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Terrifying, roaring multi-layered blast beam: blazing golden-white core, crimson shockwave edges, surging plasma rings. */
const BEAM_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform float uCalm;

void main() {
  float across = abs(vUv.y - 0.5) * 2.0; // 0 center, 1 outer edge
  float along = vUv.x; // 0 at mouth, 1 far end
  float flow = along * 14.0 - uTime * mix(22.0, 7.0, uCalm);
  float wave = 0.5 + 0.5 * sin(flow + sin(across * 9.0 + uTime * 8.0) * 1.4);
  float crackle = 0.5 + 0.5 * sin(along * 34.0 - uTime * 36.0 + across * 12.0);

  // Blazing core, fiery tangerine mid-band, deep crimson roaring edge.
  float core = 1.0 - smoothstep(0.0, 0.34 + 0.06 * wave, across);
  float mid = 1.0 - smoothstep(0.22, 0.72 + 0.08 * crackle, across);
  float edge = 1.0 - smoothstep(0.68, 1.0, across);

  // Muzzle flare near the Still's mouth.
  float muzzle = exp(-along * 7.5) * (1.0 - across * 0.6);

  vec3 col = mix(vec3(1.0, 0.08, 0.22), vec3(1.0, 0.48, 0.12), mid);
  col = mix(col, vec3(1.0, 0.97, 0.88), clamp(core + muzzle * 0.85, 0.0, 1.0));
  // Boost core above 1.3 so FinalLens catches a dramatic fiery bloom halo!
  col *= 1.0 + (core * 0.85 + muzzle * 0.9 + wave * 0.22);

  float endFade = smoothstep(1.0, 0.86, along) * smoothstep(0.0, 0.03, along);
  float alpha = clamp((edge * 0.92 + muzzle * 0.4) * endFade * uFade, 0.0, 1.0);
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

interface Piece {
  at: THREE.Vector3;
  speed: THREE.Vector3;
  turn: THREE.Vector3;
  scale: THREE.Vector3;
  left: number;
  maxLeft: number;
}
interface Wave {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  age: number;
  lasts: number;
  size: number;
}

export class Effects implements Part {
  private readonly pieces: Piece[] = [];
  private readonly rubble: THREE.InstancedMesh;
  private readonly waves: Wave[] = [];
  private readonly beam: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly place = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scaleVec = new THREE.Vector3();
  private next = 0;
  private chain = 0;
  private chainTimer = 0;

  constructor(scene: THREE.Scene) {
    // Angular porcelain shard geometry (chipped ceramic fragment rather than round balls).
    const shardGeo = new THREE.DodecahedronGeometry(1, 0);
    shardGeo.scale(1.35, 0.55, 0.95);
    this.rubble = new THREE.InstancedMesh(shardGeo, porcelain('#fff'), PIECES);
    this.rubble.castShadow = true;
    this.rubble.frustumCulled = false;
    for (let i = 0; i < PIECES; i++) {
      this.rubble.setColorAt(i, new THREE.Color('#fff'));
      this.pieces.push({
        at: new THREE.Vector3(),
        speed: new THREE.Vector3(),
        turn: new THREE.Vector3(),
        scale: new THREE.Vector3(1, 1, 1),
        left: 0,
        maxLeft: 1,
      });
    }

    const waveGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    for (let i = 0; i < RINGS; i++) {
      const material = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uColor: { value: new THREE.Color('#fff') },
          uAge: { value: 1 },
          uSeed: { value: i * 2.17 },
        },
        vertexShader: CROWN_VERTEX,
        fragmentShader: CROWN_FRAGMENT,
      });
      const mesh = new THREE.Mesh(waveGeo, material);
      mesh.visible = false;
      scene.add(mesh);
      this.waves.push({ mesh, age: 1, lasts: 1, size: 1 });
    }

    const strip = new THREE.PlaneGeometry(1200, BOSS.blastHalf * 2.15)
      .rotateX(-Math.PI / 2)
      .translate(600, 0, 0);
    this.beam = new THREE.Mesh(
      strip,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: TIME,
          uFade: { value: 0 },
          uCalm: { value: 0 },
        },
        vertexShader: BEAM_VERTEX,
        fragmentShader: BEAM_FRAGMENT,
      }),
    );
    this.beam.visible = false;
    scene.add(this.rubble, this.beam);
  }

  update(frame: Frame): void {
    this.chainTimer = Math.max(0, this.chainTimer - frame.dt);
    if (this.chainTimer <= 0) this.chain = 0;

    for (const event of frame.events) this.react(event, frame.world.boss.way, frame.calm);
    this.moveRubble(frame.dt);
    this.moveWaves(frame.dt);
    this.showBeam(frame);
  }

  private react(
    { type, x, y, size = 0.5, angle, tint: own }: GameEvent,
    ringWay: 1 | -1,
    calm: boolean,
  ): void {
    const scale = calm ? 0.5 : 1;
    const tint = own === undefined ? tintColor(x, y) : new THREE.Color(TINT_COLORS[TINTS[own]!]);

    // Escalate burst richness on a run of hits (no numbers in the air).
    if (type === 'arc-burst' || type === 'foe-burst' || type === 'boss-hit' || type === 'boss-wound') {
      this.chain = Math.min(8, this.chain + 1);
      this.chainTimer = 2.4;
    }
    const chainBoost = 1 + this.chain * 0.14;

    if (type === 'arc-burst')
      this.burst(x, y, Math.round(28 * scale * chainBoost), 12, tint, angle, ringWay * 180);
    else if (type === 'arc-shed') this.burst(x, y, Math.round(12 * scale), 15, tint, angle, ringWay * 220);
    else if (type === 'comet-burst') this.burst(x, y, Math.round(48 * scale), 10, tint);
    else if (type === 'comet-hit')
      this.burst(x, y, Math.round(6 * scale), 6, new THREE.Color(TINT_COLORS.violet));
    else if (type === 'boss-counter')
      this.burst(x, y, Math.round(64 * scale), 11, new THREE.Color('#ffd23e'));
    else if (type === 'arc-crack' || type === 'arc-hit')
      this.burst(x, y, Math.round(7 * scale), 5.5, tint, angle, ringWay * 90);
    else if (type === 'foe-burst') this.burst(x, y, Math.round(44 * scale * chainBoost), 9.5, tint);
    else if (type === 'foe-hit' || type === 'mote-burst') this.burst(x, y, Math.round(9 * scale), 5, tint);
    else if (type === 'boss-hit') this.burst(x, y, Math.round(8 * scale * chainBoost), 6.5, tint);
    else if (type === 'boss-wound' || type === 'boss-freed')
      this.burst(x, y, Math.round(95 * scale), 14, tint);
    else if (type === 'clash') this.burst(x, y, Math.round(12 * scale), 4.5, new THREE.Color('#ffd76a'));
    else if (type === 'shoot') this.burst(x, y, Math.round(3 * scale), 3.5, new THREE.Color(MINT), angle);
    else if (type === 'slingshot' || type === 'groove-in')
      this.burst(x, y, Math.round(8 * scale), 4.2, new THREE.Color(MINT), angle);

    if (type === 'bloom') this.wave(x, y, size, 0.72, tint);
    else if (type === 'boss-counter') this.wave(x, y, 420, 0.52, new THREE.Color('#ffd23e'));
    else if (type === 'ring-grow') this.wave(x, y, size + 90, 0.48, new THREE.Color('#ffae00'));
    else if (type === 'rings-turn') this.wave(x, y, 460, 0.45, new THREE.Color('#6fd400'));
    else if (type === 'hurt') this.wave(x, y, 155, 0.42, new THREE.Color('#ff3d3d'));
    else if (type === 'throw' || type === 'slingshot') this.wave(x, y, 125, 0.36, new THREE.Color(MINT));
    else if (type === 'foe-warn') this.wave(x, y, 170, 0.5, new THREE.Color('#ff8a2a'));
  }

  private burst(
    x: number,
    y: number,
    count: number,
    size: number,
    color: THREE.Color,
    away?: number,
    tangentSpeed = 0,
  ): void {
    const tangX = away === undefined ? 0 : -Math.sin(away) * tangentSpeed;
    const tangZ = away === undefined ? 0 : Math.cos(away) * tangentSpeed;
    for (let i = 0; i < count; i++) {
      const index = this.next;
      this.next = (this.next + 1) % PIECES;
      const piece = this.pieces[index]!;
      const angle = away === undefined ? Math.random() * 6.28 : away + (Math.random() - 0.5) * 2.2;
      const speed = 90 + Math.random() * 380;
      const isBig = i < Math.max(2, count * 0.18);
      const sz = size * (isBig ? 0.95 + Math.random() * 0.6 : 0.28 + Math.random() * 0.55);

      piece.at.set(x + (Math.random() - 0.5) * 44, 14 + Math.random() * 30, y + (Math.random() - 0.5) * 44);
      piece.speed.set(
        Math.cos(angle) * speed + tangX,
        170 + Math.random() * 380,
        Math.sin(angle) * speed + tangZ,
      );
      piece.turn.set(4 + Math.random() * 7, 4 + Math.random() * 7, Math.random() * 6);
      piece.scale.set(sz * (0.8 + Math.random() * 0.6), sz * (0.6 + Math.random() * 0.5), sz);
      piece.maxLeft = 1.6 + Math.random() * 1.5;
      piece.left = piece.maxLeft;
      // White porcelain outside, blazing colour inside.
      this.rubble.setColorAt(index, Math.random() < 0.42 ? new THREE.Color('#fff8f0') : color);
    }
    this.rubble.instanceColor!.needsUpdate = true;
  }

  private moveRubble(dt: number): void {
    const { place, quat, euler, scaleVec } = this;
    for (let i = 0; i < this.pieces.length; i++) {
      const piece = this.pieces[i]!;
      piece.left -= dt;
      const shrink = piece.left > 0 ? clamp(piece.left * 3.2, 0, 1) : 0;
      if (shrink > 0) {
        piece.speed.y -= 1350 * dt;
        piece.at.addScaledVector(piece.speed, dt);
        const floorY = piece.scale.y * 0.55;
        if (piece.at.y < floorY) {
          piece.at.y = floorY;
          piece.speed.set(piece.speed.x * 0.62, Math.abs(piece.speed.y) * 0.36, piece.speed.z * 0.62);
        }
        euler.set(piece.turn.x * piece.left, piece.turn.y * piece.left, piece.turn.z);
        quat.setFromEuler(euler);
        scaleVec.copy(piece.scale).multiplyScalar(shrink);
        place.compose(piece.at, quat, scaleVec);
      } else {
        place.makeScale(0, 0, 0);
      }
      this.rubble.setMatrixAt(i, place);
    }
    this.rubble.instanceMatrix.needsUpdate = true;
  }

  private wave(x: number, y: number, size: number, lasts: number, color: THREE.Color): void {
    const wave = this.waves.reduce((oldest, each) =>
      each.age / each.lasts > oldest.age / oldest.lasts ? each : oldest,
    );
    Object.assign(wave, { age: 0, lasts, size });
    wave.mesh.position.set(x, 8, y);
    wave.mesh.material.uniforms.uColor!.value.copy(color);
  }

  private moveWaves(dt: number): void {
    for (const wave of this.waves) {
      wave.age += dt;
      const t = wave.age / wave.lasts;
      wave.mesh.visible = t < 1;
      if (!wave.mesh.visible) continue;
      const spread = wave.size * (1 - (1 - t) ** 3) + 6;
      wave.mesh.scale.setScalar(spread);
      wave.mesh.material.uniforms.uAge!.value = t;
    }
  }

  /** The big one: roaring crimson-gold-white beam with muzzle flare and bloom core. */
  private showBeam({ world: { boss }, time, calm }: Frame): void {
    this.beam.visible = boss.mood === 'blasting';
    if (!this.beam.visible) return;
    this.beam.position.set(boss.x, 34, boss.y);
    this.beam.rotation.y = -boss.gaze;
    const flicker = calm ? 0 : 0.07 * Math.sin(time * 58);
    this.beam.scale.set(Math.min(1, 0.25 + boss.since * 6), 1, 1 + flicker);
    this.beam.material.uniforms.uFade!.value = clamp((BOSS.blastFor - boss.since) * 7, 0, 1);
    this.beam.material.uniforms.uCalm!.value = calm ? 1 : 0;
  }
}
