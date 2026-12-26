// Old Hum: a tin humming top as big as a house, with the paint still good. Round body with painted bands, a wooden knob,
// a moustache, and eyebrows that say what kind of a day it is having. It leans on its point; six big blades go round it.
import * as THREE from 'three';
import { TAU, clamp, shortestTurn } from '../../../math/index.ts';
import { TINTS } from '../../../engine/model/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { INK, TIME, TINT_COLORS, awake, broken } from '../../../engine/view/index.ts';
import type { Hum } from '../sim/index.ts';
import { HUM } from '../sim/index.ts';

const GOLD = '#ffc24a';
const DEEP = 24;

export class HumBody implements Part {
  private readonly hum: Hum;
  private readonly tilt = new THREE.Group();
  private readonly spin = new THREE.Group();
  private readonly face = new THREE.Group();
  private readonly knob: THREE.Group;
  private readonly eyes: { ball: THREE.Mesh; dark: THREE.Mesh; lid: THREE.Mesh; brow: THREE.Mesh }[];
  private readonly beard: THREE.Mesh[];
  private readonly blades: { group: THREE.Group; stuff: THREE.MeshPhysicalMaterial }[];
  private readonly flying: THREE.Group[];
  private readonly axis = new THREE.Vector3();
  private readonly shadow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private facing = Math.PI / 2;
  private jolt = 0;
  private lids = 1;

