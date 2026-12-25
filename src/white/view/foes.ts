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
    uBounds: THREE.IUniform<THREE.Vector2>;
    uFoeTint: THREE.IUniform<THREE.Color>;
    uFoeDrink: THREE.IUniform<number>;
    uTime: THREE.IUniform<number>;
  };
  belly: THREE.Mesh;
  hot: THREE.Mesh;
  slurp: THREE.Mesh;
  spinRoot?: THREE.Object3D;
  crest?: THREE.Mesh;
}

/** Porcelain belly that turns glassy and shows liquid stolen colour sloshing inside as `foe.full` rises. */
function thiefBellyMaterial(
  bottom: number,
  height: number,
): {
  material: THREE.MeshPhysicalMaterial;
  uniforms: FoeVisual['bellyUniforms'];
} {
  const uniforms: FoeVisual['bellyUniforms'] = {
    uFoeFull: { value: 0 },
    uBounds: { value: new THREE.Vector2(bottom, height) },
    uFoeTint: { value: new THREE.Color('#ff5a3d') },
    uFoeDrink: { value: 0 },
    uTime: TIME,
  };
  const material = patchShader(porcelain('#ebe6ee'), {
    name: 'white-foe-belly',
    uniforms,
    vertex: {
      after: {
        common: 'varying vec3 vFoeLocal; uniform vec2 uBounds;',
        begin_vertex: `vFoeLocal = vec3(position.x, (position.y - uBounds.x) / uBounds.y, position.z);`,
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
  float slosh = sin(vFoeLocal.x * 0.11 + uTime * (4.2 + uFoeDrink * 5.0)) * 0.075 + cos(vFoeLocal.z * 0.1 - uTime * 3.6) * 0.055;
  float normH = vFoeLocal.y + slosh * sin(vFoeLocal.y * 3.14159);
  float fillMask = smoothstep(-0.065, 0.065, uFoeFull * 1.14 - 0.07 - normH);
  diffuseColor.rgb = mix(diffuseColor.rgb, uFoeTint, fillMask * 0.94);`,
        roughnessmap_fragment: `
  // Glassy wet polish where full of stolen colour so you want to pop it.
  roughnessFactor = mix(roughnessFactor, 0.14, uFoeFull * 0.85);`,
        emissivemap_fragment: `
  float meniscus = fillMask * (1.0 - fillMask) * 4.0;
  totalEmissiveRadiance += uFoeTint * (fillMask * 0.22 * uFoeFull + meniscus * (0.55 + 0.35 * uFoeDrink));`,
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
    const { material, uniforms } = thiefBellyMaterial(2, 42);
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
    const { material, uniforms } = thiefBellyMaterial(-30, 60);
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

// Room for all 28 thieves in the long land, even if every rival converges.
const MAX_THIEVES = 32;
const MAX_EYES = MAX_THIEVES * 2;
const MAX_SPIKES = MAX_THIEVES * 4;
const ORCHARD_THIEF = -109;
const leaf = new THREE.OctahedronGeometry(1);
function sprout(group: THREE.Group): void {
  const glaze = awake('#97d627');
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(leaf, glaze);
    ear.position.set(side * 11, 51, 0);
    ear.scale.set(8, 20, 4);
    ear.rotation.z = -side * 0.65;
    group.add(ear);
  }
}

// Keep in step with poppyDraw, the guard return, and fernAmbush in the simulation.
const PULLER = -110;
const GUARD = -116;
const SKATER = -123;
const CALLER = -125;

function dress(vis: FoeVisual, id: number): void {
  if (id === ORCHARD_THIEF) sprout(vis.group);
  if (id === PULLER) {
    // A rolled trumpet lip, open all the way to the hot pellet in the throat.
    const profile = [
      [14, 0],
      [15, 10],
      [21, 18],
      [29, 21],
      [31, 24],
      [29, 27],
      [22, 25],
      [15, 20],
      [10, 11],
      [10, 0],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    const bell = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), awake('#df174c'));
    bell.position.set(26, 30, 0);
    bell.rotation.z = -Math.PI / 2;
    vis.crest = bell;
  } else if (id === GUARD) {
    // One heavy cell of the honeycomb wraps the lower belly, leaving the face clear.
    const rim = [
      [27, 0],
      [40, 1],
      [49, 10],
      [49, 17],
      [45, 20],
      [35, 18],
      [27, 13],
      [27, 0],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    const shield = new THREE.Mesh(new THREE.LatheGeometry(rim, 6), awake('#ed9709'));
    shield.position.y = 3;
    vis.crest = shield;
  } else if (id === SKATER || id === CALLER) {
    // Each half of the ambush wears a mirrored fiddlehead.
    const path = new THREE.CatmullRomCurve3(
      [
        [0, 0],
        [16, 17],
        [16, 35],
        [2, 44],
        [-14, 37],
        [-13, 23],
        [-3, 20],
        [1, 27],
      ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
    );
    const curl = new THREE.Mesh(new THREE.TubeGeometry(path, 32, 8, 7), awake('#18865b'));
    curl.position.set(id === SKATER ? 0 : -14, 40, -9);
    vis.crest = curl;
  }
  if (vis.crest) vis.group.add(vis.crest);
}

export class Foes implements Part {
  private readonly frustum = new THREE.Frustum();
  // Include the longest cast shadow and start posing before crossing the frame edge.
  private readonly bounds = new THREE.Sphere(new THREE.Vector3(), 180);
  private readonly live = new Set<number>();
  private readonly shown = new Map<number, FoeVisual>();
  private readonly eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), awake(INK), MAX_EYES);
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
    this.eyes.frustumCulled = false;
    this.eyes.count = 0;
    scene.add(this.spikes, this.eyes);
  }

  update({ world, time, lens }: Frame): void {
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
    );
    this.live.clear();
    let spikeCount = 0;
    let eyeCount = 0;
    for (const foe of world.foes) {
      this.live.add(foe.id);
      let vis = this.shown.get(foe.id);
      this.bounds.center.set(foe.x, 32, foe.y);
      if (!this.frustum.intersectsSphere(this.bounds)) {
        if (vis) vis.group.visible = false;
        continue;
      }
      if (!vis) {
        const tint = tintColor(foe.home.x, foe.home.y);
        const build = FOE_BUILDERS[foe.kind] ?? FOE_BUILDERS.rival;
        vis = build(tint);
        dress(vis, foe.id);
        this.shown.set(foe.id, vis);
        this.scene.add(vis.group);
      }
      vis.group.visible = true;
      this.pose(vis, foe, time);

      // The eyes ride above the liquid and pinch shut with each long gulp.
      vis.group.updateMatrixWorld(true);
      const rival = foe.kind === 'rival';
      const blink = Math.max(0, Math.cos(time * 3 + foe.id)) ** 38;
      const aim = rival ? Math.atan2(world.top.y - foe.y, world.top.x - foe.x) : 0;
      const puff = vis.belly.scale.x;
      for (let side = -1; side <= 1 && eyeCount < MAX_EYES; side += 2) {
        const angle = aim + side * (rival ? 0.58 : 0.7);
        const reach = (rival ? 17 : 21) * puff;
        this.pos.set(
          Math.cos(angle) * reach,
          (rival ? 0 : 24) + (rival ? 33 : 22) * vis.belly.scale.y,
          Math.sin(angle) * reach,
        );
        this.euler.set(0, -aim, side * (foe.mood === 'warning' ? 0.55 : 0), 'YXZ');
        this.quat.setFromEuler(this.euler);
        this.scale.set(5, (foe.mood === 'dizzy' ? 2 : 8) * (1 - 0.85 * blink), 5);
        this.local.compose(this.pos, this.quat, this.scale);
        this.matrix.multiplyMatrices(vis.group.matrixWorld, this.local);
        this.eyes.setMatrixAt(eyeCount++, this.matrix);
      }
      if (foe.kind === 'rival' && vis.spinRoot && spikeCount + 4 <= MAX_SPIKES) {
        this.scale.setScalar(1);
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
    for (const [id, vis] of this.shown) {
      if (this.live.has(id)) continue;
      this.scene.remove(vis.group);
      this.shown.delete(id);
    }
    this.eyes.count = eyeCount;
    this.eyes.instanceMatrix.needsUpdate = true;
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
    const crest = vis.crest;
    if (crest) {
      if (foe.id === PULLER) {
        const inhale = foe.mood === 'warning' ? Math.sin(Math.PI * clamp(foe.since / 0.65, 0, 1)) : 0;
        crest.scale.set(1 + 0.28 * inhale, 1 - 0.25 * inhale, 1 + 0.28 * inhale);
      } else if (foe.id === GUARD) {
        crest.position.y = 3 + wind * 10;
        crest.rotation.y = -group.rotation.y;
      } else {
        // Keep the curl readable from the camera as the caller aims.
        const side = foe.id === SKATER ? -1 : 1;
        crest.rotation.set(0, -group.rotation.y, side * (0.12 * Math.sin(time * 6) - 0.36 * wind), 'YXZ');
        crest.scale.x = side;
      }
    }
    hot.scale.setScalar(1 + 0.9 * wind + foe.full * 0.2);
  }
}
