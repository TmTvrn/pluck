// What moves when you play with it at home: bells that nod, cushions that give, marbles that roll, the charms turning on
// their shelf, and the light in the doorways.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp } from '../../../math/index.ts';
import { patchShader } from '../../../view/materials/index.ts';
import { heightAt } from '../../../white/model/index.ts';
import type { Frame, Part } from '../../../white/view/index.ts';
import { INK, TIME, awake, charmToy } from '../../../white/view/index.ts';
import { joined } from '../../story/wave.ts';
import type { Home } from '../home.ts';
import { SEATS, SHELF } from '../land.ts';
import { PALE, PALE_GLSL, pales } from './pale.ts';
import { ball, glazed, tintOf, turned } from './shapes.ts';
import { facing } from './stands.ts';

const POST = 26;

export class Toys implements Part {
  private readonly home: () => Home;
  private readonly caps: THREE.InstancedMesh;
  private readonly cushions: THREE.InstancedMesh;
  private readonly marbles: THREE.InstancedMesh;
  private readonly beads: THREE.InstancedMesh;
  private readonly rolled: { turn: THREE.Quaternion; x: number; y: number }[] = [];
  private readonly at = new THREE.Object3D();
  private readonly axis = new THREE.Vector3();
  private readonly step = new THREE.Quaternion();
  private readonly uNear = { value: SEATS.map(() => 0) };
  private readonly uCalm = { value: 0 };

  constructor(scene: THREE.Scene, home: () => Home, open: readonly string[], found: readonly string[]) {
    this.home = home;
    const { bells, cushions, marbles } = home();
    const posts = new THREE.InstancedMesh(
      joined([
        [
          turned([
            [21, -10],
            [21, 1],
            [15, 5],
            [6, 9],
            [4.6, POST],
            [0, POST + 2],
          ]),
          '#fff6e6',
        ],
      ]),
      glazed(),
      bells.length,
    );
    this.caps = new THREE.InstancedMesh(
      joined([
        [
          turned(
            [
              [25, -4],
              [27, -2],
              [25, 2],
              [20, 10],
              [17, 20],
              [10, 28],
              [0, 30],
            ],
            40,
          ),
          '#ffffff',
        ],
        [
          turned(
            [
              [23, -3],
              [18, 8],
              [0, 20],
            ],
            32,
          ),
          '#c9b8d6',
        ],
        [new THREE.TorusGeometry(21.6, 1.7, 8, 40).rotateX(Math.PI / 2).translate(0, 7, 0), '#fff1c9'],
        [ball(5.6, 14).translate(0, 32, 0), '#ffd23a'],
        [ball(5, 12).translate(0, -4, 0), '#ffd23a'],
      ]),
      glazed(),
      bells.length,
    );
    bells.forEach((bell, i) => {
      this.at.position.set(bell.x, heightAt(bell.x, bell.y), bell.y);
      this.at.updateMatrix();
      posts.setMatrixAt(i, this.at.matrix);
      this.caps.setColorAt(i, tintOf(Math.round((i / (bells.length - 1)) * 8) / 2));
    });
    this.cushions = new THREE.InstancedMesh(cushion(), glazed(), cushions.length);
    ['#ff6f7d', '#8f63f2'].forEach((colour, i) => this.cushions.setColorAt(i, new THREE.Color(colour)));
    this.marbles = new THREE.InstancedMesh(ball(1, 36), swirled(), marbles.length);
    ['#ff4658', '#ffb51c', '#1fc987', '#2b8dff', '#9a5cff'].forEach((colour, i) =>
      this.marbles.setColorAt(i, new THREE.Color(colour)),
    );
    marbles.forEach(({ x, y }, i) =>
      this.rolled.push({ turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(i, i * 2, 0)), x, y }),
    );
    // A few drops of light on their way into the gate your journey goes on through.
    this.beads = new THREE.InstancedMesh(ball(1, 12), awake('#fff1c9'), 12);
    (this.beads.material as THREE.MeshPhysicalMaterial).emissive.set('#ffb51c').multiplyScalar(0.7);
    const next = home().gates.find(({ isNext }) => isNext);
    this.beads.visible = !!next;
    for (const mesh of [posts, this.caps, this.cushions, this.marbles, this.beads]) {
      mesh.castShadow = mesh !== this.beads;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    const shelf = charmsOn(found);
    if (shelf) scene.add(shelf);
    const doors = this.doors(open, next?.seat.land);
    if (doors) scene.add(doors);
  }

