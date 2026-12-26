// The works of the Music Box, standing about on the banks: wind-up keys that turn once their ground is awake, spools of
// brass with pins, and behind Old Hum's floor the great drum and its comb, which played all this once and will again.
import * as THREE from 'three';
import { TAU, seededRandom } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { BOUNDS, heightAt, outside } from '../../../engine/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../../engine/view/index.ts';
import {
  PAINT_GLSL,
  TIME,
  WAKES,
  WAKES_NEEDS,
  awake,
  glow,
  porcelain,
  tintColor,
} from '../../../engine/view/index.ts';
import type { Hum } from '../sim/index.ts';

interface Placed {
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}
const STRETCHES = 6;

export class Works implements Part {
  private readonly hum: Hum;
  private readonly drum = new THREE.Group();
  private readonly gears: { mesh: THREE.Mesh; speed: number }[] = [];
  private readonly sun: THREE.Mesh;
  private pace = 0.05;

  constructor(scene: THREE.Scene, paint: PaintTexture, hum: Hum) {
    this.hum = hum;
    const random = seededRandom(606);
    this.scatter(scene, keyShape(), stuffFor(paint, true), 110, [70, 250], [0.7, 1], random, 0.0052);
    this.scatter(scene, spoolShape(), stuffFor(paint, false), 170, [36, 230], [0.5, 0.9], random, 0.0069);
    this.great(scene);
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), glow('#fff0b8', 1.25));
    (this.sun.material as THREE.Material & { fog?: boolean }).fog = false;
    this.sun.frustumCulled = false;
    this.sun.renderOrder = -2;
    scene.add(this.sun);
  }

  update({ focus, dt }: Frame): void {
    const { box, mood } = this.hum;
    const wants =
      mood === 'freed' ? 0.8 : mood === 'falling' ? 0.7 * box.spun : mood === 'asleep' ? 0.05 : 0.16;
    this.pace += (wants - this.pace) * (1 - Math.exp(-2 * dt));
    this.drum.rotation.x += this.pace * dt;
    for (const { mesh, speed } of this.gears) mesh.rotation.z += speed * this.pace * dt;
    this.sun.position.set(focus.x * 0.85 - 700, 260, focus.y - 5400);
  }

  /** The drum, twice as long as the floor is wide, right behind it; the teeth of the comb reach for its pins. */
  private great(scene: THREE.Scene): void {
    const brass = awake('#ffbe55');
    brass.metalness = 0.45;
    brass.roughness = 0.24;
    const y = -1390;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(300, 300, 2200, 72).rotateZ(Math.PI / 2), brass);
    const bands = [-1090, -560, 0, 560, 1090].map((x) => {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(303, 16, 14, 72).rotateY(Math.PI / 2),
        awake('#e5314c'),
      );
      band.position.x = x;
      return band;
    });
    const pins = new THREE.InstancedMesh(new THREE.SphereGeometry(17, 12, 9), awake('#fff3da'), 260);
    const place = new THREE.Matrix4();
    for (let i = 0; i < 260; i++) {
      // Not by chance: runs of notes, up and down.
      const angle = (i / 260) * TAU * 5;
      const x = -1000 + 2000 * (0.5 + 0.5 * Math.sin(i * 0.37 + Math.sin(i * 0.11) * 2));
      pins.setMatrixAt(i, place.makeTranslation(x, Math.cos(angle) * 306, Math.sin(angle) * 306));
    }
    pins.computeBoundingSphere();
    this.drum.add(barrel, pins, ...bands);
    this.drum.position.set(0, 250, y);
    const teeth = new THREE.InstancedMesh(
      new THREE.BoxGeometry(74, 16, 330).translate(0, 0, 165),
      awake('#ffffff'),
      25,
    );
    for (let i = 0; i < 25; i++) {
      const x = -1000 + (i / 24) * 2000;
      const long = 1 - 0.35 * (i / 24);
      teeth.setMatrixAt(
        i,
        place
          .makeRotationX(-0.32)
          .scale(new THREE.Vector3(1, 1, long))
          .setPosition(x, 300 - 40 * long, y + 296),
      );
      teeth.setColorAt(i, tintColor((i / 24 - 0.5) * 1500, -700));
    }
    teeth.computeBoundingSphere();
    teeth.castShadow = teeth.receiveShadow = true;
    for (const side of [-1, 1]) {
      const wheel = new THREE.Mesh(gearShape(430, 22), brass);
      wheel.position.set(side * 1190, 260, y);
      wheel.rotation.y = side * Math.PI * 0.5;
      const small = new THREE.Mesh(gearShape(210, 12), awake('#e5314c'));
      small.position.set(side * 1230, 130, y + 560);
      small.rotation.y = side * Math.PI * 0.5;
      this.gears.push({ mesh: wheel, speed: -side }, { mesh: small, speed: side * 2 });
      scene.add(wheel, small);
    }
    this.drum.traverse((part) => (part.receiveShadow = true));
    scene.add(this.drum, teeth);
  }

  private scatter(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    stuff: THREE.Material,
    many: number,
    [near, far]: readonly [number, number],
    [least, more]: readonly [number, number],
    random: () => number,
    grain: number,
  ): void {
    const deep = (BOUNDS.y1 - BOUNDS.y0) / STRETCHES;
    const lists: Placed[][] = Array.from({ length: STRETCHES }, () => []);
    const taken: { x: number; y: number }[] = [];
    let left = many;
    for (let tries = 0; tries < 9000 && left > 0; tries++) {
      const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
      const y = -860 + random() * (BOUNDS.y1 + 860);
      const room = outside(x, y);
      if (room < near || room > far) continue;
      const gather = Math.sin(x * grain + 0.9) * Math.sin(y * grain * 0.86 + 2.2);
      if (gather < random() * 0.4) continue;
      const size = least + random() * random() * more;
      // Never between you and the eye that looks on, and never inside one another.
      if ([110, 220].some((back) => outside(x, y - back * size) < 20)) continue;
      if (taken.some((other) => Math.hypot(other.x - x, other.y - y) < 62)) continue;
      taken.push({ x, y });
      const matrix = new THREE.Matrix4()
        .makeTranslation(x, heightAt(x, y) - 4, y)
        .multiply(new THREE.Matrix4().makeRotationY((random() - 0.5) * 1.5))
        .multiply(new THREE.Matrix4().makeRotationZ((random() - 0.5) * 0.35))
        .scale(new THREE.Vector3(size, size, size));
      lists[Math.max(0, Math.min(STRETCHES - 1, Math.floor((y - BOUNDS.y0) / deep)))]!.push({
        matrix,
        tint: tintColor(x, y),
      });
      left--;
    }
    for (const list of lists) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(shape, stuff, list.length);
      list.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, tint);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  }
}

