// What bursts, splashes, and roars: thick glazed porcelain shards with bright raw bisque edges,
// paint-crown ripples, chain escalation, and a magnificent roaring blast beam pouring light and stolen colour.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { GameEvent } from '../model/index.ts';
import { TINTS, tintAt } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { MINT, TIME, TINT_COLORS, awake } from './materials.ts';
import type { Frame, Part } from './part.ts';

const PIECES = 700;
const RINGS = 16;

/** Pick a pure, clean glaze pigment at (x, y) — never a muddy RGB blend across the gold/green border. */
function pureGlazeAt(x: number, y: number): THREE.Color {
  const raw = tintAt(x, y);
  const low = Math.floor(raw);
  const high = Math.min(TINTS.length - 1, low + 1);
  const pick = Math.random() < raw - low ? high : low;
  return new THREE.Color(TINT_COLORS[TINTS[pick]!]);
}

/** Thick curved porcelain shard geometry: jagged broken ceramic wedge with a glazed outer face and raw broken edges. */
function shardGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-1.1, -0.55);
  shape.lineTo(0.25, -0.95);
  shape.lineTo(1.25, -0.2);
  shape.lineTo(0.85, 0.78);
  shape.lineTo(-0.35, 0.92);
  shape.lineTo(-1.05, 0.3);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelSize: 0.08,
    bevelThickness: 0.08,
    bevelSegments: 2,
  });
  geo.center();
  geo.rotateX(Math.PI / 2);

  // Subtle ceramic curvature so it reads like a real broken piece of a ring or vessel.
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setY(i, y - (x * x + z * z) * 0.08);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Glazed outer face (clean bright instance colour) with fresh, bright, rough raw bisque along the broken side edges. */
function shardMaterial(): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'white-porcelain-shard',
    vertex: {
      after: {
        common: 'varying vec3 vShardNorm;',
        begin_vertex: 'vShardNorm = normalize(normal);',
      },
    },
    fragment: {
      after: {
        common: 'varying vec3 vShardNorm;',
        roughnessmap_fragment: `
  // Top/bottom faces carry the wet glazed colour; broken vertical side walls show fresh bright raw bisque.
  float rawEdge = 1.0 - smoothstep(0.32, 0.68, abs(vShardNorm.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.99, 0.97, 0.92), rawEdge * 0.88);
  roughnessFactor = mix(roughnessFactor, 0.86, rawEdge * 0.9);`,
        lights_fragment_end: `
  // Keep shadowed glazed faces luminous and clean so gold and green shards never turn muddy brown or olive.
  float glazeFace = smoothstep(0.32, 0.68, abs(vShardNorm.y));
  reflectedLight.indirectDiffuse += diffuseColor.rgb * glazeFace * 0.34;`,
      },
    },
  });
}

const CROWN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** Rolling liquid glaze wave for colour blooms (with gleaming crest, iridescent rim, trailing wake ripples) and crisp splash crowns for impacts. */
const CROWN_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uColor;
uniform float uAge;
uniform float uSeed;
uniform float uIsBloom;

