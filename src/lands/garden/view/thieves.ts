// The garden's own thieves: a puffball that must sneeze, a gardener shut up in its petals, and a seed under its parasol.
import * as THREE from 'three';
import { TAU, clamp } from '../../../math/index.ts';
import type { Foe, World } from '../../../engine/model/index.ts';
import { heightAt } from '../../../engine/model/index.ts';
import { FOES } from '../../../engine/sim/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, awake, glow, thiefExtras } from '../../../engine/view/index.ts';
import type { Mind } from '../sim/index.ts';
import { GARDENER, KITE, SNEEZER, laneOf, mindOf, toysOf } from '../sim/index.ts';
import { ball, dyed, skin, stem, together } from './forms.ts';

const CREAM = '#fff4e2';

/** A round cream body on a dark foot, its back full of seeds on little stalks. It faces +x. */
const puffShape = (): THREE.BufferGeometry => {
  const parts = [
    dyed(ball(29, [0, 31, 0], [1, 0.95, 1], 28), (_x, y) => (y < 9 ? INK : CREAM)),
    dyed(ball(6.5, [22, 24, -14], [0.6, 0.7, 1], 10), '#ff8fa8'),
    dyed(ball(6.5, [22, 24, 14], [0.6, 0.7, 1], 10), '#ff8fa8'),
  ];
  for (let i = 0; i < 34; i++) {
    const high = 1 - ((i + 0.5) / 34) * 1.35;
    const angle = i * 2.39996;
    const flat = Math.sqrt(Math.max(0, 1 - high * high));
    const [x, y, z] = [Math.cos(angle) * flat, high, Math.sin(angle) * flat];
    // Not over its face.
    if (x > 0.5 && y < 0.62) continue;
    const far = (v: number): readonly [number, number, number] => [
      x * (27 + 13 * v),
      31 + y * (26 + 13 * v),
      z * (27 + 13 * v),
    ];
    const [tx, ty, tz] = far(1);
    parts.push(
      dyed(stem(far, 1.5, 1, 4, 1), '#cdb8ff'),
      dyed(ball(5.8, [tx, ty, tz], [1, 1, 1], 8), i % 3 ? '#8f5bff' : '#c5a2ff'),
    );
  }
  return together(parts);
};

/** Shut: a fat bud of overlapping petals with a dark slit to peep through, and two leaves on top like a hat. */
const shellShape = (): THREE.BufferGeometry => {
  const petals = skin(60, 22, (u, v) => {
    const angle = u * TAU;
    const row = Math.min(2, Math.floor(v * 3));
    const inRow = v * 3 - row;
    const lobe = Math.cos((u * 6 + row * 0.5) * TAU);
    // Every row stands out over the one below it.
    const out = 29 + 5.5 * inRow ** 2 * (0.65 + 0.35 * lobe) - row * 0.6;
    const phi = Math.PI * (1 - v);
    return [
      Math.cos(angle) * Math.sin(phi) * out,
      29 + Math.cos(phi) * out * 0.95,
      Math.sin(angle) * Math.sin(phi) * out,
    ];
  });
  const parts = [
    dyed(petals, (_x, y, _z, u, v) => {
      if (y < 6) return INK;
      const inRow = v * 3 - Math.min(2, Math.floor(v * 3));
      const lobe = Math.cos((u * 6 + Math.min(2, Math.floor(v * 3)) * 0.5) * TAU);
      return inRow > 0.74 + 0.14 * lobe ? '#ffd9a0' : inRow > 0.4 ? '#ff7a3d' : '#e8491d';
    }),
    dyed(ball(15, [20, 31, 0], [0.85, 0.42, 1.35], 14), INK),
  ];
  for (const side of [-1, 1])
    parts.push(
      dyed(
        skin(4, 6, (u, v) => {
          const half = 8 * Math.sin(Math.PI * (0.1 + 0.9 * v)) * (u * 2 - 1);
          return [half, 57 + 13 * Math.sin(v * 2.2), side * (2 + 25 * v)];
        }),
        '#2fae5b',
      ),
    );
  return together(parts);
};

