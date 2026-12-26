// The small things in your way: blank porcelain rivals and rooted pods that steal colour into glassy sloshing bellies.
import * as THREE from 'three';
import { clamp } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import type { Foe } from '../../model/index.ts';
import { FOES, HERE } from '../../sim/index.ts';
import { INK, TIME, awake, broken, glow, porcelain } from '../materials.ts';
import type { Frame, Part } from '../part.ts';
import { tintColor } from '../plants/plants.ts';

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
  /** A bearer's shield. */
  shield?: THREE.Mesh;
  /** The way it is about to charge. */
  mark: THREE.Mesh;
  /** Three little stars round a dizzy head. */
  stars: THREE.Mesh;
  /** 1 just after a blow, then ringing out. */
  jolt: number;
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
  const material = patchShader(porcelain('#fbf6f2'), {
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
  // Never quite to the brim. White shoulders show on ground of any colour, and the deep belly shows on white.
  float fillMask = smoothstep(-0.05, 0.05, uFoeFull * 0.68 - 0.05 - normH);
  vec3 stolen = pow(uFoeTint, vec3(1.35)) * 0.72;
  diffuseColor.rgb = mix(diffuseColor.rgb, stolen, fillMask * 0.96);
  // A dark foot draws a line between it and the floor.
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.03, 0.26), 1.0 - smoothstep(0.12, 0.16, vFoeLocal.y));`,
        roughnessmap_fragment: `
  // Glassy wet polish where full of stolen colour so you want to pop it.
  roughnessFactor = mix(roughnessFactor, 0.14, uFoeFull * 0.85);`,
        emissivemap_fragment: `
  float meniscus = fillMask * (1.0 - fillMask) * 4.0;
  totalEmissiveRadiance += uFoeTint * (fillMask * 0.06 * uFoeFull + meniscus * (0.3 + 0.35 * uFoeDrink)) * step(0.15, vFoeLocal.y);`,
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
    [9, 6],
    [23, 13],
    [29, 22],
    [28.5, 30],
    [22, 38],
    [12, 43],
    [9, 47],
    [0, 47],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(profile, 36);
})();
const podGeo = new THREE.SphereGeometry(30, 32, 22);
const mouthGeo = new THREE.TorusGeometry(12.5, 4.8, 12, 24);
const spikeGeo = new THREE.ConeGeometry(6.8, 24, 5);
const chipGeo = new THREE.DodecahedronGeometry(6.5, 0);
const hotGeo = new THREE.SphereGeometry(7.2, 16, 12);
/** A plump pear, tall enough to peep over its shield. */
const bearerGeo = new THREE.LatheGeometry(
  [
    [0, 2],
    [17, 4],
    [28, 15],
    [28, 30],
    [21, 46],
    [17, 58],
    [9, 67],
    [0, 69],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  32,
);
/** Paints a shape in rings: which colour goes with how far from its middle a corner lies. */
function painted(shape: THREE.BufferGeometry, pick: (away: number) => string): THREE.BufferGeometry {
  const flat = shape.toNonIndexed();
  flat.computeVertexNormals();
  const at = flat.getAttribute('position');
  const colours = new Float32Array(at.count * 3);
  const colour = new THREE.Color();
  for (let i = 0; i < at.count; i += 3) {
    let away = 0;
    for (let k = i; k < i + 3; k++) away += Math.hypot(at.getX(k), at.getZ(k)) / 3;
    colour.set(pick(away));
    for (let k = i; k < i + 3; k++) colour.toArray(colours, k * 3);
  }
  return flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
}
/** One thick domed cell, facing +x: a violet rim, a cream face and a violet boss in the middle. */
const shieldGeo = painted(
  new THREE.LatheGeometry(
    [
      [0, -4],
      [34, -6],
      [43, -2],
      [44, 5],
      [38, 11],
      [32, 8],
      [31, 7],
      [14, 13],
      [13, 13],
      [11, 19],
      [0, 21],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    6,
  ),
  (away) => (away > 25.5 || away < 12 ? '#7b3ff2' : '#fff3dc'),
)
  .rotateY(Math.PI / 6)
  .rotateZ(-Math.PI / 2);
/** A fat arrow from 0 to 1 along +x, lying on the floor: orange, with a cream edge that shows on any colour. */
const markGeo = (() => {
  const arrow = (grow: number): THREE.Shape =>
    new THREE.Shape(
      [
        [0.1 - grow / 300, -13 - grow],
        [0.8 - grow / 300, -17 - grow],
        [0.8 - grow / 300, -36 - grow * 1.7],
        [1 + grow / 170, 0],
        [0.8 - grow / 300, 36 + grow * 1.7],
        [0.8 - grow / 300, 17 + grow],
        [0.1 - grow / 300, 13 + grow],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
  const parts = [new THREE.ShapeGeometry(arrow(6)), new THREE.ShapeGeometry(arrow(0))].map((part) =>
    part.toNonIndexed(),
  );
  const points = parts.flatMap((part) => [...part.getAttribute('position').array]);
  const edge = parts[0]!.getAttribute('position').count;
  const colours = Array.from({ length: points.length / 3 }, (_, i) =>
    new THREE.Color(i < edge ? '#fff3dc' : '#ff6a00').toArray(),
  ).flat();
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    .rotateX(-Math.PI / 2);
})();
const starsGeo = (() => {
  const beads = [0, 1, 2].map((i) =>
    new THREE.OctahedronGeometry(6.5).translate(
      Math.cos((i * Math.PI * 2) / 3) * 30,
      0,
      Math.sin((i * Math.PI * 2) / 3) * 30,
    ),
  );
  const all = new THREE.BufferGeometry();
  const points = beads.flatMap((bead) => [...bead.getAttribute('position').array]);
  return all.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
})();
const starsGlaze = new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false });
const markGlaze = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.75,
  depthWrite: false,
  toneMapped: false,
});

function shieldGlaze(): THREE.MeshPhysicalMaterial {
  const glaze = awake('#ffffff');
  glaze.vertexColors = true;
  return glaze;
}

/** What every thief has besides its body, unseen until it is needed. */
export function extras(): Pick<FoeVisual, 'mark' | 'stars' | 'jolt'> {
  const mark = new THREE.Mesh(markGeo, markGlaze.clone());
  const stars = new THREE.Mesh(starsGeo, starsGlaze);
  mark.visible = stars.visible = false;
  return { mark, stars, jolt: 0 };
}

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

export const FOE_BUILDERS: Record<string, FoeBuilder> = {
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
    // The spark over its cork as it winds up.
    hot.position.set(0, 76, 0);
    const slurp = makeSlurp(tint);
    const group = new THREE.Group();
    const more = extras();
    group.add(spinning, hot, slurp, more.mark, more.stars);
    return { group, bellyUniforms: uniforms, belly, hot, slurp, spinRoot: spinning, ...more };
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
    const more = extras();
    group.add(belly, mouth, hot, slurp, more.mark, more.stars);
    return { group, bellyUniforms: uniforms, belly, hot, slurp, ...more };
  },
  bearer(tint) {
    const { material, uniforms } = thiefBellyMaterial(2, 67);
    uniforms.uFoeTint.value.copy(tint);
    const belly = new THREE.Mesh(bearerGeo, material);
    const shield = new THREE.Mesh(shieldGeo, shieldGlaze());
    for (const part of [belly, shield]) part.castShadow = part.receiveShadow = true;
    const hot = new THREE.Mesh(hotGeo, glow('#ff6a28', 2.0));
    hot.position.set(0, 97, 0);
    const slurp = makeSlurp(tint);
    const more = extras();
    const group = new THREE.Group();
    group.add(belly, shield, hot, slurp, more.mark, more.stars);
    return { group, bellyUniforms: uniforms, belly, hot, slurp, shield, ...more };
  },
};

// Room for every thief in the long land, even if they all converge.
const MAX_THIEVES = 48;
const MAX_EYES = MAX_THIEVES * 2;
const MAX_SPIKES = MAX_THIEVES * 4;
/** Leaf ears: these run from you with something worth having. */
const HARES = [-109, -130, -131];
/** How far out the eyes sit, how high, and how far to either side. */
const EYES: Record<string, { ring: number; high: number; apart: number }> = {
  rival: { ring: 17, high: 37, apart: 0.6 },
  pod: { ring: 17, high: 27, apart: 0.72 },
  bearer: { ring: 14, high: 58, apart: 0.66 },
};
/** Corks that fly at once. */
const POPPED = 10;
/** They are bottles for what they steal: how high the cork sits. When one bursts, it pops. */
const CORKS: Record<string, number> = { rival: 53, pod: 35, bearer: 73 };
const corkGeo = new THREE.LatheGeometry(
  [
    [0, -8],
    [7, -8],
    [9.6, 9],
    [9.4, 11],
    [8, 12],
    [0, 12.4],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  20,
);
/** Dry and warm among all the glaze. */
function corkStuff(): THREE.MeshPhysicalMaterial {
  const stuff = awake('#eba55c');
  stuff.normalMap = null;
  Object.assign(stuff, { roughness: 0.9, clearcoat: 0 });
  return stuff;
}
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

function dress(vis: FoeVisual, { id, does }: Foe): void {
  if (HARES.includes(id) || does === 'run') sprout(vis.group);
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
  private readonly whites = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 16, 12),
    awake('#fffaf0'),
    MAX_EYES,
  );
  private readonly corks = new THREE.InstancedMesh(corkGeo, corkStuff(), MAX_THIEVES + POPPED);
  /** Corks in the air: where, how fast, and for how long. */
  private readonly popped: { at: THREE.Vector3; speed: THREE.Vector3; age: number }[] = [];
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
    this.spikes = new THREE.InstancedMesh(spikeGeo, awake(INK), MAX_SPIKES);
    this.spikes.castShadow = true;
    this.spikes.frustumCulled = false;
    this.spikes.count = 0;
    this.eyes.frustumCulled = false;
    this.eyes.count = 0;
    for (const mesh of [this.whites, this.corks]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
    }
    this.corks.castShadow = true;
    scene.add(this.spikes, this.eyes, this.whites, this.corks);
  }

  *rehearse(): Iterable<THREE.Object3D> {
    for (const build of Object.values(FOE_BUILDERS)) {
      const { group } = build(new THREE.Color());
      sprout(group);
      yield group;
    }
  }

  update({ world, events, time, dt, lens }: Frame): void {
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
    );
    this.live.clear();
    for (const { type, x, y } of events)
      if (type === 'foe-hit' || type === 'foe-block')
        for (const foe of world.foes)
          if (Math.hypot(foe.x - x, foe.y - y) < 60) {
            const vis = this.shown.get(foe.id);
            if (vis) vis.jolt = 1;
          }
    let spikeCount = 0;
    let eyeCount = 0;
    let corkCount = 0;
    for (const foe of world.foes) {
      // A land draws its own kinds itself.
      if (HERE.kinds?.[foe.kind]) continue;
      this.live.add(foe.id);
      let vis = this.shown.get(foe.id);
      this.bounds.center.set(foe.x, 32, foe.y);
      if (!this.frustum.intersectsSphere(this.bounds)) {
        if (vis) vis.group.visible = false;
        continue;
      }
      if (!vis) {
        const tint = tintColor(foe.home.x, foe.home.y);
        const build = FOE_BUILDERS[foe.kind];
        // A kind of one land only: that land draws it.
        if (!build) continue;
        vis = build(tint);
        dress(vis, foe);
        this.shown.set(foe.id, vis);
        this.scene.add(vis.group);
      }
      vis.group.visible = true;
      vis.jolt *= Math.exp(-7 * dt);
      this.pose(vis, foe, time);

      // The eyes ride above the liquid and pinch shut with each long gulp.
      vis.group.updateMatrixWorld(true);
      const eye = EYES[foe.kind]!;
      const { ring, apart } = eye;
      const isDizzy = foe.mood === 'dizzy';
      const isWide = foe.fright > 0 || foe.mood === 'stuffed' || (foe.alert >= 0 && foe.alert < 0.6);
      const blink = isWide ? 0 : Math.max(0, Math.cos(time * 3 + foe.id)) ** 38;
      // They watch you. A dizzy one's go round and round.
      const watches = Math.atan2(world.top.y - foe.y, world.top.x - foe.x);
      const aim = isDizzy ? time * 9 : foe.kind === 'rival' ? watches : 0;
      const { x: puff, y: tall } = vis.belly.scale;
      // An angry brow pulls the whites down to a slit from above; fright opens them wide.
      const isAngry = foe.mood === 'warning' || foe.mood === 'charging';
      const open = isWide ? 1.25 : (1 - 0.9 * blink) * (isAngry ? 0.72 : isDizzy ? 0.85 : 1);
      for (let side = -1; side <= 1 && eyeCount < MAX_EYES; side += 2) {
        const angle = aim + side * apart;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const high = vis.belly.position.y + eye.high * tall;
        this.euler.set(0, -aim, side * (isAngry ? 0.55 : 0), 'YXZ');
        this.quat.setFromEuler(this.euler);
        this.pos.set(cos * ring * puff, high, sin * ring * puff);
        this.scale.set(9.5, 11 * open, 10);
        this.local.compose(this.pos, this.quat, this.scale);
        this.whites.setMatrixAt(eyeCount, this.matrix.multiplyMatrices(vis.group.matrixWorld, this.local));
        // The dark of it looks where the thief looks, a little cross-eyed. A dizzy one's roll.
        const look = isDizzy ? time * 11 + side : aim + side * 0.12;
        this.pos.x += Math.cos(look) * 5.6;
        this.pos.z += Math.sin(look) * 5.6;
        this.pos.y += isDizzy ? 3 * Math.sin(time * 11 + side) : 1.5;
        this.scale.set(5.2, (isWide ? 4.4 : 6.6) * Math.min(1, open), isWide ? 4.4 : 5.4);
        this.local.compose(this.pos, this.quat, this.scale);
        this.eyes.setMatrixAt(eyeCount++, this.matrix.multiplyMatrices(vis.group.matrixWorld, this.local));
      }
      if (corkCount < MAX_THIEVES) {
        // It rattles as the pressure rises.
        const press = foe.mood === 'stuffed' ? 1 : foe.isDrinking ? 0.25 : 0;
        this.pos.set(
          0,
          vis.belly.position.y + CORKS[foe.kind]! * tall + press * 4 * Math.abs(Math.sin(time * 31 + foe.id)),
          0,
        );
        this.euler.set(0.14 + press * 0.2 * Math.sin(time * 27), foe.id, 0.1);
        this.quat.setFromEuler(this.euler);
        this.local.compose(this.pos, this.quat, this.scale.setScalar(1));
        this.corks.setMatrixAt(corkCount++, this.matrix.multiplyMatrices(vis.group.matrixWorld, this.local));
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
    for (const { type, x, y } of events) {
      if (type !== 'foe-burst') continue;
      // Straight up with a pop, and a little away from you.
      const away = Math.atan2(y - world.top.y, x - world.top.x) + Math.sin(time * 91) * 0.6;
      const speed = new THREE.Vector3(Math.cos(away) * 130, 620, Math.sin(away) * 130);
      this.popped.unshift({ at: new THREE.Vector3(x, 50, y), speed, age: 0 });
      this.popped.length = Math.min(this.popped.length, POPPED);
    }
    for (const cork of this.popped) {
      cork.age += dt;
      cork.speed.y -= 1450 * dt;
      cork.at.addScaledVector(cork.speed, dt);
      if (cork.at.y < 10 && cork.speed.y < 0) {
        cork.at.y = 10;
        cork.speed.multiplyScalar(0.55).setY(cork.speed.y * -0.8);
      }
      if (cork.age > 1.9) continue;
      const small = clamp((1.9 - cork.age) / 0.25, 0, 1) * 1.25;
      this.euler.set(cork.age * 13, cork.age * 5, cork.age * 9);
      this.local.compose(cork.at, this.quat.setFromEuler(this.euler), this.scale.setScalar(small));
      this.corks.setMatrixAt(corkCount++, this.local);
    }
    for (const [id, vis] of this.shown) {
      if (this.live.has(id)) continue;
      this.scene.remove(vis.group);
      this.shown.delete(id);
    }
    this.eyes.count = eyeCount;
    this.eyes.instanceMatrix.needsUpdate = true;
    this.whites.count = eyeCount;
    this.whites.instanceMatrix.needsUpdate = true;
    this.corks.count = corkCount;
    this.corks.instanceMatrix.needsUpdate = true;
    this.spikes.count = spikeCount;
    this.spikes.instanceMatrix.needsUpdate = true;
  }

  private pose(vis: FoeVisual, foe: Foe, time: number): void {
    const { group, bellyUniforms, belly, hot, slurp, spinRoot, shield, mark, stars, jolt } = vis;
    const isStuffed = foe.mood === 'stuffed';
    const stuffing = isStuffed ? clamp(foe.since / FOES.stuffed, 0, 1) : 0;
    bellyUniforms.uFoeFull.value = isStuffed ? 1 : clamp(foe.full, 0, 1);
    bellyUniforms.uFoeDrink.value = foe.isDrinking || isStuffed ? 1 : 0;

    // Swells and gulps rhythmically as it drinks colour out of the ground; swallows hard on its own shot.
    const fullnessSwell = 1 + foe.full * 0.14 + 0.5 * stuffing;
    const gulp = isStuffed
      ? 0.14 * Math.sin(foe.since * 42)
      : foe.isDrinking
        ? 0.085 * Math.sin(time * 10 + foe.id)
        : 0;
    // A blow squashes it; fright stretches it thin.
    const squash = 0.24 * jolt * Math.cos(jolt * 9) - (foe.fright > 0 ? 0.16 : 0);
    belly.scale.set(
      fullnessSwell + gulp + squash,
      fullnessSwell - gulp * 0.85 - squash,
      fullnessSwell + gulp + squash,
    );

    const isRising = foe.mood === 'rising';
    const rise = isRising ? clamp(foe.since / FOES.rise, 0, 1) : 1;
    slurp.visible = foe.isDrinking || isRising;
    if (isRising) slurp.scale.setScalar(0.4 + 1.5 * rise);
    else if (foe.isDrinking) slurp.scale.setScalar(0.85 + 0.25 * Math.sin(time * 12 + foe.id));

    const isRooted = foe.kind === 'pod';
    const windUp = isRooted ? 0.65 : foe.kind === 'bearer' ? FOES.bearerWarn : FOES.warn;
    const wind = foe.mood === 'warning' ? clamp(foe.since / windUp, 0, 1) : 0;
    const isDizzy = foe.mood === 'dizzy';
    // Pops up past its height and settles; jumps when it sees you, and higher when a neighbour bursts.
    const out = isRising ? -80 * Math.exp(-6 * rise) * Math.cos(8 * rise) : 0;
    const seen = foe.alert - (-foe.id % 4) * 0.07;
    const hop = (since: number, lasts: number, high: number): number =>
      since > 0 && since < lasts ? high * Math.sin((Math.PI * since) / lasts) : 0;
    const jump = Math.max(hop(seen, 0.36, 40), hop(FOES.fright - foe.fright, 0.34, foe.fright > 0 ? 46 : 0));
    const tremble = foe.fright > 0 ? 2.5 * Math.sin(time * 70 + foe.id) : 0;
    group.position.set(foe.x + tremble, isRising && foe.since <= 0 ? -200 : out + jump, foe.y);
    if (foe.kind === 'rival') {
      const lean = isDizzy ? 0.42 : 0.1 + 0.24 * wind;
      const pace = isDizzy ? 9 : 6;
      group.rotation.set(Math.sin(time * pace + foe.id) * lean, 0, Math.cos(time * pace + foe.id) * lean);
      if (spinRoot) spinRoot.rotation.y = -foe.turn;
    } else {
      const lean = isDizzy ? 0.3 : 0;
      group.rotation.set(Math.sin(time * 9) * lean, -foe.angle, Math.cos(time * 9) * lean, 'YXZ');
      if (isRooted) group.scale.set(1 - 0.15 * wind, 1 + 0.25 * wind, 1 - 0.15 * wind);
    }
    if (shield) {
      // Drawn back to shove, thrust out in the shove, and flat on the ground when it has been knocked over.
      const isShoving = foe.mood === 'charging';
      shield.position.set(
        isDizzy ? 46 : 36 - 9 * wind + (isShoving ? 9 : 0) - 8 * jolt,
        isDizzy ? 8 : 27 + 4 * wind,
        0,
      );
      shield.rotation.set(0, 0, isDizzy ? Math.PI / 2 : 0.12 + 0.2 * jolt);
    }
    stars.visible = isDizzy;
    if (isDizzy) {
      stars.position.y = (foe.kind === 'bearer' ? 78 : 60) + 4 * Math.sin(time * 11);
      stars.rotation.y = -time * 7;
    }
    mark.visible = foe.mood === 'warning' && !isRooted;
    if (mark.visible) {
      // Flat on the floor whichever way it leans. It fills out, and turns solid once the aim is fixed.
      this.quat.copy(group.quaternion).invert();
      mark.position.set(0, 24, 0).applyQuaternion(this.quat);
      this.euler.set(0, -foe.angle, 0);
      mark.quaternion.setFromEuler(this.euler).premultiply(this.quat);
      const isLocked = foe.since > windUp - FOES.locked;
      mark.scale.set(110 + 250 * Math.min(1, wind * 1.4), 1, isLocked ? 1 : 0.35 + 0.5 * wind);
      (mark.material as THREE.MeshBasicMaterial).opacity = isLocked ? 0.95 : 0.35 + 0.3 * wind;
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
    hot.visible = isRooted ? !isStuffed : wind > 0;
    hot.scale.setScalar(1 + 0.9 * wind + foe.full * 0.2);
  }
}