  constructor(scene: THREE.Scene, hum: Hum) {
    this.hum = hum;
    const tin = new THREE.Mesh(bodyShape(), tinStuff());
    this.knob = knobShape();
    this.spin.add(tin, this.knob);
    const [white, ink, hair] = [awake('#fffaf0'), awake(INK), broken('#ffffff')];
    const lidStuff = awake('#ffb59a');
    this.eyes = [-1, 1].map((side) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(21, 28, 20), white);
      ball.position.set(76, 118, side * 27);
      const dark = new THREE.Mesh(new THREE.SphereGeometry(10.5, 20, 16), ink);
      const glint = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      );
      glint.position.set(7, 6, -3);
      dark.add(glint);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(22.6, 28, 14, 0, TAU, 0, Math.PI / 2), lidStuff);
      ball.add(dark, lid);
      const brow = new THREE.Mesh(browShape(), hair);
      brow.position.set(92, 150, side * 29);
      brow.scale.z = side;
      this.face.add(ball, brow);
      return { ball, dark, lid, brow };
    });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(14, 22, 16), awake('#ff5a58'));
    nose.position.set(101, 98, 0);
    this.beard = [-1, 1].map((side) => {
      const half = new THREE.Mesh(moustacheShape(), hair);
      half.position.set(98, 86, side * 4);
      half.scale.z = side;
      return half;
    });
    this.face.add(nose, ...this.beard);
    const plate = bladeShape();
    const rim = awake(GOLD);
    rim.metalness = 0.4;
    const build = (i: number): { group: THREE.Group; stuff: THREE.MeshPhysicalMaterial } => {
      const stuff = awake(TINT_COLORS[TINTS[i % 5]!]);
      const group = new THREE.Group();
      const shell = new THREE.Mesh(plate, stuff);
      const edge = new THREE.Mesh(bladeEdge(), rim);
      const bolt = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 10), rim);
      bolt.position.set(116, 10, 26);
      group.add(shell, edge, bolt);
      return { group, stuff };
    };
    this.blades = Array.from({ length: HUM.blades }, (_, i) => build(i));
    this.blades.forEach(({ group }) => this.spin.add(group));
    this.tilt.add(this.spin, this.face);
    this.flying = Array.from({ length: 3 }, (_, i) => {
      const { group } = build(i);
      // Turning about its own middle now.
      const holder = new THREE.Group();
      group.position.set(-170, 0, -75);
      holder.add(group);
      holder.scale.setScalar(0.82);
      scene.add(holder);
      return holder;
    });
    for (const part of [this.tilt, ...this.flying])
      part.traverse((each) => (each.castShadow = each.receiveShadow = true));
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(110, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#5a1230', transparent: true, opacity: 0.28, depthWrite: false }),
    );
    this.shadow.position.y = 14;
    scene.add(this.tilt, this.shadow);
  }

  update({ world, events, dt, time, calm, greets }: Frame): void {
    const { boss, top } = world;
    const { hum } = this;
    const { box, mood } = hum;
    for (const { type, size = 1 } of events)
      if (type === 'boss-hit') this.jolt = Math.max(this.jolt, 0.25 + 0.6 * size);
      else if (type === 'boss-wound' || type === 'boss-counter' || type === 'chord') this.jolt = 1.2;
    this.jolt *= Math.exp(-5 * dt);
    const isFree = mood === 'freed';
    const isDown = mood === 'falling';
    const ease = (speed: number): number => 1 - Math.exp(-speed * dt);

    // It leans about its point, toward its low side.
    const rattle = this.jolt * 0.09 * Math.sin(time * 38) * (calm ? 0.3 : 1);
    const lean = isDown ? 0.1 + 1.1 * box.lean ** 1.5 : 0.03 + 0.24 * box.lean;
    this.axis.set(Math.sin(box.low), 0, -Math.cos(box.low));
    this.tilt.quaternion.setFromAxisAngle(this.axis, lean + rattle);
    const hop = isFree ? 26 * Math.abs(Math.sin(time * 3.2)) : 0;
    this.tilt.position.set(0, 12 + hop + 78 * Math.max(0, Math.sin(lean) - 0.3), 0);
    this.spin.rotation.y = -box.turn;
    this.shadow.position.set(
      Math.cos(box.low) * 90 * Math.sin(lean),
      14,
      Math.sin(box.low) * 90 * Math.sin(lean),
    );

    const wanted = isFree
      ? Math.PI / 2
      : isDown
        ? box.low + Math.PI
        : boss.isLocked
          ? boss.gaze
          : Math.atan2(top.y, top.x);
    this.facing += shortestTurn(this.facing, wanted) * ease(mood === 'reeling' ? 2 : 6);
    this.face.rotation.y = -this.facing - (mood === 'reeling' ? 0.4 * Math.sin(time * 7) : 0);
    this.pose(time, boss.isBare, boss.mood === 'warning');
    if (greets !== undefined) this.preen(greets, time);
    this.knob.position.y = isFree ? 12 * Math.sin(time * 6.4) : 0;

    this.blades.forEach(({ group, stuff }, i) => {
      const blade = box.blades[i]!;
      group.visible = blade.holds > 0 && !blade.isOut;
      const grown = blade.grown < 1 ? 1 - (1 - blade.grown) ** 3 * Math.cos(blade.grown * 9) : 1;
      group.rotation.y = (-(i + HUM.fills / 2) * TAU) / HUM.blades;
      group.position.y = 62 + 7 * blade.jolt * Math.sin(time * 60);
      group.scale.set(0.4 + 0.6 * grown, 1, 0.4 + 0.6 * grown);
      // The more it has taken, the paler.
      const worn = clamp(1 - blade.holds / HUM.holds, 0, 1);
      stuff.color.set(TINT_COLORS[TINTS[i % 5]!]).lerp(WHITE, 0.55 * worn + 0.5 * blade.jolt);
    });
    this.flying.forEach((holder, i) => {
      const it = box.thrown[i];
      holder.visible = !!it;
      if (!it) return;
      holder.position.set(it.x, 44, it.y);
      holder.rotation.y = -it.way * time * 17;
    });
  }

  /** Company! It sees to its moustache: one half, then the other, both ends up, and a look to ask how that is. */
  private preen(at: number, time: number): void {
    const during = (from: number, to: number): number =>
      Math.sin(Math.PI * clamp((at - from) / (to - from), 0, 1));
    this.beard.forEach((half, i) => {
      const side = i ? 1 : -1;
      const rub = during(0.2 + 0.24 * i, 0.44 + 0.24 * i);
      const proud = during(0.66, 1);
      half.rotation.x = -side * (0.42 * rub * (1 + 0.5 * Math.sin(time * 26)) + 0.5 * proud);
      half.scale.set(1 + 0.12 * rub, 1 + 0.18 * rub, side * (1 + 0.16 * rub + 0.1 * proud));
    });
    this.eyes.forEach(({ brow }, i) => (brow.position.y += 12 * during(0.62 + 0.06 * i, 1)));
    this.face.rotation.z = 0.05 * during(0.2, 0.44) - 0.05 * during(0.44, 0.68) + 0.09 * during(0.66, 1);
  }

  private pose(time: number, isBare: boolean, isWarning: boolean): void {
    const { mood } = this.hum;
    const isFree = mood === 'freed';
    const blink = Math.sin(time * 1.1) > 0.985 ? 1 : 0;
    const shut =
      mood === 'asleep'
        ? 1
        : this.jolt > 0.7
          ? 0.9
          : mood === 'falling'
            ? 0.62
            : isWarning
              ? 0.42
              : isBare
                ? 0.1
                : 0.3;
    this.lids += (Math.max(shut, blink) - this.lids) * 0.25;
    this.eyes.forEach(({ dark, lid, brow }, i) => {
      const side = i ? 1 : -1;
      const roll = time * 9 * side + i;
      const isDazed = mood === 'reeling';
      dark.visible = this.lids < 0.88;
      dark.position.set(12.5, isDazed ? 6 * Math.sin(roll) : 0, isDazed ? 6 * Math.cos(roll) : -side * 1.6);
      lid.rotation.set(0, 0, 1.35 - this.lids * 1.3);
      // Down in the middle when it means it, up in the middle when it is afraid.
      const worry = isWarning ? -0.42 : mood === 'falling' || isBare ? 0.5 : isFree ? 0.25 : 0.12;
      brow.rotation.x += (side * worry - brow.rotation.x) * 0.2;
      brow.position.y = 150 + (isFree ? 8 + 3 * Math.sin(time * 6) : isBare ? 7 : isWarning ? -5 : 0);
    });
    this.beard.forEach((half, i) => {
      const side = i ? 1 : -1;
      const puff =
        mood === 'asleep'
          ? 0.12 * Math.sin(time * 1.6)
          : isFree
            ? 0.3 + 0.12 * Math.sin(time * 9)
            : isWarning
              ? 0.2
              : 0.02;
      half.rotation.x = -side * puff + this.jolt * 0.3 * Math.sin(time * 40);
    });
  }
}
const WHITE = new THREE.Color('#ffffff');

