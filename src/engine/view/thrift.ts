// Draws only what can be seen. A land plants its flowers, stones and hills all over itself, each kind in one go, and the
// card would draw every one of them, twice with shadows. Just before a picture this puts the ones in view (and the ones
// whose shadow falls into view) at the front of the row, and draws that many. Whoever owns them never notices: outside of
// the drawing everything is in its own place.
//   mesh.userData.reach = 200        its shader carries it up to that far from where its matrix says
//   mesh.userData.isEverywhere       its shader puts it somewhere else altogether: always draw all of it
import * as THREE from 'three';

/** How far a shader may move things without saying so: wind, breath, a push aside. */
const REACH = 45;
/** The camera may move this far before the pick is made again, so everything is picked this much too generously. */
const SLACK = 60;
/** And turn this much, in radians. What is far off gets that much more room. */
const TURN = 0.008;
/** Smaller than this it casts no shadow anybody would miss. */
const LEAST_SHADOW = 6.5;
/** From this share of that room on a row may be picked again, from the other on it must. In between they take turns, a few in
 * each picture, so that no single picture has to do it for all of them. */
const [MAY, MUST] = [0.25, 0.8];
/** The share of everything that stands about that one picture looks through when it need not. */
const PORTION = 1 / 8;
/** Fewer triangles than this are not worth the thought. */
const WORTH = 1500;

interface Row {
  mesh: THREE.InstancedMesh;
  reach: number;
  /** Position and size of each one in the world, worked out once and again only when somebody has moved it. */
  spots: Float32Array;
  version: number;
  /** Where whatever they are fixed to was then. */
  world: THREE.Matrix4;
  /** Where the camera was and which way it looked when they were picked. */
  eye: THREE.Vector3;
  looks: THREE.Vector3;
  counted: number;
  colours: number;
  /** For each kind of number that belongs to one instance: where it comes from and where the chosen ones go. */
  own: THREE.InstancedBufferAttribute;
  packed: THREE.InstancedBufferAttribute;
  ownColour: THREE.InstancedBufferAttribute | null;
  packedColour?: THREE.InstancedBufferAttribute;
  extras: { name: string; own: THREE.InstancedBufferAttribute; packed: THREE.InstancedBufferAttribute }[];
  extraVersions: number;
  /** How many are drawn, and how many of those, at the front, cast shadows. */
  drawn: number;
  casting: number;
  isPacked: boolean;
  /** As its owner left them. */
  count: number;
  isVisible: boolean;
  casts: boolean;
}

/** What of a short row, one that is not worth picking from, is on the card already. */
interface Sent {
  of: THREE.BufferAttribute | null;
  version: number;
  many: number;
}

/** What is in the picture: the camera's view, and the box that has shadows in it. */
export interface Sight {
  frustum: THREE.Frustum;
  eye: THREE.Vector3;
  /** Where the sunlight comes from, and the middle and half size of the box it is worked out for. */
  sun: THREE.Vector3;
  middle: THREE.Vector3;
  across: THREE.Vector3;
  upward: THREE.Vector3;
  half: readonly [number, number];
}

const inView = (planes: readonly THREE.Plane[], x: number, y: number, z: number, r: number): boolean => {
  for (const { normal, constant } of planes)
    if (normal.x * x + normal.y * y + normal.z * z + constant < -r) return false;
  return true;
};