  /** The way through: colour going round and in. */
  private doors(open: readonly string[], next?: string): THREE.Mesh | undefined {
    const discs = SEATS.flatMap((seat, i) => {
      if (!open.includes(seat.land)) return [];
      const disc = new THREE.CircleGeometry(48, 40).translate(0, 56, -1);
      const count = disc.getAttribute('position').count;
      const tint = tintOf(seat.tint);
      const [colours, about]: [number[], number[]] = [[], []];
      const place = disc.getAttribute('position');
      for (let k = 0; k < count; k++) {
        colours.push(tint.r, tint.g, tint.b);
        about.push(place.getX(k) / 48, (place.getY(k) - 56) / 48, i, seat.land === next ? 1 : 0);
      }
      disc.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
      disc.setAttribute('aDoor', new THREE.Float32BufferAttribute(about, 4));
      const { x, y } = seat.gate;
      return [
        disc
          .rotateY(facing(seat))
          .scale(1.12, 1.12, 1.12)
          .translate(x, heightAt(x, y) - 8, y),
      ];
    });
    if (!discs.length) return undefined;
    const light = patchShader(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), {
      name: 'home-doors',
      uniforms: { uTime: TIME, uNear: this.uNear, uCalm: this.uCalm, uPale: PALE },
      vertex: {
        after: { common: 'attribute vec4 aDoor; varying vec4 vDoor;', begin_vertex: 'vDoor = aDoor;' },
      },
      fragment: {
        after: {
          common: `varying vec4 vDoor; uniform float uTime, uCalm, uNear[${SEATS.length}];${PALE_GLSL}`,
          color_fragment: `
  float r = length(vDoor.xy);
  float a = atan(vDoor.y, vDoor.x);
  float near = uNear[int(vDoor.z + .5)];
  float t = uTime * mix(1., .3, uCalm) + vDoor.z * 2.1;
  float arms = sin(a * 3. + 7. * sqrt(r) + t * 1.6);
  float fine = sin(a * 5. - 13. * sqrt(r) + t * 1.1);
  vec3 deep = diffuseColor.rgb * diffuseColor.rgb * .55;
  vec3 lit = mix(diffuseColor.rgb, vec3(1., .95, .82), .42);
  vec3 col = mix(deep, diffuseColor.rgb, smoothstep(-.5, .35, arms));
  col = mix(col, lit, smoothstep(.45, .95, arms + .3 * fine));
  float heart = smoothstep(.62, .0, r) * (.55 + .45 * near + .3 * vDoor.w * (.6 + .4 * sin(uTime * 2.6)));
  col = mix(col, vec3(1., .97, .88), heart);
  // Glass thickness at the rim.
  col *= mix(1., .55, smoothstep(.72, 1., r));
  diffuseColor.rgb = paled(col * (1. + .25 * near), uPale[int(vDoor.z + .5)]);`,
        },
      },
    });
    return new THREE.Mesh(mergeGeometries(discs), light);
  }

  update({ time, calm }: Frame): void {
    const { at } = this;
    const home = this.home();
    this.uCalm.value = calm ? 1 : 0;
    home.gates.forEach(({ near }, i) => (this.uNear.value[i] = near));
    home.bells.forEach(({ x, y, since, force, way }, i) => {
      const swing = force * 0.62 * Math.exp(-1.7 * since) * Math.sin(since * 15) * (calm ? 0.4 : 1);
      const jump = force * 0.16 * Math.exp(-5 * since) * Math.sin(since * 30);
      at.position.set(x, heightAt(x, y) + POST, y);
      at.quaternion.setFromAxisAngle(this.axis.set(Math.sin(way), 0, -Math.cos(way)), -swing);
      at.scale.set(1 - jump, 1 + jump, 1 - jump);
      at.updateMatrix();
      this.caps.setMatrixAt(i, at.matrix);
    });
    home.cushions.forEach(({ x, y, since, held }, i) => {
      const spring = Math.exp(-4.5 * since) * Math.sin(since * 24) * 0.42;
      const high = held >= 0 ? 1 - 0.62 * clamp(held / 0.1, 0, 1) : 1 + spring;
      at.position.set(x, heightAt(x, y) - 2, y);
      at.quaternion.identity();
      at.scale.set(1 / Math.sqrt(high), high, 1 / Math.sqrt(high));
      at.updateMatrix();
      this.cushions.setMatrixAt(i, at.matrix);
    });
    home.marbles.forEach(({ x, y, r }, i) => {
      const it = this.rolled[i]!;
      const [dx, dy] = [x - it.x, y - it.y];
      const far = Math.hypot(dx, dy);
      if (far > 0.01 && far < 200)
        it.turn.premultiply(this.step.setFromAxisAngle(this.axis.set(dy / far, 0, -dx / far), far / r));
      [it.x, it.y] = [x, y];
      at.position.set(x, heightAt(x, y) + r - 2, y);
      at.quaternion.copy(it.turn);
      at.scale.setScalar(r);
      at.updateMatrix();
      this.marbles.setMatrixAt(i, at.matrix);
    });
    const next = home.gates.find(({ isNext }) => isNext);
    if (next) this.stream(next.seat, time, next.near);
    for (const { instanceMatrix } of [this.caps, this.cushions, this.marbles, this.beads])
      instanceMatrix.needsUpdate = true;
  }

  private stream(seat: (typeof SEATS)[number], time: number, near: number): void {
    const { at } = this;
    const { x, y } = seat.gate;
    const yaw = facing(seat);
    const low = heightAt(x, y);
    for (let i = 0; i < this.beads.count; i++) {
      const t = (time * 0.42 + i / this.beads.count) % 1;
      const angle = i * 2.4 + t * 5;
      const out = (92 + 26 * near) * (1 - t) ** 0.8;
      const ahead = 70 * Math.sin(Math.PI * (1 - t)) * (1 - t);
      const [side, up] = [Math.cos(angle) * out, Math.sin(angle) * out * 0.8];
      at.position.set(
        x + Math.cos(yaw) * side + Math.sin(yaw) * ahead,
        low + 54 + Math.abs(up) * (up < 0 ? -0.4 : 1),
        y - Math.sin(yaw) * side + Math.cos(yaw) * ahead,
      );
      at.quaternion.identity();
      at.scale.setScalar(5.6 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.02)) * (1.2 - 0.5 * t));
      at.updateMatrix();
      this.beads.setMatrixAt(i, at.matrix);
    }
  }
}

