// The small things in your way: blank porcelain rivals and rooted pods that steal colour into glassy sloshing bellies.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { Foe } from '../model/index.ts';
import { INK, TIME, awake, broken, glow, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { tintColor } from './plants.ts';

interface FoeVisual {
  group: THREE.Group;
  bellyUniforms: {
    uFoeFull: THREE.IUniform<number>;
    uFoeTint: THREE.IUniform<THREE.Color>;
    uFoeDrink: THREE.IUniform<number>;
    uTime: THREE.IUniform<number>;
  };
  belly: THREE.Mesh;
  hot: THREE.Mesh;
  slurp: THREE.Mesh;
  spinRoot?: THREE.Object3D;
}

/** Porcelain belly that turns glassy and shows liquid stolen colour sloshing inside as `foe.full` rises. */
function thiefBellyMaterial(): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: FoeVisual['bellyUniforms'];
} {
  const uniforms: FoeVisual['bellyUniforms'] = {
    uFoeFull: { value: 0 },
    uFoeTint: { value: new THREE.Color('#ff5a3d') },
    uFoeDrink: { value: 0 },
    uTime: TIME,
  };
  const material = patchShader(porcelain('#ebe6ee'), {
    name: 'white-foe-belly',
    uniforms,
    vertex: {
      after: {
        common: 'varying vec3 vFoeLocal;',
        begin_vertex: 'vFoeLocal = position;',
      },
    },
    fragment: {
      after: {
        common: `
varying vec3 vFoeLocal;
uniform float uFoeFull;
uniform vec3 uFoeTint;
uniform float uFoeDrink;
uniform float uTime;`,
        color_fragment: `
  // Sloshing liquid fill level rises from bottom to top of the porcelain vessel as it drinks.
  float slosh = sin(vFoeLocal.x * 0.11 + uTime * (4.2 + uFoeDrink * 5.0)) * 3.5 + cos(vFoeLocal.z * 0.1 - uTime * 3.6) * 2.5;
  float normH = clamp((vFoeLocal.y + slosh) / 42.0, 0.0, 1.0);
  float fillMask = smoothstep(normH - 0.14, normH + 0.08, uFoeFull * 1.12);
  diffuseColor.rgb = mix(diffuseColor.rgb, uFoeTint, fillMask * 0.94);`,
        roughnessmap_fragment: `
  // Glassy wet polish where full of stolen colour so you want to pop it.
  roughnessFactor = mix(roughnessFactor, 0.14, uFoeFull * 0.85);`,
        emissivemap_fragment: `
  float sloshE = sin(vFoeLocal.x * 0.11 + uTime * 4.2) * 3.5;
  float normE = clamp((vFoeLocal.y + sloshE) / 42.0, 0.0, 1.0);
  float fillE = smoothstep(normE - 0.12, normE + 0.08, uFoeFull * 1.12);
  float meniscus = fillE * (1.0 - fillE) * 4.0;
  totalEmissiveRadiance += uFoeTint * (fillE * 0.22 * uFoeFull + meniscus * (0.55 + 0.35 * uFoeDrink));`,
      },
    },
  });
  return { material, uniforms };
}

/** Extensible registry so P4 can add a new foe kind cleanly. */
export type FoeBuilder = (tint: THREE.Color) => FoeVisual;

const rivalGeo = (() => {
  const profile = [
    [0, 2],
    [8, 9],
    [27, 18],
    [28, 26],
    [13, 35],
    [6, 43],
    [0, 44],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 36);
})();
const podGeo = new THREE.SphereGeometry(30, 32, 22);
const mouthGeo = new THREE.TorusGeometry(12.5, 4.8, 12, 24);
const spikeGeo = new THREE.ConeGeometry(6.8, 24, 5);
const chipGeo = new THREE.DodecahedronGeometry(6.5, 0);
const hotGeo = new THREE.SphereGeometry(7.2, 16, 12);
const slurpGeo = new THREE.RingGeometry(24, 42, 32);