void main() {
  float r = length(vUv);
  if (r > 1.0) discard;
  float ang = atan(vUv.y, vUv.x);

  if (uIsBloom > 0.5) {
    // Organic rolling glaze wave front sweeping outward over the porcelain, with grass & flowers waking in its wake.
    float swell =
      0.045 * sin(ang * 7.0 + uSeed + uAge * 4.0) +
      0.028 * cos(ang * 13.0 - uSeed * 1.6 - uAge * 6.0) +
      0.016 * sin(ang * 21.0 + uSeed * 2.3);
    float front = 0.86 + swell;

    // Thick gleaming liquid wave crest + crisp leading lip that reads vividly on white porcelain.
    float crest = smoothstep(front - 0.14, front - 0.015, r) * (1.0 - smoothstep(front - 0.005, front + 0.045, r));
    float lip = smoothstep(front - 0.03, front + 0.005, r) * (1.0 - smoothstep(front + 0.005, front + 0.032, r));
    // Soft glowing wake behind the crest where grass and poppies pop open.
    float wake = smoothstep(front - 0.42, front - 0.08, r) * (1.0 - smoothstep(front - 0.04, front + 0.01, r)) * 0.42;
    float ripple1 = smoothstep(front - 0.24, front - 0.19, r) * (1.0 - smoothstep(front - 0.18, front - 0.13, r)) * 0.46;
    float ripple2 = smoothstep(front - 0.38, front - 0.34, r) * (1.0 - smoothstep(front - 0.33, front - 0.29, r)) * 0.26;
    // Sparkling spray beads leaping ahead of the rolling wave.
    float spray = smoothstep(0.88, 0.98, sin(ang * 29.0 + uSeed * 4.1) * 0.5 + 0.5)
      * smoothstep(front + 0.01, front + 0.04, r) * (1.0 - smoothstep(front + 0.04, front + 0.09, r)) * 0.85;

    float fade = smoothstep(0.0, 0.08, uAge) * (1.0 - uAge) * (1.0 - uAge * 0.3);
    float alpha = clamp((crest * 0.92 + wake + ripple1 + ripple2 + spray) * fade, 0.0, 0.94);
    if (alpha < 0.01) discard;

    // Luminous sunlit foam crest with a warm golden-white highlight and saturated colour body.
    vec3 col = mix(uColor * 1.08, vec3(1.0, 0.98, 0.9), clamp(lip * 0.78 + crest * 0.32, 0.0, 0.85));
    col = mix(col, uColor * 0.65, smoothstep(front + 0.015, front + 0.042, r) * 0.45);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
    return;
  }

  float teeth = 0.055 * sin(ang * 11.0 + uSeed) + 0.032 * cos(ang * 19.0 - uSeed * 1.7);
  float front = 0.88 + teeth;
  float crown = smoothstep(front - 0.16, front - 0.02, r) * (1.0 - smoothstep(front - 0.01, front + 0.04, r));
  float ripple = smoothstep(0.56, 0.64, r) * (1.0 - smoothstep(0.65, 0.72, r)) * 0.48;
  float droplets = smoothstep(0.92, 0.99, sin(ang * 23.0 + uSeed * 3.0) * 0.5 + 0.5) * smoothstep(front - 0.06, front + 0.02, r) * (1.0 - smoothstep(front + 0.02, front + 0.07, r));

  float fade = (1.0 - uAge) * (1.0 - uAge * 0.45);
  float alpha = clamp((crown * 0.88 + ripple + droplets * 0.75) * fade, 0.0, 0.92);
  if (alpha < 0.01) discard;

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

/** Magnificent roaring blast beam: deep warning-red torn outer jacket, stolen royal blue & violet pouring inside, white-hot core. */
const BEAM_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uFade;
uniform float uCalm;

void main() {
  float across = abs(vUv.y - 0.5) * 2.0; // 0 center, 1 outer edge
  float along = vUv.x; // 0 at mouth, 1 far end
  float speed = mix(24.0, 7.0, uCalm);
  float flow = along * 15.0 - uTime * speed;

  // Torn, roaring plasma edge distortion so the beam never looks like a straight strip.
  float tear =
    0.12 * sin(along * 26.0 - uTime * speed * 1.3 + vUv.y * 9.0) +
    0.065 * cos(along * 47.0 - uTime * speed * 1.9 - vUv.y * 14.0);
  float tornAcross = across + tear * smoothstep(0.15, 0.85, across);

  float wave = 0.5 + 0.5 * sin(flow + sin(across * 9.0 + uTime * 8.0) * 1.5);
  float core = 1.0 - smoothstep(0.0, 0.23 + 0.05 * wave, tornAcross);
  float innerBand = (1.0 - smoothstep(0.18, 0.62, tornAcross)) * smoothstep(0.08, 0.24, tornAcross);
  float edge = 1.0 - smoothstep(0.62, 0.97, tornAcross);

  // Outside: deep warning crimson-red matching the blast warning (#ff1533), never orange or pastel pink.
  vec3 outerRed = mix(vec3(0.95, 0.025, 0.11), vec3(0.58, 0.008, 0.07), smoothstep(0.58, 0.94, tornAcross));

  // Inside: vivid stolen royal blue and electric violet ribbons surging outward from Still's mouth.
  float swirlA = 0.5 + 0.5 * sin(along * 19.0 - uTime * speed * 0.9 + vUv.y * 15.0);
  float swirlB = 0.5 + 0.5 * cos(along * 29.0 - uTime * speed * 1.35 - vUv.y * 11.0);
  vec3 stolenCore = mix(vec3(0.04, 0.36, 1.0), vec3(0.46, 0.07, 1.0), swirlA);
  stolenCore = mix(stolenCore, vec3(0.12, 0.62, 1.0), swirlB * 0.42);

  float muzzle = exp(-along * 6.5) * (1.0 - across * 0.55);
  vec3 col = mix(outerRed, stolenCore, clamp(innerBand * 1.25, 0.0, 1.0));
  col = mix(col, vec3(1.0, 0.98, 1.0), clamp(core + muzzle * 0.88, 0.0, 1.0));
  col *= 1.06 + (core * 0.85 + muzzle * 0.95 + wave * 0.22);

  float endFade = smoothstep(1.0, 0.84, along) * smoothstep(0.0, 0.025, along);
  float alpha = clamp((edge * 0.96 + muzzle * 0.45) * endFade * uFade, 0.0, 1.0);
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
  heavy: boolean;
}
interface Wave {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  age: number;
  lasts: number;
  size: number;
  isBloom: boolean;
}

export class Effects implements Part {
  private readonly pieces: Piece[] = [];
  private readonly rubble: THREE.InstancedMesh;
  private readonly waves: Wave[] = [];
  private readonly beamGroup = new THREE.Group();
  private readonly beamMat: THREE.ShaderMaterial;
  private readonly beamCore: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  private readonly place = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly scaleVec = new THREE.Vector3();
  private next = 0;
  private chain = 0;
  private chainTimer = 0;

  constructor(scene: THREE.Scene) {
    this.rubble = new THREE.InstancedMesh(shardGeometry(), shardMaterial(), PIECES);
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
        heavy: false,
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
          uIsBloom: { value: 0 },
        },
        vertexShader: CROWN_VERTEX,
        fragmentShader: CROWN_FRAGMENT,
      });
      const mesh = new THREE.Mesh(waveGeo, material);
      mesh.visible = false;
      scene.add(mesh);
      this.waves.push({ mesh, age: 1, lasts: 1, size: 1, isBloom: false });
    }

    // Layered 3D roaring blast beam: wide horizontal torrent + volumetric cylindrical core.
    this.beamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: TIME,
        uFade: { value: 0 },
        uCalm: { value: 0 },
      },
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
    });
    const strip = new THREE.PlaneGeometry(1200, BOSS.blastHalf * 2.3)
      .rotateX(-Math.PI / 2)
      .translate(600, 0, 0);
    const ribbon = new THREE.Mesh(strip, this.beamMat);

    const cyl = new THREE.CylinderGeometry(BOSS.blastHalf * 0.42, BOSS.blastHalf * 0.62, 1180, 16, 1, true)
      .rotateZ(-Math.PI / 2)
      .translate(590, 6, 0);
    this.beamCore = new THREE.Mesh(cyl, this.beamMat);

    this.beamGroup.add(ribbon, this.beamCore);
    this.beamGroup.visible = false;
    scene.add(this.rubble, this.beamGroup);
  }

  update(frame: Frame): void {
    this.chainTimer = Math.max(0, this.chainTimer - frame.dt);
    if (this.chainTimer <= 0) this.chain = 0;

    const { top } = frame.world;
    for (const event of frame.events) this.react(event, frame.world.boss.way, top, frame.calm);
    this.moveRubble(frame.dt, top.x, top.y);
    this.moveWaves(frame.dt);
    this.showBeam(frame);
  }

  private react(
    { type, x, y, size = 0.5, angle, tint: own }: GameEvent,
    ringWay: 1 | -1,
    top: { x: number; y: number },
    calm: boolean,
  ): void {
    const scale = calm ? 0.5 : 1;
    const tint = own === undefined ? pureGlazeAt(x, y) : new THREE.Color(TINT_COLORS[TINTS[own]!]);

    if (type === 'arc-burst' || type === 'foe-burst' || type === 'boss-hit' || type === 'boss-wound') {
      this.chain = Math.min(8, this.chain + 1);
      this.chainTimer = 2.4;
    }
    const chainBoost = 1 + this.chain * 0.14;
    const awayHero = Math.atan2(y - top.y, x - top.x);

    if (type === 'arc-burst')
      this.burst(x, y, Math.round(28 * scale * chainBoost), 13, tint, angle, ringWay * 180);
    else if (type === 'arc-shed') this.burst(x, y, Math.round(12 * scale), 16, tint, angle, ringWay * 220);
    else if (type === 'comet-burst') this.burst(x, y, Math.round(48 * scale), 11, tint);
    else if (type === 'comet-hit')
      this.burst(x, y, Math.round(6 * scale), 6.5, new THREE.Color(TINT_COLORS.violet));
    else if (type === 'boss-counter')
      this.burst(x, y, Math.round(64 * scale), 12, new THREE.Color('#ffd23e'));
    else if (type === 'arc-crack' || type === 'arc-hit')
      this.burst(x, y, Math.round(7 * scale), 6, tint, angle, ringWay * 90);
    else if (type === 'foe-burst')
      this.burst(x, y, Math.round(36 * scale * chainBoost), 9.5, tint, awayHero, 0, true);
    else if (type === 'foe-hit' || type === 'mote-burst')
      this.burst(x, y, Math.round(8 * scale), 5.2, tint, awayHero, 0, true);
    else if (type === 'boss-hit') this.burst(x, y, Math.round(8 * scale * chainBoost), 7, tint);
    else if (type === 'boss-wound' || type === 'boss-freed')
      this.burst(x, y, Math.round(95 * scale), 15, tint);
    else if (type === 'clash') this.burst(x, y, Math.round(12 * scale), 5, new THREE.Color('#ffd76a'));
    else if (type === 'shoot') this.burst(x, y, Math.round(3 * scale), 3.8, new THREE.Color(MINT), angle);
    else if (type === 'slingshot' || type === 'groove-in')
      this.burst(x, y, Math.round(8 * scale), 4.5, new THREE.Color(MINT), angle);

    if (type === 'bloom') this.wave(x, y, size * 1.15, 0.82, tint, true);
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
    lowAway = false,
  ): void {
    const tangX = away === undefined ? 0 : -Math.sin(away) * tangentSpeed;
    const tangZ = away === undefined ? 0 : Math.cos(away) * tangentSpeed;
    for (let i = 0; i < count; i++) {
      const index = this.next;
      this.next = (this.next + 1) % PIECES;
      const piece = this.pieces[index]!;
      const spread = lowAway ? 3.5 : 2.2;
      const angle = away === undefined ? Math.random() * 6.28 : away + (Math.random() - 0.5) * spread;
      const speed = lowAway ? 140 + Math.random() * 290 : 90 + Math.random() * 380;
      const isBig = i < (lowAway ? Math.max(2, Math.round(count * 0.14)) : Math.max(3, count * 0.22));
      const sz =
        size *
        (isBig
          ? lowAway
            ? 0.9 + Math.random() * 0.42
            : 1.05 + Math.random() * 0.65
          : 0.32 + Math.random() * 0.48);

      const spawnOut = lowAway ? 18 + Math.random() * 26 : 0;
      piece.at.set(
        x + Math.cos(angle) * spawnOut + (Math.random() - 0.5) * (lowAway ? 18 : 44),
        lowAway ? 7 + Math.random() * 14 : 14 + Math.random() * 30,
        y + Math.sin(angle) * spawnOut + (Math.random() - 0.5) * (lowAway ? 18 : 44),
      );
      piece.speed.set(
        Math.cos(angle) * speed + tangX,
        lowAway ? (isBig ? 55 + Math.random() * 65 : 80 + Math.random() * 125) : 170 + Math.random() * 380,
        Math.sin(angle) * speed + tangZ,
      );
      piece.turn.set(4 + Math.random() * 7, 4 + Math.random() * 7, Math.random() * 6);
      piece.scale.set(sz * (0.9 + Math.random() * 0.55), sz, sz * (0.85 + Math.random() * 0.5));
      piece.heavy = lowAway && isBig;
      piece.maxLeft = piece.heavy
        ? 0.65 + Math.random() * 0.35
        : lowAway
          ? 1.15 + Math.random() * 0.75
          : 1.6 + Math.random() * 1.5;
      piece.left = piece.maxLeft;
      const whiteShare = lowAway ? 0.2 : 0.35;
      this.rubble.setColorAt(index, Math.random() < whiteShare ? new THREE.Color('#f5f0e7') : color);
    }
    this.rubble.instanceColor!.needsUpdate = true;
  }

  private moveRubble(dt: number, topX: number, topY: number): void {
    const { place, quat, euler, scaleVec } = this;
    for (let i = 0; i < this.pieces.length; i++) {
      const piece = this.pieces[i]!;
      piece.left -= dt;
      const shrink = piece.left > 0 ? clamp(piece.left * 3.2, 0, 1) : 0;
      if (shrink > 0) {
        const grav = piece.heavy ? 2400 : 1350;
        piece.speed.y -= grav * dt;
        piece.at.addScaledVector(piece.speed, dt);
        // Keep shards clear and low around the hero so big ceramic pieces never obscure the spinning top.
        const hx = piece.at.x - topX;
        const hz = piece.at.z - topY;
        const hDist = Math.hypot(hx, hz);
        if (hDist < 84) {
          piece.at.y = Math.min(piece.at.y, 10);
          if (hDist > 0.1) {
            const push = (84 - hDist) * 0.35;
            piece.at.x += (hx / hDist) * push;
            piece.at.z += (hz / hDist) * push;
          }
        }
        const floorY = piece.scale.y * 0.35;
        if (piece.at.y < floorY) {
          piece.at.y = floorY;
          const bounce = piece.heavy ? 0.12 : 0.34;
          const drag = piece.heavy ? 0.48 : 0.62;
          piece.speed.set(piece.speed.x * drag, Math.abs(piece.speed.y) * bounce, piece.speed.z * drag);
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

  private wave(x: number, y: number, size: number, lasts: number, color: THREE.Color, isBloom = false): void {
    const wave = this.waves.reduce((oldest, each) =>
      each.age / each.lasts > oldest.age / oldest.lasts ? each : oldest,
    );
    Object.assign(wave, { age: 0, lasts, size, isBloom });
    wave.mesh.position.set(x, isBloom ? 9 : 8, y);
    wave.mesh.material.uniforms.uColor!.value.copy(color);
    wave.mesh.material.uniforms.uIsBloom!.value = isBloom ? 1 : 0;
  }

  private moveWaves(dt: number): void {
    for (const wave of this.waves) {
      wave.age += dt;
      const t = wave.age / wave.lasts;
      wave.mesh.visible = t < 1;
      if (!wave.mesh.visible) continue;
      const ease = wave.isBloom ? 1 - (1 - t) ** 2.3 : 1 - (1 - t) ** 3;
      const spread = wave.size * ease + 6;
      wave.mesh.scale.setScalar(spread);
      wave.mesh.material.uniforms.uAge!.value = t;
    }
  }

  /** The big one: roaring volumetric beam pouring light and stolen colour with torn edges. */
  private showBeam({ world: { boss }, time, calm }: Frame): void {
    this.beamGroup.visible = boss.mood === 'blasting';
    if (!this.beamGroup.visible) return;
    this.beamGroup.position.set(boss.x, 32, boss.y);
    this.beamGroup.rotation.y = -boss.gaze;
    const flicker = calm ? 0 : 0.08 * Math.sin(time * 58);
    this.beamGroup.scale.set(Math.min(1, 0.25 + boss.since * 6), 1, 1 + flicker);
    this.beamCore.rotation.x = time * 14;
    this.beamMat.uniforms.uFade!.value = clamp((BOSS.blastFor - boss.since) * 7, 0, 1);
    this.beamMat.uniforms.uCalm!.value = calm ? 1 : 0;
  }
}
