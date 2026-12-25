// The turning rings round the Still: thick, hand-formed porcelain arcs made of stolen colour.
// Instanced per ring radius (3 InstancedMeshes total) to stay well within the draw-call budget.
import * as THREE from 'three';
import { TAU, clamp } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { Boss, Ring } from '../model/index.ts';
import { TINTS } from '../model/index.ts';
import { BOSS } from '../sim/index.ts';
import { TIME, TINT_COLORS, awake, glow } from './materials.ts';
import type { Frame, Part } from './part.ts';

const HEIGHT = 46;
const ARC = TAU / BOSS.arcs;

/** One thick, soft-edged, hand-formed porcelain arc with organic rim undulation and a soft top crown. */
function arcGeometry(r: number): THREE.BufferGeometry {
  const half = ARC / 2 - 0.026 - 5 / r;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r + BOSS.arcHalf - 8, -half, half, false);
  shape.absarc(0, 0, r - BOSS.arcHalf + 8, half, -half, true);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: HEIGHT - 16,
    bevelEnabled: true,
    bevelSize: 8,
    bevelThickness: 8,
    bevelSegments: 5,
    curveSegments: 16,
  });
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, HEIGHT - 8, 0);

  // Hand-formed ceramic character: soft top crown, subtle wavy handmade edge, and inner/outer radial coords for glaze pooling.
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  const rim = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const radialNorm = clamp((rad - r) / BOSS.arcHalf, -1, 1);
    const angNorm = clamp(ang / Math.max(0.05, half), -1, 1);
    const topFactor = smooth(HEIGHT * 0.55, HEIGHT, y);

    // Gentle organic wobble along the arc so it feels hand-thrown rather than stamped.
    const wobble = Math.sin(ang * 13 + r * 0.05) * 1.4 + Math.cos(ang * 23 - r * 0.03) * 0.7;
    const crown = (1 - radialNorm * radialNorm) * 4.8 * topFactor + wobble * topFactor;
    const edgePinch = (1 - angNorm * angNorm * 0.12) * (1 + wobble * 0.004);
    pos.setXYZ(i, x * edgePinch, y + crown, z * edgePinch);
    uv.setXY(i, x / 150, z / 150);

    // Pack edge-proximity (x) and top-ridge (y) so the shader can pool deeper glaze at the rim and thin it at the ridge.
    const edgeProx = Math.max(Math.abs(radialNorm), Math.abs(angNorm));
    rim[i * 2] = clamp(edgeProx, 0, 1);
    rim[i * 2 + 1] = clamp(topFactor, 0, 1);
  }
  geometry.setAttribute('aArcRim', new THREE.BufferAttribute(rim, 2));
  geometry.computeVertexNormals();
  return geometry;
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Shoots up past its height like thick cream pouring from the glaze, then settles. */
const spring = (t: number): number => 1 - Math.exp(-5.5 * t) * Math.cos(8.5 * t);

/** Awake wet-glazed arc material with darker glaze pooling at rims, thin ceramic ridge highlight, cracked leaks, and hit flash. */
function ringMaterial(): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'white-shield-arc',
    uniforms: { uTime: TIME },
    vertex: {
      after: {
        common: `
attribute vec3 aArcState;
attribute vec2 aArcRim;
varying vec3 vArcState;
varying vec2 vArcRim;
varying vec3 vArcPos;`,
        begin_vertex: `
  vArcState = aArcState;
  vArcRim = aArcRim;
  vArcPos = position;
  // While pouring up out of the floor, swell the base slightly like thick cream.
  float creamFlare = (1.0 - aArcState.z) * smoothstep(28.0, 0.0, position.y) * 0.14;
  transformed.xz *= 1.0 + creamFlare;`,
      },
    },
    fragment: {
      after: {
        common: 'varying vec3 vArcState;\nvarying vec2 vArcRim;\nvarying vec3 vArcPos;\nuniform float uTime;',
        roughnessmap_fragment: `
{
  float arcCracked = vArcState.x;
  float arcFlash = vArcState.y;
  float rimPool = smoothstep(0.62, 0.98, vArcRim.x);
  float ridgeThin = smoothstep(0.55, 0.92, vArcRim.x) * smoothstep(0.45, 0.95, vArcRim.y);

  // Real glazed ceramics pool deeper/richer at the outer rim and thin slightly to warm bisque along the top shoulder.
  diffuseColor.rgb *= mix(1.0, 0.78, rimPool * (1.0 - ridgeThin * 0.65));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.98, 0.95, 0.89), 0.34), ridgeThin * 0.45);

  #ifdef USE_ROUGHNESSMAP
    float vein = texelRoughness.r;
  #else
    float vein = 0.0;
  #endif
  // Cracked arcs reveal fresh bright unglazed bisque along the fracture and rougher chipped shoulders.
  float fracture = smoothstep(0.28, 0.68, vein + 0.25 * sin(vArcPos.x * 0.09 + vArcPos.z * 0.09)) * arcCracked;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.99, 0.96, 0.91), fracture * 0.58);
  roughnessFactor = mix(roughnessFactor, 0.82, fracture * 0.7);
  // Crisp warm impact flash when struck.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.96, 0.86), arcFlash);
}`,
        emissivemap_fragment: `
{
  float arcCracked = vArcState.x;
  float arcFlash = vArcState.y;
  #ifdef USE_ROUGHNESSMAP
    float vein = texelRoughness.r;
  #else
    float vein = 0.0;
  #endif
  // Stolen colour leaks warmly through the cracks of a damaged arc.
  float leak = smoothstep(0.22, 0.72, vein) * arcCracked * (0.85 + 0.25 * sin(uTime * 8.0 + vArcPos.x * 0.04));
  totalEmissiveRadiance += diffuseColor.rgb * leak * 1.15 + vec3(1.0, 0.92, 0.78) * arcFlash * 0.9;
}`,
      },
    },
  });
}