/** Open, on its back: a dish of petals with a round cream belly in it, and four short legs in the air. */
const bellyShape = (): THREE.BufferGeometry => {
  const dish = skin(48, 9, (u, v) => {
    const angle = u * TAU;
    const lobe = Math.abs(Math.cos(angle * 3));
    const r = 6 + 34 * v ** 0.7 + 12 * v ** 3 * lobe;
    return [Math.cos(angle) * r, 3 + 17 * v * v - 7 * v ** 6 * lobe, Math.sin(angle) * r];
  });
  const parts = [
    dyed(dish, (_x, _y, _z, _u, v) => (v > 0.88 ? '#ffd9a0' : v > 0.5 ? '#ff7a3d' : '#e8491d')),
    dyed(ball(24, [0, 21, 0], [1, 0.82, 1], 20), CREAM),
    dyed(ball(5, [10, 37, -11], [1, 0.7, 1], 8), '#ff8fa8'),
    dyed(ball(5, [10, 37, 11], [1, 0.7, 1], 8), '#ff8fa8'),
  ];
  for (const [x, z] of [
    [-13, -14],
    [-13, 14],
    [13, -19],
    [13, 19],
  ] as const)
    parts.push(
      dyed(
        stem((v) => [x * (1 + 0.5 * v), 33 + 15 * v, z * (1 + 0.5 * v)], 4.4, 3.4, 7, 3),
        CREAM,
      ),
      dyed(ball(5.4, [x * 1.55, 49, z * 1.55], [1, 0.8, 1], 8), INK),
    );
  return together(parts);
};

/** A drop of porcelain that hangs on three threads under a ribbed parasol. */
const kiteShape = (): THREE.BufferGeometry => {
  const roof = skin(48, 8, (u, v) => {
    const angle = u * TAU;
    const rib = Math.abs(Math.cos(angle * 4));
    const phi = v * 1.2;
    const r = 52 * Math.sin(phi) * (1 - 0.07 * v * (1 - rib));
    return [Math.cos(angle) * r, 66 - 36 * (1 - Math.cos(phi)) + 5 * v * v * rib, Math.sin(angle) * r];
  });
  const body = skin(20, 12, (u, v) => {
    const angle = u * TAU;
    const r = 19 * Math.sin(Math.PI * v ** 0.72);
    return [Math.cos(angle) * r, 34 * v - 22, Math.sin(angle) * r];
  });
  const parts = [
    dyed(roof, (_x, _y, _z, u, v) => {
      const gore = Math.floor(u * 8 + 0.5) % 2;
      return v > 0.9 ? '#ffffff' : gore ? '#22b3d6' : CREAM;
    }),
    dyed(ball(5, [0, 68, 0], [1, 1.2, 1], 8), '#ffc21e'),
    dyed(body, (_x, y) => (y < -13 ? INK : CREAM)),
  ];
  for (let i = 0; i < 4; i++) {
    const angle = ((i + 0.5) / 4) * TAU;
    parts.push(
      dyed(
        stem((v) => [Math.cos(angle) * 40 * v, 10 + 43 * v, Math.sin(angle) * 40 * v], 0.9, 0.9, 4, 1),
        INK,
      ),
    );
  }
  return together(parts);
};

interface Look3 {
  group: THREE.Group;
  /** What leans, squashes and turns: everything but the marks on the floor. */
  body: THREE.Group;
  main: THREE.Mesh;
  belly?: THREE.Mesh;
  hot: THREE.Mesh;
  mark: THREE.Mesh;
  stars: THREE.Mesh;
  reach?: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  jolt: number;
  roll: number;
  high: number;
}