/** The key you wind a toy with: a stem, and two round ears with holes in them. */
function keyShape(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-9, 62);
  shape.bezierCurveTo(-20, 70, -76, 58, -74, 100);
  shape.bezierCurveTo(-72, 142, -26, 138, 0, 112);
  shape.bezierCurveTo(26, 138, 72, 142, 74, 100);
  shape.bezierCurveTo(76, 58, 20, 70, 9, 62);
  shape.lineTo(9, 0);
  shape.lineTo(-9, 0);
  shape.closePath();
  for (const side of [-1, 1]) shape.holes.push(new THREE.Path().absarc(side * 42, 100, 16, 0, TAU, true));
  return new THREE.ExtrudeGeometry(shape, {
    depth: 9,
    bevelEnabled: true,
    bevelSize: 5,
    bevelThickness: 5,
    bevelSegments: 3,
    curveSegments: 9,
  }).translate(0, 0, -4.5);
}

/** A spool on its end, all rims and waists. */
function spoolShape(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    new THREE.SplineCurve(
      [
        [30, 0],
        [32, 9],
        [18, 16],
        [15, 30],
        [22, 42],
        [15, 54],
        [18, 66],
        [30, 72],
        [29, 80],
        [12, 85],
        [0.1, 86],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    ).getPoints(26),
    22,
  );
}

function gearShape(r: number, teeth: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++)
    for (const [off, far] of [
      [0, 0.88],
      [0.24, 0.88],
      [0.34, 1],
      [0.66, 1],
      [0.76, 0.88],
    ] as const) {
      const angle = ((i + off) / teeth) * TAU;
      const [x, y] = [Math.cos(angle) * r * far, Math.sin(angle) * r * far];
      if (i + off === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  shape.closePath();
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * TAU;
    shape.holes.push(
      new THREE.Path().absarc(Math.cos(angle) * r * 0.5, Math.sin(angle) * r * 0.5, r * 0.19, 0, TAU, true),
    );
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: 40,
    bevelEnabled: true,
    bevelSize: 8,
    bevelThickness: 8,
    bevelSegments: 3,
    curveSegments: 16,
  }).translate(0, 0, -20);
}

/** Dull rose gold asleep. Awake, half of it is brass and half has its own colour; a key turns, too. */
function stuffFor(paint: PaintTexture, isKey: boolean): THREE.MeshPhysicalMaterial {
  const stuff = porcelain('#ffffff');
  stuff.metalness = 0.15;
  stuff.roughness = 0.3;
  const turns = `
  float wound = vWake * uTime * .9;
  float cosW = cos(wound), sinW = sin(wound);
  transformed.xz = mat2(cosW, -sinW, sinW, cosW) * transformed.xz;`;
  return patchShader(stuff, {
    name: isKey ? 'box-key' : 'box-spool',
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: {
      after: {
        common: `uniform float uTime;\n${PAINT_GLSL}\n${WAKES_NEEDS}`,
        begin_vertex: isKey ? WAKES + turns : WAKES,
      },
    },
    fragment: {
      after: {
        common: WAKES_NEEDS,
        color_fragment: isKey
          ? `
  vec3 brass = vec3(1., .6, .17);
  float rim = 1. - smoothstep(60., 66., vRise);
  diffuseColor.rgb = mix(vec3(.93, .62, .6), mix(diffuseColor.rgb, brass, rim), vWake);`
          : `
  vec3 brass = vec3(1., .6, .17);
  float wood = smoothstep(18., 20., vRise) * (1. - smoothstep(64., 66., vRise));
  float thread = .85 + .15 * sin(vRise * 2.4);
  diffuseColor.rgb = mix(mix(vec3(.93, .62, .6), vec3(1., .82, .78), wood), mix(brass, diffuseColor.rgb * thread, wood), vWake);`,
        lights_fragment_end: `
  reflectedLight.indirectDiffuse += diffuseColor.rgb * .14;`,
      },
    },
  });
}