/** 0: not in the picture. 1: seen, without a shadow. 2: casts one that can be seen, whether it is seen itself or not. */
export function noticed(sight: Sight, x: number, y: number, z: number, r: number, reach: number): 0 | 1 | 2 {
  const { eye, sun, middle, across, upward, half } = sight;
  const { planes } = sight.frustum;
  const wide = r + reach + SLACK + TURN * Math.hypot(x - eye.x, y - eye.y, z - eye.z);
  const isSeen = inView(planes, x, y, z, wide);
  if (r < LEAST_SHADOW) return isSeen ? 1 : 0;
  const [dx, dy, dz] = [x - middle.x, y - middle.y, z - middle.z];
  if (
    Math.abs(dx * across.x + dy * across.y + dz * across.z) > half[0] + wide ||
    Math.abs(dx * upward.x + dy * upward.y + dz * upward.z) > half[1] + wide
  )
    return isSeen ? 1 : 0;
  if (isSeen) return 2;
  // Its shadow runs off along the ground, a little below the foot of whatever casts it.
  const long = Math.min(900, (Math.max(0, y) + r + 40) / Math.max(0.15, sun.y));
  const steps = Math.ceil(long / 160);
  for (let i = 1; i <= steps; i++) {
    const t = (long * i) / steps;
    if (inView(planes, x - sun.x * t, y - sun.y * t, z - sun.z * t, wide)) return 2;
  }
  return 0;
}

export class Thrift {
  private readonly scene: THREE.Scene;
  private readonly rows: Row[] = [];
  private readonly short: { mesh: THREE.InstancedMesh; sent: [Sent, Sent] }[] = [];
  private readonly sight: Sight = {
    frustum: new THREE.Frustum(),
    eye: new THREE.Vector3(1e9, 0, 0),
    sun: new THREE.Vector3(0, 1, 0),
    middle: new THREE.Vector3(),
    across: new THREE.Vector3(1, 0, 0),
    upward: new THREE.Vector3(0, 0, 1),
    half: [1100, 920],
  };
  private readonly now = new THREE.Vector3();
  private readonly matrix = new THREE.Matrix4();
  private readonly spot = new THREE.Vector3();
  private shape = 0;
  /** Whose turn it is, how many stand about in all, and how many more may be looked at in this picture. */
  private turn = 0;
  private total = 0;
  private left = 0;
  private sun?: THREE.DirectionalLight;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const shared = new Map<THREE.BufferGeometry, number>();
    const all: THREE.InstancedMesh[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((it) => {
      if (it instanceof THREE.Mesh) shared.set(it.geometry, (shared.get(it.geometry) ?? 0) + 1);
      if (it instanceof THREE.InstancedMesh) all.push(it);
      if (it instanceof THREE.DirectionalLight && it.castShadow) this.sun = it;
    });
    for (const mesh of all) {
      const { geometry, userData } = mesh;
      const corners = geometry.index?.count ?? geometry.getAttribute('position').count;
      if (userData.isEverywhere || (corners / 3) * mesh.instanceMatrix.count < WORTH) {
        this.short.push({ mesh, sent: [unsent(), unsent()] });
        continue;
      }
      const extras = Object.entries(geometry.attributes)
        .filter(([, it]) => it instanceof THREE.InstancedBufferAttribute)
        .map(([name, it]) => ({
          name,
          own: it as THREE.InstancedBufferAttribute,
          packed: like(it as never),
        }));
      // Two rows cannot have different ones of the same numbers in front.
      if (extras.length && shared.get(geometry)! > 1) {
        this.short.push({ mesh, sent: [unsent(), unsent()] });
        continue;
      }
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const row: Row = {
        mesh,
        reach: userData.reach ?? REACH,
        spots: new Float32Array(mesh.instanceMatrix.count * 4),
        version: -1,
        world: new THREE.Matrix4(),
        eye: new THREE.Vector3(1e9, 0, 0),
        looks: new THREE.Vector3(),
        counted: -1,
        colours: -1,
        own: mesh.instanceMatrix,
        packed: like(mesh.instanceMatrix),
        ownColour: null,
        extras,
        extraVersions: -1,
        drawn: 0,
        casting: 0,
        isPacked: false,
        count: 0,
        isVisible: true,
        casts: mesh.castShadow,
      };
      mesh.frustumCulled = false;
      mesh.onBeforeShadow = () => void (mesh.count = row.casting);
      mesh.onAfterShadow = () => void (mesh.count = row.drawn);
      this.rows.push(row);
      this.total += mesh.instanceMatrix.count;
    }
  }

