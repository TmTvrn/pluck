// Everything in flight + trailing embers and cool mint streaks.
// Each shot kind has a clear, unmistakable silhouette with a crisp contrast rim that reads on white and on every colour.
import * as THREE from 'three';
import { patchShader } from '../../view/materials/index.ts';
import type { Shot } from '../model/index.ts';
import { MINT, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const MOST = 160;
const TRAILS = 240;

interface Trail {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  lasts: number;
  size: number;
}

const TRAIL_COLOR: Record<Shot['kind'], string> = {
  bolt: MINT,
  thrown: '#ffc840',
  pellet: '#ff6a24',
  mote: '#ff3888',
  chip: '#ffe052',
  comet: '#a84dff',
};

/** Adds a crisp dark-ink silhouette edge (and optional blazing white-gold hot core for danger pellets) so shots read on white and bright colour. */
function rimmedGlow(color: string, strength: number, hotCore = false): THREE.MeshBasicMaterial {
  return patchShader(glow(color, strength), {
    name: hotCore ? 'white-pellet-glow' : 'white-shot-rim',
    fragment: {
      after: {
        color_fragment: hotCore
          ? `
  float shotEdge = 1.0 - clamp(abs(dot(normalize(vGlowNormal), normalize(vGlowView))), 0.0, 1.0);
  float core = 1.0 - smoothstep(0.18, 0.56, shotEdge);
  float inkRim = smoothstep(0.58, 0.88, shotEdge);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.96, 0.68) * 1.45, core * 0.92);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.03, 0.02), inkRim * 0.88);`
          : `
  float shotEdge = 1.0 - clamp(abs(dot(normalize(vGlowNormal), normalize(vGlowView))), 0.0, 1.0);
  float inkRim = smoothstep(0.62, 0.92, shotEdge);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.28, inkRim * 0.72);`,
      },
    },
  });
}

/** Sharp faceted spearhead dart for your bolts (sleek, cool, fast). */
function boltGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(6.5, 34, 5);
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

/** Bold winged star-lance for caught & thrown super-shots (3x bolt power, unmistakably distinct!). */
function thrownGeometry(): THREE.BufferGeometry {
  const geo = new THREE.OctahedronGeometry(15, 0);
  geo.scale(1.9, 0.82, 1.05);
  return geo;
}

export class Shots implements Part {
  private readonly draws: Record<Shot['kind'], THREE.InstancedMesh>;
  private readonly trails: THREE.InstancedMesh;
  private readonly trailList: Trail[] = [];
  private readonly place = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly dir = new THREE.Vector3();
  private readonly long = new THREE.Vector3(1, 0, 0);
  private readonly colorTmp = new THREE.Color();
  private nextTrail = 0;

  constructor(scene: THREE.Scene) {
    const make = (
      geometry: THREE.BufferGeometry,
      color: string,
      strength: number,
      look: THREE.Material = rimmedGlow(color, strength),
    ): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(geometry, look, MOST);
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    };
    const skin = porcelain('#8a2bff');
    skin.emissive.set('#6a10ff');
    skin.emissiveIntensity = 0.7;
    this.draws = {
      bolt: make(boltGeometry(), MINT, 1.8),
      thrown: make(thrownGeometry(), '#ffb52e', 1.95),
      pellet: make(new THREE.IcosahedronGeometry(13.5, 1), '#ff3b0a', 1.9, rimmedGlow('#ff3b0a', 1.9, true)),
      mote: make(new THREE.OctahedronGeometry(20, 0), '#ff2f7d', 1.9),
      chip: make(new THREE.TetrahedronGeometry(7.5, 0), '#ffd23e', 1.9),
      comet: make(new THREE.IcosahedronGeometry(1, 3), '#8a2bff', 1, skin),
    };

    // Single InstancedMesh for hot embers behind enemy shots and cool streaks behind your bolts.
    this.trails = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), glow('#ffffff', 1.45), TRAILS);
    this.trails.frustumCulled = false;
    for (let i = 0; i < TRAILS; i++) {
      this.trails.setColorAt(i, new THREE.Color('#fff'));
      this.trailList.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 1,
        lasts: 1,
        size: 0,
      });
    }
    scene.add(this.trails);
  }

  update({ world, time, dt, calm }: Frame): void {
    for (const draw of Object.values(this.draws)) draw.count = 0;
    const { place, size, quat, dir, long } = this;

    for (const shot of world.shots) {
      const draw = this.draws[shot.kind];
      if (draw.count >= MOST) continue;
      place.makeRotationY(shot.kind === 'mote' ? time * 6 : -Math.atan2(shot.vy, shot.vx));
      if (shot.kind === 'comet') {
        const beat = 1 + 0.07 * Math.sin(time * 14);
        place.scale(size.set(shot.r * 1.12 * beat, shot.r / beat, shot.r / beat));
      } else if (shot.kind === 'thrown') {
        // Spin along its axis so a thrown shot glints like a blazing star-lance.
        const spin = new THREE.Matrix4().makeRotationX(time * 16);
        place.multiply(spin);
      }
      const y = shot.kind === 'comet' ? 40 : 28;
      place.setPosition(shot.x, y, shot.y);
      draw.setMatrixAt(draw.count++, place);

      const isPellet = shot.kind === 'pellet';
      const chance = isPellet ? 0.95 : shot.kind === 'comet' || shot.kind === 'thrown' ? 0.85 : 0.45;
      if (!calm && Math.random() < chance) {
        const idx = this.nextTrail;
        this.nextTrail = (this.nextTrail + 1) % TRAILS;
        const tr = this.trailList[idx]!;
        const speed = Math.hypot(shot.vx, shot.vy) || 1;
        const backX = -shot.vx / speed;
        const backZ = -shot.vy / speed;
        const backOff = isPellet ? 11 : 4;
        tr.pos.set(
          shot.x + backX * backOff + (Math.random() - 0.5) * (isPellet ? 5 : 10),
          y + (Math.random() - 0.5) * 4,
          shot.y + backZ * backOff + (Math.random() - 0.5) * (isPellet ? 5 : 10),
        );
        tr.vel.set(
          backX * (isPellet ? 75 : speed * 0.08),
          isPellet ? 6 + Math.random() * 14 : 18 + Math.random() * 25,
          backZ * (isPellet ? 75 : speed * 0.08),
        );
        tr.age = 0;
        tr.lasts = shot.kind === 'comet' ? 0.42 : isPellet ? 0.28 : 0.24;
        tr.size = shot.kind === 'comet' ? 9 : shot.kind === 'thrown' ? 7.5 : isPellet ? 6.4 : 4.5;
        const col = isPellet && Math.random() < 0.42 ? '#ffe46b' : TRAIL_COLOR[shot.kind];
        this.trails.setColorAt(idx, this.colorTmp.set(col));
      }
    }
    for (const draw of Object.values(this.draws)) draw.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < TRAILS; i++) {
      const tr = this.trailList[i]!;
      tr.age += dt;
      const t = tr.age / tr.lasts;
      if (t >= 1) {
        this.trails.setMatrixAt(i, place.makeScale(0, 0, 0));
        continue;
      }
      tr.pos.addScaledVector(tr.vel, dt);
      const s = tr.size * (1 - t);
      const vLen = tr.vel.length();
      if (vLen > 1) {
        dir.copy(tr.vel).divideScalar(vLen);
        quat.setFromUnitVectors(long, dir);
        size.set(s * 2.1, s * 0.72, s * 0.72);
      } else {
        quat.identity();
        size.setScalar(s);
      }
      this.trails.setMatrixAt(i, place.compose(tr.pos, quat, size));
    }
    this.trails.instanceMatrix.needsUpdate = true;
    if (this.trails.instanceColor) this.trails.instanceColor.needsUpdate = true;
  }
}