export class Shield implements Part {
  private readonly meshes: THREE.InstancedMesh[];
  private readonly states: Float32Array[];
  private readonly stateAttrs: THREE.InstancedBufferAttribute[];
  private readonly buds: THREE.InstancedMesh;
  private readonly tintColors = TINTS.map((t) => new THREE.Color(TINT_COLORS[t]));
  private readonly tempColor = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly quat = new THREE.Quaternion();
  private readonly tilt = new THREE.Quaternion();
  private readonly pos = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly yAxis = new THREE.Vector3(0, 1, 0);
  private readonly xAxis = new THREE.Vector3(1, 0, 0);

  constructor(scene: THREE.Scene) {
    const material = ringMaterial();
    this.states = [];
    this.stateAttrs = [];
    this.meshes = BOSS.ringRadii.map((r) => {
      const geo = arcGeometry(r);
      const data = new Float32Array(BOSS.arcs * 3);
      const attr = new THREE.InstancedBufferAttribute(data, 3);
      geo.setAttribute('aArcState', attr);
      this.states.push(data);
      this.stateAttrs.push(attr);
      const mesh = new THREE.InstancedMesh(geo, material, BOSS.arcs);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    });

    this.buds = new THREE.InstancedMesh(new THREE.OctahedronGeometry(20, 1), glow('#ff2f7d', 1.9), 4);
    this.buds.frustumCulled = false;
    this.buds.count = 0;
    scene.add(this.buds);
  }

  update({ world: { boss }, time }: Frame): void {
    this.showBuds(boss, time);
    for (let place = 0; place < this.meshes.length; place++) {
      const mesh = this.meshes[place]!;
      const ring = boss.rings[place];
      if (!ring || boss.mood === 'freed') {
        mesh.count = 0;
        continue;
      }
      this.showRing(boss, ring, place, mesh, this.states[place]!, this.stateAttrs[place]!);
    }
  }

  /** Motes about to let go sit on the outermost ring and swell. */
  private showBuds(boss: Boss, time: number): void {
    const ring = boss.rings.at(-1);
    if (!ring || boss.buds.length === 0) {
      this.buds.count = 0;
      return;
    }
    const t = clamp(boss.since / BOSS.warn.motes, 0, 1);
    let count = 0;
    for (let i = 0; i < boss.buds.length && count < 4; i++) {
      const slot = boss.buds[i];
      if (slot === undefined) continue;
      const angle = ring.turn + (slot + 0.5) * ARC;
      this.pos.set(boss.x + Math.cos(angle) * ring.r, HEIGHT + 6 + 14 * t, boss.y + Math.sin(angle) * ring.r);
      this.quat.setFromAxisAngle(this.yAxis, time * (4 + 14 * t) + i);
      const s = 0.25 + t * (1 + 0.22 * Math.sin(time * 40 + i));
      this.scale.set(s, s * (1 + 0.18 * t), s);
      this.matrix.compose(this.pos, this.quat, this.scale);
      this.buds.setMatrixAt(count++, this.matrix);
    }
    this.buds.count = count;
    this.buds.instanceMatrix.needsUpdate = true;
  }

  private showRing(
    boss: Boss,
    ring: Ring,
    place: number,
    mesh: THREE.InstancedMesh,
    state: Float32Array,
    attr: THREE.InstancedBufferAttribute,
  ): void {
    const baseColor = this.tintColors[ring.tint]!;
    let count = 0;
    for (let slot = 0; slot < ring.arcs.length; slot++) {
      const arc = ring.arcs[slot]!;
      if (arc.life <= 0 || arc.grown <= 0) continue;

      const angle = ring.turn + (slot + 0.5) * ARC;
      const out = ring.r - BOSS.ringRadii[place]! + arc.push;
      const rise = spring(arc.grown);
      // Hand-made ceramic personality: each arc varies subtly in height, thickness, tilt and glaze warmth.
      const seed = ((slot * 11 + place * 5) % 7) / 6 - 0.5;
      const heightVar = 1 + seed * 0.1;
      const y = (Math.min(1, rise) - 1) * HEIGHT + 48 * Math.max(0, rise - 1);

      this.pos.set(boss.x + Math.cos(angle) * out, y, boss.y + Math.sin(angle) * out);
      this.quat.setFromAxisAngle(this.yAxis, -angle);
      this.tilt.setFromAxisAngle(this.xAxis, seed * 0.045);
      this.quat.multiply(this.tilt);
      this.scale.set(1, heightVar, 1);
      this.matrix.compose(this.pos, this.quat, this.scale);
      mesh.setMatrixAt(count, this.matrix);

      this.tempColor.copy(baseColor).offsetHSL(seed * 0.014, 0, seed * 0.03);
      mesh.setColorAt(count, this.tempColor);

      const isCracked = arc.life < BOSS.arcLife ? 1 : 0;
      const flash = arc.sinceHit < 0.06 ? 1 - arc.sinceHit / 0.06 : 0;
      state[count * 3] = isCracked;
      state[count * 3 + 1] = flash;
      state[count * 3 + 2] = clamp(arc.grown, 0, 1);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    attr.needsUpdate = true;
  }
}