  /** Right before drawing. Always followed by `after`. */
  before(lens: THREE.Camera): void {
    this.scene.updateMatrixWorld();
    // Nothing moves until the picture is drawn: once through all of it is enough.
    this.scene.matrixWorldAutoUpdate = false;
    for (const { mesh, sent } of this.short) {
      trim(mesh.instanceMatrix, mesh.count, sent[0]);
      if (mesh.instanceColor) trim(mesh.instanceColor, mesh.count, sent[1]);
    }
    this.look(lens);
    const { rows } = this;
    this.left = this.total * PORTION;
    const from = this.turn;
    for (let i = 0; i < rows.length; i++) {
      const at = (from + i) % rows.length;
      const isLeft = this.left > 0;
      this.pack(rows[at]!);
      // The next picture goes on where this one had enough.
      if (isLeft && this.left <= 0) this.turn = (at + 1) % rows.length;
    }
  }

  after(): void {
    this.scene.matrixWorldAutoUpdate = true;
    for (const row of this.rows) this.unpack(row);
  }

  /** The numbers on the card belong to the chosen ones: gives those back, not the owners'. */
  dispose(): void {
    for (const { mesh, packed, packedColour, extras } of this.rows) {
      mesh.instanceMatrix = packed;
      if (packedColour) mesh.instanceColor = packedColour;
      for (const { name, packed } of extras) mesh.geometry.setAttribute(name, packed);
    }
  }

