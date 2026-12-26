// The fair round the floors: garlands of lamps on striped posts, and little tents on the banks. The lamps of the floor you
// are on are lit, and run round when a round is won.
import * as THREE from 'three';
import { TAU, seededRandom } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { BOUNDS, heightAt, outside } from '../../../engine/model/index.ts';
import type { World } from '../../../engine/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../../engine/view/index.ts';
import { PAINT_GLSL, WAKES, WAKES_NEEDS, awake, porcelain, tintColor } from '../../../engine/view/index.ts';
import { FLOOR_R, RINK_LAND, roundsOf } from '../sim/index.ts';

const POSTS = 14;
const LAMPS = 6;
const RIM = FLOOR_R + 34;
const LAMP_COLOURS = ['#ff4058', '#ffc21e', '#2fd06c', '#2f9cff', '#b45cff'].map((c) => new THREE.Color(c));
const DULL = new THREE.Color('#fff3dc');

export class Fair implements Part {
  private readonly world: World;
  private readonly lamps: THREE.InstancedMesh;
  private readonly glows: THREE.InstancedMesh;
  private readonly lit: number[];
  private readonly shade = new THREE.Color();
  private readonly spots: { x: number; y: number; z: number; floor: number; n: number }[] = [];
  private party = 0;

  constructor(scene: THREE.Scene, paint: PaintTexture, world: World) {
    this.world = world;
    const floors = RINK_LAND.hollows;
    this.lit = floors.map(() => 0);
    const posts: { x: number; y: number; z: number }[] = [];
    floors.forEach(({ x, y }, floor) => {
      const ring = Array.from({ length: POSTS }, (_, i) => {
        const angle = ((i + 0.5) / POSTS) * TAU;
        const [px, pz] = [x + Math.cos(angle) * RIM, y + Math.sin(angle) * RIM];
        // The way in stays open.
        return { x: px, z: pz, y: heightAt(px, pz), isOpen: outside(px, pz) < -30 };
      });
      ring.forEach((a, i) => {
        if (!a.isOpen) posts.push(a);
        const b = ring[(i + 1) % POSTS]!;
        if (a.isOpen || b.isOpen) return;
        for (let k = 0; k < LAMPS; k++) {
          const t = (k + 0.5) / LAMPS;
          const sag = 34 * 4 * t * (1 - t);
          this.spots.push({
            x: a.x + (b.x - a.x) * t,
            z: a.z + (b.z - a.z) * t,
            y: a.y + (b.y - a.y) * t + 92 - sag,
            floor,
            n: i * LAMPS + k,
          });
        }
      });
    });
    const place = new THREE.Matrix4();
    const poles = new THREE.InstancedMesh(postShape(), postStuff(), posts.length);
    posts.forEach(({ x, y, z }, i) => poles.setMatrixAt(i, place.makeTranslation(x, y - 6, z)));
    poles.castShadow = true;
    poles.computeBoundingSphere();
    this.lamps = new THREE.InstancedMesh(
      new THREE.SphereGeometry(8.5, 12, 9).scale(1, 1.2, 1),
      lampStuff(),
      this.spots.length,
    );
    this.glows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(74, 74),
      new THREE.MeshBasicMaterial({
        map: haloMap(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        // Haze added to what is only light would show its square.
        fog: false,
      }),
      this.spots.length,
    );
    this.spots.forEach(({ x, y, z }, i) => {
      this.lamps.setMatrixAt(i, place.makeTranslation(x, y, z));
      this.lamps.setColorAt(i, DULL);
      this.glows.setMatrixAt(i, place.makeRotationX(-0.75).setPosition(x, y, z + 6));
      this.glows.setColorAt(i, DULL);
    });
    this.lamps.computeBoundingSphere();
    this.glows.computeBoundingSphere();
    scene.add(poles, this.lamps, this.glows);
    this.tents(scene, paint);
  }

  update({ world, events, dt, time, calm }: Frame): void {
    const { round, which } = roundsOf(this.world);
    for (const { type } of events) if (type === 'hollow') this.party = 1;
    this.party = Math.max(0, this.party - dt / 5);
    const isYours = world.clearedAt[which]! >= 0;
    this.lit.forEach((lit, i) => {
      const wants = round && i === which ? (isYours ? 1 : 0.6) : 0.12;
      this.lit[i] = lit + (wants - lit) * (1 - Math.exp(-3 * dt));
    });
    this.spots.forEach(({ floor, n }, i) => {
      const own = LAMP_COLOURS[n % 5]!;
      const run = calm ? 0.6 : 0.5 + 0.5 * Math.sin(n * 0.9 - time * (isYours ? 11 : 2.6));
      const lit = this.lit[floor]! * (0.55 + 0.45 * run) * (1 + this.party);
      this.shade.copy(own).multiplyScalar(0.45 + 1.5 * lit);
      this.lamps.setColorAt(i, this.shade);
      this.glows.setColorAt(i, this.shade.copy(own).multiplyScalar(0.5 * lit * lit));
    });
    this.lamps.instanceColor!.needsUpdate = this.glows.instanceColor!.needsUpdate = true;
  }