/** What a sneeze will do, on the floor: how far it blows, and the lanes its seeds will take. */
function reachMark(x: number, y: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  // It never leaves its spot, so the mark can follow the ground there, up the banks as well: all of it always shows.
  const floor = new THREE.RingGeometry(0.01, SNEEZER.blows, 72, 14).rotateX(-Math.PI / 2);
  const place = floor.getAttribute('position');
  for (let i = 0; i < place.count; i++) place.setY(i, heightAt(x + place.getX(i), y + place.getZ(i)) + 7);
  return new THREE.Mesh(
    floor,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uT: { value: 0 }, uLocked: { value: 0 }, uAngle: { value: 0 } },
      vertexShader: `varying vec2 vAt; void main() { vAt = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec2 vAt; uniform float uT; uniform float uLocked; uniform float uAngle;
        void main() {
          float r = length(vAt), far = r / ${SNEEZER.blows.toFixed(1)};
          float edge = 1. - smoothstep(4., 6., abs(r - ${(SNEEZER.blows - 8).toFixed(1)}));
          /* It fills up from the middle: when it is full, out it comes. */
          float fill = step(far, uT) * .2;
          float turn = fract((atan(vAt.y, vAt.x) - uAngle) / 6.2831853 * ${SNEEZER.seeds}.) - .5;
          float across = abs(turn) / ${SNEEZER.seeds}. * 6.2831853 * r;
          float lane = (1. - smoothstep(10., 12., across)) * step(46., r) * step(.18, fract(r / 46. - uT * 3.));
          float line = max(edge, lane * (.45 + .55 * uLocked));
          vec3 colour = mix(vec3(1., .72, .3), vec3(1., .34, .02), max(uLocked, line * .7));
          gl_FragColor = vec4(colour, max(line * .85, fill));
          #include <colorspace_fragment>
        }`,
    }),
  );
}

const MOST = 40;
const SPARK = new THREE.SphereGeometry(1, 12, 9);