function makeSlurp(tint: THREE.Color): THREE.Mesh {
  const mesh = new THREE.Mesh(
    slurpGeo,
    new THREE.MeshBasicMaterial({
      color: tint,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 3;
  mesh.visible = false;
  return mesh;
}

export const FOE_BUILDERS: Record<Foe['kind'], FoeBuilder> = {
  rival(tint) {
    const { material, uniforms } = thiefBellyMaterial();
    uniforms.uFoeTint.value.copy(tint);
    const spinning = new THREE.Group();
    const belly = new THREE.Mesh(rivalGeo, material);
    belly.castShadow = true;
    belly.receiveShadow = true;
    // Small fresh chipped bisque notch on the shoulder so rivals read as cracked cold cousins.
    const chip = new THREE.Mesh(chipGeo, broken('#fff8ec'));
    chip.position.set(17, 29, 9);
    chip.scale.set(0.8, 0.5, 1.1);
    spinning.add(belly, chip);

    const hot = new THREE.Mesh(hotGeo, glow('#ff6a28', 2.0));
    hot.position.set(0, 47, 0);
    const slurp = makeSlurp(tint);
    const group = new THREE.Group();
    group.add(spinning, hot, slurp);
    return { group, bellyUniforms: uniforms, belly, hot, slurp, spinRoot: spinning };
  },
  pod(tint) {
    const { material, uniforms } = thiefBellyMaterial();
    uniforms.uFoeTint.value.copy(tint);
    const belly = new THREE.Mesh(podGeo, material);
    belly.position.y = 24;
    belly.castShadow = true;
    belly.receiveShadow = true;
    const mouth = new THREE.Mesh(mouthGeo, awake(INK));
    mouth.rotation.y = Math.PI / 2;
    mouth.position.set(27, 30, 0);
    const hot = new THREE.Mesh(hotGeo, glow('#ff6a28', 2.0));
    hot.position.set(27, 30, 0);
    const slurp = makeSlurp(tint);
    const group = new THREE.Group();
    group.add(belly, mouth, hot, slurp);
    return { group, bellyUniforms: uniforms, belly, hot, slurp };
  },
};

const MAX_SPIKES = 64;

export class Foes implements Part {
  private readonly shown = new Map<number, FoeVisual>();
  private readonly spikes: THREE.InstancedMesh;
  private readonly scene: THREE.Scene;
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly quat = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3(1, 1, 1);
  private readonly euler = new THREE.Euler();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    // Instance all rival spikes together (1 InstancedMesh instead of 4 separate meshes per rival).
    this.spikes = new THREE.InstancedMesh(spikeGeo, porcelain('#cfc4d6'), MAX_SPIKES);
    this.spikes.castShadow = true;
    this.spikes.frustumCulled = false;
    this.spikes.count = 0;
    scene.add(this.spikes);
  }

  update({ world, time }: Frame): void {
    for (const [id, vis] of this.shown)
      if (!world.foes.some((foe) => foe.id === id)) {
        this.scene.remove(vis.group);
        this.shown.delete(id);
      }

    let spikeCount = 0;
    for (const foe of world.foes) {
      let vis = this.shown.get(foe.id);
      if (!vis) {
        const tint = tintColor(foe.home.x, foe.home.y);
        const build = FOE_BUILDERS[foe.kind] ?? FOE_BUILDERS.rival;
        vis = build(tint);
        this.shown.set(foe.id, vis);
        this.scene.add(vis.group);
      }
      this.pose(vis, foe, time);

      if (foe.kind === 'rival' && vis.spinRoot && spikeCount + 4 <= MAX_SPIKES) {
        vis.group.updateMatrixWorld(true);
        for (let i = 0; i < 4; i++) {
          const angle = (i * Math.PI) / 2;
          this.pos.set(Math.cos(angle) * 32, 22, Math.sin(angle) * 32);
          this.euler.set(0, -angle, -Math.PI / 2 - 0.5, 'YXZ');
          this.quat.setFromEuler(this.euler);
          this.local.compose(this.pos, this.quat, this.scale);
          this.matrix.multiplyMatrices(vis.spinRoot.matrixWorld, this.local);
          this.spikes.setMatrixAt(spikeCount++, this.matrix);
        }
      }
    }
    this.spikes.count = spikeCount;
    this.spikes.instanceMatrix.needsUpdate = true;
  }

  private pose(vis: FoeVisual, foe: Foe, time: number): void {
    const { group, bellyUniforms, belly, hot, slurp, spinRoot } = vis;
    bellyUniforms.uFoeFull.value = clamp(foe.full, 0, 1);
    bellyUniforms.uFoeDrink.value = foe.isDrinking ? 1 : 0;

    // Swells and gulps rhythmically as it drinks colour out of the ground.
    const fullnessSwell = 1 + foe.full * 0.14;
    const gulp = foe.isDrinking ? 0.085 * Math.sin(time * 10 + foe.id) : 0;
    belly.scale.set(fullnessSwell + gulp, fullnessSwell - gulp * 0.85, fullnessSwell + gulp);

    slurp.visible = foe.isDrinking;
    if (foe.isDrinking) {
      const pulse = 0.85 + 0.25 * Math.sin(time * 12 + foe.id);
      slurp.scale.setScalar(pulse);
    }

    const wind = foe.mood === 'warning' ? clamp(foe.since / 0.55, 0, 1) : 0;
    group.position.set(foe.x, 0, foe.y);
    if (foe.kind === 'rival') {
      const lean = foe.mood === 'dizzy' ? 0.36 : 0.1 + 0.24 * wind;
      group.rotation.set(Math.sin(time * 6 + foe.id) * lean, 0, Math.cos(time * 6 + foe.id) * lean);
      if (spinRoot) spinRoot.rotation.y = -foe.turn;
    } else {
      group.rotation.y = -foe.angle;
      group.scale.set(1 - 0.15 * wind, 1 + 0.25 * wind, 1 - 0.15 * wind);
    }
    hot.scale.setScalar(1 + 0.9 * wind + foe.full * 0.2);
  }
}