  /** Little round tents, only where they hide nothing. */
  private tents(scene: THREE.Scene, paint: PaintTexture): void {
    const random = seededRandom(77);
    const placed: { x: number; y: number; size: number }[] = [];
    for (let tries = 0; tries < 6000 && placed.length < 64; tries++) {
      const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
      const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
      const size = 0.75 + random() * random() * 1.5;
      if (outside(x, y) < 95 + 90 * size) continue;
      if ([140, 260, 380].some((back) => outside(x, y - back * size) < 30)) continue;
      if (placed.some((o) => Math.hypot(o.x - x, o.y - y) < 150 * (o.size + size) * 0.62)) continue;
      placed.push({ x, y, size });
    }
    const [walls, stuff] = [tentShape(), tentStuff(paint)];
    const tents = new THREE.InstancedMesh(walls, stuff, placed.length);
    const at = new THREE.Matrix4();
    placed.forEach(({ x, y, size }, i) => {
      at.makeRotationY(random() * TAU)
        .scale(new THREE.Vector3(size, size, size))
        .setPosition(x, heightAt(x, y) - 14, y);
      tents.setMatrixAt(i, at);
      tents.setColorAt(i, tintColor(x, y));
    });
    tents.castShadow = tents.receiveShadow = true;
    tents.computeBoundingSphere();
    scene.add(tents);
  }
}

function postShape(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      [9, 0],
      [9, 8],
      [5, 12],
      [5, 96],
      [8, 99],
      [11, 106],
      [9, 114],
      [0.1, 118],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    12,
  );
}
function postStuff(): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'fair-post',
    vertex: { after: { common: 'varying vec3 vPost;', begin_vertex: 'vPost = position;' } },
    fragment: {
      after: {
        common: 'varying vec3 vPost;',
        color_fragment: `
  float wind = fract(atan(vPost.z, vPost.x) / 6.2831853 + vPost.y / 34.);
  diffuseColor.rgb = vPost.y > 97. ? vec3(1., .6, .12) : mix(vec3(1., .93, .82), vec3(.88, .06, .16), smoothstep(.46, .54, abs(wind - .5) * 2.));`,
      },
    },
  });
}
function lampStuff(): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'fair-lamp',
    fragment: {
      after: { lights_fragment_end: '  reflectedLight.indirectDiffuse += diffuseColor.rgb * .7;' },
    },
  });
}

let halo: THREE.DataTexture | undefined;
function haloMap(): THREE.DataTexture {
  if (halo) return halo.clone();
  const n = 32;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const far = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 15.5;
    const light = 255 * Math.max(0, 1 - far) ** 2.4;
    data.set([light, light, light, 255], i * 4);
  }
  halo = new THREE.DataTexture(data, n, n);
  halo.magFilter = halo.minFilter = THREE.LinearFilter;
  halo.needsUpdate = true;
  return halo;
}

/** A round wall, a roof that swings up to a point, a scalloped valance and a ball on top. */
function tentShape(): THREE.BufferGeometry {
  const outline = [
    [78, 0],
    [78, 62],
    [92, 60],
    [94, 72],
    [60, 98],
    [32, 128],
    [12, 166],
    [6, 184],
    [6, 188],
    [13, 194],
    [13, 206],
    [0.1, 214],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const shape = new THREE.LatheGeometry(outline, 48);
  const at = shape.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const far = Math.hypot(x, z);
    if (far < 90) continue;
    at.setY(i, y - 11 * Math.abs(Math.cos(Math.atan2(z, x) * 8)));
  }
  shape.computeVertexNormals();
  return shape;
}
function tentStuff(paint: PaintTexture): THREE.MeshPhysicalMaterial {
  return patchShader(porcelain('#ffffff'), {
    name: 'fair-tent',
    uniforms: paint.uniforms,
    vertex: {
      after: {
        common: `${PAINT_GLSL}\n${WAKES_NEEDS}\nvarying vec3 vTent;`,
        begin_vertex: `${WAKES}\nvTent = position;`,
      },
    },
    fragment: {
      after: {
        common: `${WAKES_NEEDS}\nvarying vec3 vTent;`,
        color_fragment: `
  float gore = smoothstep(.46, .54, abs(fract(atan(vTent.z, vTent.x) / 6.2831853 * 8.) - .5) * 2.);
  vec3 cream = vec3(1., .93, .82);
  vec3 dull = mix(vec3(1., .83, .6), vec3(1., .72, .56), gore);
  vec3 bright = mix(cream, diffuseColor.rgb, gore);
  bright = mix(bright, vec3(1., .62, .14), step(186., vTent.y));
  diffuseColor.rgb = mix(dull, bright, vWake);`,
        lights_fragment_end: '  reflectedLight.indirectDiffuse += diffuseColor.rgb * .14;',
      },
    },
  });
}