export class GardenThieves implements Part {
  private readonly scene: THREE.Scene;
  private readonly shown = new Map<number, Look3>();
  private readonly shapes = {
    sneezer: puffShape(),
    gardener: shellShape(),
    belly: bellyShape(),
    kite: kiteShape(),
  };
  private readonly glaze = awake('#ffffff');
  private readonly eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), awake(INK), MOST);
  /** A spark of light in each eye, and white round those that look out of the dark. */
  private readonly whites = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    MOST * 2,
  );
  private readonly shades = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#0b2b26', transparent: true, opacity: 0.32, depthWrite: false }),
    MOST,
  );
  private readonly matrix = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private readonly place = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly size = new THREE.Vector3();
  private readonly euler = new THREE.Euler();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.glaze.vertexColors = true;
    this.glaze.side = THREE.DoubleSide;
    for (const mesh of [this.eyes, this.whites, this.shades]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
    }
  }

  *rehearse(): Iterable<THREE.Object3D> {
    for (const kind of ['sneezer', 'gardener', 'kite'] as const) yield this.build(kind, { x: 0, y: 0 }).group;
  }

  update({ world, events, focus, time, dt }: Frame): void {
    const toys = toysOf(world);
    const live = new Set<number>();
    for (const { type, x, y } of events)
      if (type === 'foe-hit' || type === 'foe-block' || type === 'clash')
        for (const foe of world.foes)
          if (Math.hypot(foe.x - x, foe.y - y) < 60) {
            const look = this.shown.get(foe.id);
            if (look) look.jolt = 1;
          }
    this.eyes.count = this.whites.count = this.shades.count = 0;
    for (const foe of world.foes) {
      if (foe.kind !== 'sneezer' && foe.kind !== 'gardener' && foe.kind !== 'kite') continue;
      live.add(foe.id);
      const isNear = Math.abs(foe.x - focus.x) < 1500 && Math.abs(foe.y - focus.y) < 1150;
      let look = this.shown.get(foe.id);
      if (!isNear) {
        if (look) look.group.visible = false;
        continue;
      }
      look ??= this.make(foe);
      look.group.visible = true;
      look.jolt *= Math.exp(-7 * dt);
      const mind = mindOf(toys, foe.id);
      if (foe.kind === 'sneezer') this.puff(world, foe, look, time);
      else if (foe.kind === 'gardener') this.tend(world, foe, look, mind, time, dt);
      else this.hang(world, foe, look, time);
    }
    for (const [id, look] of this.shown) {
      if (live.has(id)) continue;
      this.scene.remove(look.group);
      look.reach?.material.dispose();
      look.reach?.geometry.dispose();
      this.shown.delete(id);
    }
    for (const mesh of [this.eyes, this.whites, this.shades]) mesh.instanceMatrix.needsUpdate = true;
  }

  private make(foe: Foe): Look3 {
    const look = this.build(foe.kind as 'sneezer' | 'gardener' | 'kite', foe.home);
    this.scene.add(look.group);
    this.shown.set(foe.id, look);
    return look;
  }

  private build(kind: 'sneezer' | 'gardener' | 'kite', home: { x: number; y: number }): Look3 {
    const main = new THREE.Mesh(this.shapes[kind], this.glaze);
    const body = new THREE.Group();
    const { mark, stars } = thiefExtras();
    const hot = new THREE.Mesh(SPARK, glow('#ff6a28', 2));
    const group = new THREE.Group();
    main.castShadow = main.receiveShadow = true;
    body.add(main, hot);
    group.add(body, mark, stars);
    const look: Look3 = { group, body, main, hot, mark, stars, jolt: 0, roll: 0, high: 0 };
    if (kind === 'gardener') {
      look.belly = new THREE.Mesh(this.shapes.belly, this.glaze);
      look.belly.castShadow = look.belly.receiveShadow = true;
      body.add(look.belly);
    }
    if (kind === 'sneezer') {
      look.reach = reachMark(home.x, home.y);
      group.add(look.reach);
    }
    return look;
  }

  /** What they all do: pop up, jump when they see you, reel when they are hit. */
  private stand(foe: Foe, { group, stars, body }: Look3, time: number, crown: number): void {
    const isRising = foe.mood === 'rising';
    const rise = isRising ? clamp(foe.since / FOES.rise, 0, 1) : 1;
    const out = isRising ? -90 * Math.exp(-6 * rise) * Math.cos(8 * rise) : 0;
    const hop = (since: number, lasts: number, high: number): number =>
      since > 0 && since < lasts ? high * Math.sin((Math.PI * since) / lasts) : 0;
    const seen = foe.alert - (-foe.id % 4) * 0.07;
    const jump = hop(seen, 0.36, 34) + hop(FOES.fright - foe.fright, 0.34, foe.fright > 0 ? 40 : 0);
    const tremble = foe.fright > 0 ? 2.5 * Math.sin(time * 70 + foe.id) : 0;
    group.position.set(foe.x, isRising && foe.since <= 0 ? -200 : 0, foe.y);
    body.position.set(tremble, out + jump, 0);
    stars.visible = foe.mood === 'dizzy';
    stars.position.y = crown + 4 * Math.sin(time * 11);
    stars.rotation.y = -time * 7;
  }

  private puff(world: World, foe: Foe, look: Look3, time: number): void {
    const { body, hot, mark } = look;
    this.stand(foe, look, time, 62);
    mark.visible = false;
    const { tickled } = mindOf(toysOf(world), foe.id);
    const isDizzy = foe.mood === 'dizzy';
    const t = foe.mood === 'warning' ? clamp(foe.since / SNEEZER.warn, 0, 1) : 0;
    const since = isDizzy ? foe.since - (FOES.dizzy - SNEEZER.flat) : 9;
    // In goes the air, up it swells and holds it; then everything at once, and it lies there like an empty bag.
    const swell = 0.5 * t ** 0.7 + 0.03 * Math.sin(time * 60) * t * t;
    const out = Math.max(0, 1 - since / 0.16);
    const flat = isDizzy
      ? 0.42 * (1 - Math.exp(-14 * since)) * clamp((SNEEZER.flat - since) / 0.35, 0, 1)
      : 0;
    const giggle = 0.05 * clamp(tickled / SNEEZER.tickles, 0, 1) * Math.sin(time * 38);
    const squash = 0.2 * look.jolt * Math.cos(look.jolt * 9) + giggle;
    body.scale.set(
      1 + swell + flat * 0.55 + squash + 0.3 * out,
      1 + swell * 0.92 - flat - squash - 0.1 * out,
      1 + swell + flat * 0.55 + squash,
    );
    const watch = Math.atan2(world.top.y - foe.y, world.top.x - foe.x);
    // Its head goes back as it breathes in, and jerks forward.
    const nod = 0.42 * t - 0.75 * out * (since < 0.2 ? 1 : 0);
    body.rotation.set(0, -watch, nod + (isDizzy ? 0.12 * Math.sin(time * 7) : 0), 'YXZ');
    // Its nose: a bead that glows hotter the nearer it comes.
    hot.position.set(30, 31, 0);
    hot.scale.setScalar(4.2 + 5.5 * t + 0.35 * tickled);
    const { reach } = look;
    if (reach) {
      reach.visible = t > 0;
      const { uT, uLocked, uAngle } = reach.material.uniforms;
      uT!.value = t;
      uLocked!.value = foe.since > SNEEZER.warn - SNEEZER.locked ? 1 : 0;
      uAngle!.value = laneOf(foe, 0) - Math.PI / SNEEZER.seeds;
    }
    const shut = t > 0.25 ? 0.16 : isDizzy ? 0.3 : this.blink(foe, time);
    this.look(look, 25, 37, 9.5, shut, foe.fright > 0);
  }

  private tend(world: World, foe: Foe, look: Look3, mind: Mind, time: number, dt: number): void {
    const { body, hot, mark, main, belly } = look;
    this.stand(foe, look, time, 68);
    const isOpen = foe.mood === 'dizzy';
    main.visible = !isOpen;
    belly!.visible = isOpen;
    const speed = Math.hypot(foe.vx, foe.vy);
    const wind = foe.mood === 'warning' ? clamp(foe.since / GARDENER.warn, 0, 1) : 0;
    const squash = 0.2 * look.jolt * Math.cos(look.jolt * 9);
    const isRolling = foe.mood === 'charging';
    look.roll = isRolling ? look.roll + (speed / 30) * dt : look.roll * Math.exp(-9 * dt);
    if (isRolling && look.roll > TAU) look.roll -= TAU;
    const way = isRolling ? Math.atan2(foe.vy, foe.vx) : foe.angle;
    body.scale.set(1 + squash + 0.16 * wind, 1 - squash - 0.22 * wind, 1 + squash + 0.16 * wind);
    if (isOpen) {
      // Up, over, and down on its back; then it kicks.
      const air = mind.tossed >= 0 ? clamp(mind.tossed / 0.6, 0, 1) : 1;
      const kick = air >= 1 ? 0.2 : 0;
      body.position.y += 150 * 4 * air * (1 - air);
      body.rotation.set(
        kick * Math.sin(time * 17 + foe.id),
        -foe.angle,
        kick * Math.cos(time * 14) + (1 - air) * -TAU,
        'YXZ',
      );
    } else {
      // Rolling, it turns over round its middle. Walking, it waddles.
      const waddle = 0.1 * Math.sin(time * 9 + foe.id) * clamp(speed / 120, 0, 1);
      const tremble = wind > 0.6 ? 0.06 * Math.sin(time * 60) : 0;
      body.rotation.set(waddle + tremble, -way, -look.roll - 0.22 * wind, 'YXZ');
      const lift = 29 * (1 - Math.cos(look.roll));
      body.position.x -= Math.cos(way) * 29 * Math.sin(look.roll);
      body.position.z -= Math.sin(way) * 29 * Math.sin(look.roll);
      body.position.y += lift;
    }
    hot.visible = !isOpen;
    hot.position.set(0, 60, 0);
    hot.scale.setScalar(4.5 + 6 * wind);
    mark.visible = foe.mood === 'warning';
    if (mark.visible) {
      const isLocked = foe.since > GARDENER.warn - GARDENER.locked;
      mark.position.y = 8;
      mark.rotation.y = -foe.angle;
      mark.scale.set(130 + 380 * Math.min(1, wind * 1.4), 1, isLocked ? 1 : 0.35 + 0.5 * wind);
      (mark.material as THREE.MeshBasicMaterial).opacity = isLocked ? 0.95 : 0.35 + 0.3 * wind;
    }
    if (isOpen) this.look(look, 9, 41, 8, 0.45, foe.fright > 0);
    else {
      const watch = Math.atan2(world.top.y - foe.y, world.top.x - foe.x) - way;
      const glance = clamp(Math.sin(watch), -1, 1) * 4;
      this.look(look, 32, 32, 8.5, this.blink(foe, time), foe.fright > 0, true, glance);
    }
  }

  private hang(world: World, foe: Foe, look: Look3, time: number): void {
    const { body, hot, mark } = look;
    this.stand(foe, look, time, 172);
    mark.visible = false;
    const t = foe.mood === 'warning' ? clamp(foe.since / KITE.warn, 0, 1) : 0;
    const rattle = t * Math.sin(time * 52) * 0.13;
    body.position.y += 92 + 9 * Math.sin(time * 2.2 + foe.id) - 14 * t;
    // A bolt went by below: up it bobs, eyes wide. You will not get it from down there.
    const { tickled } = mindOf(toysOf(world), foe.id);
    body.position.y += 52 * Math.sin(Math.min(1, tickled * 1.25) * Math.PI * 0.5);
    const squash = 0.2 * look.jolt * Math.cos(look.jolt * 9);
    body.scale.set(1 + squash + 0.1 * t, 1 - squash - 0.12 * t, 1 + squash + 0.1 * t);
    body.rotation.set(
      0.13 * Math.sin(time * 1.7 + foe.id) + clamp(foe.vy / 700, -0.4, 0.4),
      0,
      rattle + 0.13 * Math.cos(time * 1.4 + foe.id) - clamp(foe.vx / 700, -0.4, 0.4),
      'ZXY',
    );
    // What it is about to drop swells under it.
    hot.position.set(0, -24, 0);
    hot.scale.setScalar(3.5 + 8 * t);
    const watch = Math.atan2(world.top.y - foe.y, world.top.x - foe.x);
    look.main.rotation.y = 0;
    this.look(
      look,
      15,
      0,
      7.5,
      this.blink(foe, time),
      foe.fright > 0 || t > 0.3 || tickled > 0,
      false,
      0,
      watch,
    );
    // It is up in the air: its shade on the floor says where.
    this.matrix.makeScale(36, 1, 36).setPosition(foe.x, 7, foe.y);
    this.shades.setMatrixAt(this.shades.count++, this.matrix);
  }

  private blink(foe: Foe, time: number): number {
    return 1 - 0.85 * Math.max(0, Math.cos(time * 2.3 + foe.id)) ** 40;
  }

  /** Two eyes on the front of a body, `out` from its middle, `high` up, `apart` from each other, `open` 0..1. */
  private look(
    { body }: Look3,
    out: number,
    high: number,
    apart: number,
    open: number,
    isWide: boolean,
    inDark = false,
    glance = 0,
    toward = 0,
  ): void {
    if (this.eyes.count + 2 > MOST) return;
    body.updateWorldMatrix(true, false);
    const [cx, sx] = [Math.cos(toward), Math.sin(toward)];
    for (const side of [-1, 1]) {
      const z = side * apart + glance;
      const put = (x: number, y: number, dz: number, r: readonly [number, number, number]): THREE.Matrix4 => {
        this.place.set(cx * x - sx * (z + dz), y, sx * x + cx * (z + dz));
        this.turn.setFromEuler(this.euler.set(0, -toward, 0));
        this.local.compose(this.place, this.turn, this.size.set(...r));
        return this.matrix.multiplyMatrices(body.matrixWorld, this.local);
      };
      const tall = (isWide ? 9.5 : 7.5) * open;
      if (inDark) this.whites.setMatrixAt(this.whites.count++, put(out - 1, high, 0, [3, tall, 6]));
      const pupil: readonly [number, number, number] = inDark ? [3, tall * 0.62, 3.4] : [4, tall, 5];
      this.eyes.setMatrixAt(this.eyes.count++, put(out + (inDark ? 1.4 : 0), high, 0, pupil));
      if (open > 0.5 && !inDark)
        this.whites.setMatrixAt(
          this.whites.count++,
          put(out + 3.4, high + tall * 0.42, 1.4, [1.4, 1.9, 1.7]),
        );
    }
  }
}