  /** Where the camera and the sun are now. */
  private look(lens: THREE.Camera): void {
    const { sight, now, sun } = this;
    lens.getWorldDirection(now);
    const shape = lens.projectionMatrix.elements[0]! + lens.projectionMatrix.elements[5]! * 7;
    // Another lens altogether: every pick was made for the old one.
    if (this.shape !== shape) for (const row of this.rows) row.eye.x = 1e9;
    this.shape = shape;
    sight.eye.copy(lens.position);
    sight.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
    );
    if (sun) {
      sight.sun.copy(sun.position).sub(sun.target.position).normalize();
      sight.middle.copy(sun.target.position);
      sight.across.set(0, 1, 0).cross(sight.sun).normalize();
      sight.upward.copy(sight.sun).cross(sight.across);
      const { right, top } = sun.shadow.camera;
      sight.half = [right, top];
    }
  }

  /** Whether the camera is so far from where they were picked that it is time to do it again. */
  private isDue({ eye, looks, mesh }: Row): boolean {
    const { sight, now } = this;
    const turned = Math.acos(Math.min(1, now.dot(looks))) / TURN;
    const off = Math.max(eye.distanceTo(sight.eye) / SLACK, turned);
    if (off < MAY || (off < MUST && this.left <= 0)) return false;
    this.left -= mesh.count;
    return true;
  }

  private pack(row: Row): void {
    const { mesh, own, packed, extras } = row;
    row.isPacked = false;
    if (!mesh.visible || !mesh.count || mesh.instanceMatrix !== own) return;
    row.isPacked = true;
    row.count = mesh.count;
    row.isVisible = mesh.visible;
    row.casts = mesh.castShadow;
    row.ownColour = mesh.instanceColor;
    const extraVersions = extras.reduce((sum, { own }) => sum + own.version, 0);
    const colours = mesh.instanceColor?.version ?? -1;
    const isNew =
      own.version !== row.version || mesh.count !== row.counted || !mesh.matrixWorld.equals(row.world);
    if (isNew) this.measure(row);
    if (isNew || this.isDue(row) || colours !== row.colours || extraVersions !== row.extraVersions) {
      row.eye.copy(this.sight.eye);
      row.looks.copy(this.now);
      row.version = own.version;
      row.counted = mesh.count;
      row.colours = colours;
      row.extraVersions = extraVersions;
      this.choose(row);
    }
    mesh.instanceMatrix = packed;
    if (row.packedColour) mesh.instanceColor = row.packedColour;
    for (const { name, packed } of extras) mesh.geometry.setAttribute(name, packed);
    mesh.count = row.drawn;
    mesh.visible = row.drawn > 0;
    mesh.castShadow = row.casts && row.casting > 0;
  }

  private unpack(row: Row): void {
    if (!row.isPacked) return;
    const { mesh, extras } = row;
    row.isPacked = false;
    mesh.instanceMatrix = row.own;
    mesh.instanceColor = row.ownColour;
    for (const { name, own } of extras) mesh.geometry.setAttribute(name, own);
    mesh.count = row.count;
    mesh.visible = row.isVisible;
    mesh.castShadow = row.casts;
  }

  /** Where everybody stands, and how big. */
  private measure({ mesh, own, spots, world }: Row): void {
    world.copy(mesh.matrixWorld);
    const { center, radius } = mesh.geometry.boundingSphere!;
    const { matrix, spot } = this;
    // Whoever carries it may have moved since the last picture: you, with your blades, always have.
    mesh.updateWorldMatrix(true, false);
    const isPlain = isIdentity(mesh.matrixWorld);
    for (let i = 0; i < mesh.count; i++) {
      matrix.fromArray(own.array, i * 16);
      if (!isPlain) matrix.premultiply(mesh.matrixWorld);
      spot
        .copy(center)
        .applyMatrix4(matrix)
        .toArray(spots, i * 4);
      const size = matrix.getMaxScaleOnAxis();
      // Shrunk to nothing is how many of them are put away.
      spots[i * 4 + 3] = size < 1e-4 ? -1 : radius * size;
    }
  }

  private choose(row: Row): void {
    const { mesh, spots, own, packed, reach, extras } = row;
    if (mesh.instanceColor && !row.packedColour) row.packedColour = like(mesh.instanceColor);
    const pairs: (readonly [THREE.BufferAttribute, THREE.BufferAttribute])[] = [[own, packed]];
    if (mesh.instanceColor) pairs.push([mesh.instanceColor, row.packedColour!]);
    for (const { own, packed } of extras) pairs.push([own, packed]);
    chosen.length = seen.length = 0;
    for (let i = 0; i < mesh.count; i++) {
      const r = spots[i * 4 + 3]!;
      if (r < 0) continue;
      const how = noticed(this.sight, spots[i * 4]!, spots[i * 4 + 1]!, spots[i * 4 + 2]!, r, reach);
      if (how === 2 && row.casts) chosen.push(i);
      else if (how) seen.push(i);
    }
    row.casting = chosen.length;
    for (const i of seen) chosen.push(i);
    row.drawn = chosen.length;
    if (!row.drawn) return;
    for (const [from, to] of pairs) {
      const size = from.itemSize;
      const [a, b] = [from.array, to.array];
      for (let k = 0; k < chosen.length; k++) {
        const [p, q] = [chosen[k]! * size, k * size];
        for (let j = 0; j < size; j++) b[q + j] = a[p + j]!;
      }
      to.clearUpdateRanges();
      to.addUpdateRange(0, chosen.length * size);
      to.needsUpdate = true;
    }
  }
}
const unsent = (): Sent => ({ of: null, version: -1, many: 0 });

/** A row has room for as many as there may ever be. Only as many as there are now go to the card. */
function trim(own: THREE.InstancedBufferAttribute, many: number, sent: Sent): void {
  const isSame = sent.of === own && sent.version === own.version;
  if (isSame && many <= sent.many) return;
  // Its owner shows more of what was written long ago.
  if (isSame) own.needsUpdate = true;
  own.clearUpdateRanges();
  // An empty range would be taken for all of it.
  own.addUpdateRange(0, Math.max(1, many) * own.itemSize);
  Object.assign(sent, { of: own, version: own.version, many });
}

const chosen: number[] = [];
const seen: number[] = [];

function like(it: THREE.InstancedBufferAttribute): THREE.InstancedBufferAttribute {
  const made = new THREE.InstancedBufferAttribute(
    new (it.array.constructor as Float32ArrayConstructor)(it.array.length),
    it.itemSize,
    it.normalized,
    it.meshPerAttribute,
  );
  made.setUsage(THREE.DynamicDrawUsage);
  return made;
}

const PLAIN = new THREE.Matrix4();
const isIdentity = (matrix: THREE.Matrix4): boolean => matrix.equals(PLAIN);