/** Plump, with piping round its middle, a button, and four stitched tucks. */
function cushion(): THREE.BufferGeometry {
  const body = turned(
    [
      [34, -6],
      [42, 2],
      [45, 12],
      [42, 23],
      [30, 30],
      [14, 29],
      [5, 25],
      [0, 24],
    ],
    64,
  );
  const place = body.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
    const tuck = 1 + 0.05 * Math.cos(Math.atan2(z, x) * 8);
    place.setXYZ(i, x * tuck, y * (1 + (tuck - 1) * 0.9), z * tuck);
  }
  body.computeVertexNormals();
  return joined([
    [body, '#ffffff'],
    [new THREE.TorusGeometry(45, 3, 10, 64).rotateX(Math.PI / 2).translate(0, 12, 0), '#ffe08a'],
    [ball(6.5, 14).scale(1, 0.6, 1).translate(0, 26, 0), '#ffe08a'],
  ]);
}

/** Glass with a twist of cream and ink in it. */
function swirled(): THREE.MeshPhysicalMaterial {
  const glass = pales(awake('#ffffff'));
  Object.assign(glass, { normalMap: null, roughnessMap: null, roughness: 0.06 });
  const ink = new THREE.Color(INK);
  return patchShader(glass, {
    name: 'home-marble',
    vertex: { after: { common: 'varying vec3 vBall;', begin_vertex: 'vBall = position;' } },
    fragment: {
      after: {
        common: 'varying vec3 vBall;',
        color_fragment: `
  float turn = atan(vBall.z, vBall.x) + vBall.y * 2.6;
  float band = sin(turn * 2.);
  float soft = fwidth(band) + .04;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .95, .84), smoothstep(.35 - soft, .35 + soft, band));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${ink.r.toFixed(3)}, ${ink.g.toFixed(3)}, ${ink.b.toFixed(3)}), smoothstep(.86 - soft, .86 + soft, band));`,
      },
    },
  });
}

/** The charms you have found, in the order of the shelf: one piece, each turning about itself. */
function charmsOn(found: readonly string[]): THREE.Mesh | undefined {
  const all = found.slice(0, SHELF.length).map((id, i) => {
    const shape = charmToy(id).geometry.clone();
    const { x, y } = SHELF[i]!;
    shape.computeBoundingBox();
    const size = 1.35;
    const high = heightAt(x, y) + 12 - shape.boundingBox!.min.y * size;
    const about = new Float32Array(shape.getAttribute('position').count * 4);
    for (let k = 0; k < about.length; k += 4) about.set([x, high, y, i], k);
    shape.setAttribute('aSpot', new THREE.BufferAttribute(about, 4));
    return shape.scale(size, size, size);
  });
  if (!all.length) return undefined;
  const glaze = patchShader(glazed(), {
    name: 'home-charms',
    uniforms: { uTime: TIME },
    vertex: {
      after: {
        common: `attribute vec4 aSpot; uniform float uTime;
mat2 spun() { float a = .55 * sin(uTime * .7 + aSpot.w * 1.3); return mat2(cos(a), sin(a), -sin(a), cos(a)); }`,
        beginnormal_vertex: 'objectNormal.xz = spun() * objectNormal.xz;',
        begin_vertex: `transformed.xz = spun() * transformed.xz;
  transformed += aSpot.xyz + vec3(0., 3. + 3. * sin(uTime * 1.9 + aSpot.w), 0.);`,
      },
    },
  });
  const mesh = new THREE.Mesh(mergeGeometries(all), glaze);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  return mesh;
}