function bodyShape(): THREE.BufferGeometry {
  // From its steel point up to the neck of the knob.
  const outline = [
    [0.1, -12],
    [6, -4],
    [10, 8],
    [30, 26],
    [70, 52],
    [90, 84],
    [92, 108],
    [82, 138],
    [52, 164],
    [22, 176],
    [13, 186],
    [11, 200],
    [0.1, 201],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(new THREE.SplineCurve(outline).getPoints(64), 80);
}

function knobShape(): THREE.Group {
  const group = new THREE.Group();
  const steel = awake('#fff0d0');
  steel.metalness = 0.4;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 60, 16), steel);
  rod.position.y = 220;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(23, 28, 20).scale(1, 0.86, 1), awake('#e5314c'));
  ball.position.y = 256;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(12, 4.5, 12, 30).rotateX(Math.PI / 2), awake(GOLD));
  collar.position.y = 200;
  group.add(rod, ball, collar);
  return group;
}

/** Bushy: a row of tufts. */
function browShape(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 30, 18);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const tuft = 1 + 0.16 * Math.sin(z * 11) * Math.cos(y * 5);
    at.setXYZ(i, x * 9 * tuft, y * 9.5 * tuft + 4 * z * z * Math.sign(z), z * 25);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** Half of a big soft moustache, turned up at the end. */
function moustacheShape(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 2, 0),
    new THREE.Vector3(5, -7, 17),
    new THREE.Vector3(-3, -10, 38),
    new THREE.Vector3(-17, 0, 56),
    new THREE.Vector3(-24, 15, 62),
  ]);
  const geometry = new THREE.TubeGeometry(curve, 36, 1, 16);
  const at = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  for (let i = 0; i <= 36; i++) {
    const t = i / 36;
    const thick = 14 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * t)) ** 0.8 + 0.5;
    for (let j = 0; j <= 16; j++) {
      const k = i * 17 + j;
      const comb = 1 + 0.1 * Math.sin((j / 16) * TAU * 5 + t * 6);
      for (const [get, set] of [
        ['getX', 'setX'],
        ['getY', 'setY'],
        ['getZ', 'setZ'],
      ] as const)
        at[set](k, at[get](k) + normal[get](k) * (thick * comb - 1));
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** One of its blades, lying flat: from the hub outward along x, swept back the way yours are. */
function bladeOutline(): THREE.Shape {
  const step = (HUM.fills * TAU) / HUM.blades / 2;
  const shape = new THREE.Shape();
  const at = (r: number, angle: number): [number, number] => [Math.cos(angle) * r, Math.sin(angle) * r];
  shape.moveTo(...at(82, -step * 0.8));
  shape.quadraticCurveTo(...at(170, -step * 1.05), ...at(HUM.to + 6, -step * 0.55));
  shape.quadraticCurveTo(...at(HUM.to + 16, step * 0.35), ...at(HUM.to - 6, step));
  shape.quadraticCurveTo(...at(168, step * 0.72), ...at(84, step * 0.9));
  shape.closePath();
  return shape;
}

function bladeShape(): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(bladeOutline(), {
    depth: DEEP - 12,
    bevelEnabled: true,
    bevelSize: 6,
    bevelThickness: 6,
    bevelSegments: 5,
    curveSegments: 20,
  })
    .translate(0, 0, -(DEEP - 12) / 2)
    .rotateX(Math.PI / 2);
}

function bladeEdge(): THREE.BufferGeometry {
  const points = bladeOutline()
    .getPoints(20)
    .map((p) => new THREE.Vector3(p.x, 0, p.y))
    .filter((p, i, all) => !i || p.distanceTo(all[i - 1]!) > 0.5);
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true, 'centripetal'), 90, 5.5, 10, true);
}

/** Painted tin: crimson and cream, a band of stars, gold lines where one plate meets the next. */
function tinStuff(): THREE.MeshPhysicalMaterial {
  const stuff = awake('#ffffff');
  stuff.metalness = 0.12;
  stuff.roughness = 0.22;
  stuff.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = TIME;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTin = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTin;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
  float h = vTin.y;
  float a = atan(vTin.z, vTin.x) / 6.2831853;
  vec3 cream = vec3(1., .87, .66);
  vec3 red = vec3(.86, .035, .07);
  vec3 teal = vec3(.0, .36, .42);
  vec3 gold = vec3(1., .5, .07);
  // Below, long flames from the point up. In the middle a band of diamonds. Above, stripes like a tent.
  float flame = abs(fract(a * 12.) - .5) * 2.;
  vec3 col = mix(red, cream, smoothstep(-.06, .06, flame - (h - 4.) / 62.));
  vec2 cell = vec2(fract(a * 16.) - .5, (h - 90.) / 22.);
  float diamond = 1. - smoothstep(.44, .5, abs(cell.x) + abs(cell.y) * .5);
  float band = smoothstep(70., 71., h) * (1. - smoothstep(110., 111., h));
  col = mix(col, mix(teal, cream, diamond), band);
  float tent = smoothstep(.46, .54, abs(fract(a * 10.) - .5) * 2.);
  col = mix(col, mix(cream, red, tent), smoothstep(110., 111., h));
  float line = 0.;
  line += 1. - smoothstep(2., 3., abs(h - 70.));
  line += 1. - smoothstep(2., 3., abs(h - 111.));
  line += 1. - smoothstep(3., 4., abs(h - 172.));
  col = mix(col, gold, clamp(line, 0., 1.));
  col = mix(col, vec3(.8, .84, .95), 1. - smoothstep(9., 11., h));
  diffuseColor.rgb = col;`,
      )
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\n  reflectedLight.indirectDiffuse += diffuseColor.rgb * .16;',
      );
  };
  stuff.customProgramCacheKey = () => 'hum-tin';
  return stuff;
}
