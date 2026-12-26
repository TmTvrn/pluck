// The banks of the Moon Pool: black round stones, and between them lamps that grow. Snail shells as big as you are and
// caps on thin stems, dim until the ground beside them wakes; then they are lit, each in its colour. Above it all, the moon.
import * as THREE from 'three';
import { TAU, seededRandom } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import { BOUNDS, heightAt, outside } from '../../../engine/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../../engine/view/index.ts';
import { PAINT_GLSL, TIME, WAKES, WAKES_NEEDS, porcelain, tintColor } from '../../../engine/view/index.ts';

interface Placed {
  matrix: THREE.Matrix4;
  tint: THREE.Color;
}
const STRETCHES = 6;

export class Shore implements Part {
  private readonly moon: THREE.Mesh;
  private readonly paint: PaintTexture;

  constructor(scene: THREE.Scene, paint: PaintTexture) {
    this.paint = paint;
    const random = seededRandom(909);
    this.plant(scene, caps(), 330, [26, 230], 0.55, 1.5, random, 0.0071);
    this.plant(scene, snail(), 90, [40, 250], 0.6, 1.7, random, 0.0043, true);
    this.stones(scene, random);
    // Bigger than it has any right to be, and always just behind the hills.
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), moonStuff());
    this.moon.scale.setScalar(1500);
    this.moon.frustumCulled = false;
    this.moon.renderOrder = -1;
    scene.add(this.moon);
  }

  update({ focus }: Frame): void {
    this.moon.position.set(focus.x * 0.82 + 900, 1500, focus.y - 5600);
  }

  private plant(
    scene: THREE.Scene,
    shape: THREE.BufferGeometry,
    many: number,
    [near, far]: readonly [number, number],
    least: number,
    more: number,
    random: () => number,
    grain: number,
    isFlat = false,
  ): void {
    const stuff = lampStuff(this.paint);
    const deep = (BOUNDS.y1 - BOUNDS.y0) / STRETCHES;
    const lists: Placed[][] = Array.from({ length: STRETCHES }, () => []);
    let left = many;
    for (let tries = 0; tries < 9000 && left > 0; tries++) {
      const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
      const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
      const room = outside(x, y);
      if (room < near || room > far) continue;
      const gather = Math.sin(x * grain + 2.1) * Math.sin(y * grain * 0.83 + 0.7);
      if (gather < 0.1 + random() * 0.4) continue;
      // Tall ones never stand between you and the eye that looks on.
      const hides = outside(x, y - 120) < 0;
      const size = (least + random() * random() * more) * (hides ? 0.6 : 1);
      const matrix = new THREE.Matrix4()
        .makeTranslation(x, heightAt(x, y) - 3, y)
        .multiply(new THREE.Matrix4().makeRotationY(isFlat ? (random() - 0.5) * 1.5 : random() * TAU))
        .multiply(new THREE.Matrix4().makeRotationZ((random() - 0.5) * 0.3))
        .scale(new THREE.Vector3(size, size * (0.85 + 0.4 * random()), size));
      lists[Math.min(STRETCHES - 1, Math.floor((y - BOUNDS.y0) / deep))]!.push({
        matrix,
        tint: tintColor(x, y),
      });
      left--;
    }
    for (const list of lists) add(scene, shape, stuff, list);
  }

  /** Worn smooth, half sunk, in heaps. */
  private stones(scene: THREE.Scene, random: () => number): void {
    const stuff = porcelain('#5c86b0');
    stuff.roughness = 0.5;
    const ball = new THREE.SphereGeometry(1, 18, 11);
    const list: Placed[] = [];
    for (let tries = 0; tries < 6000 && list.length < 260; tries++) {
      const x = BOUNDS.x0 + random() * (BOUNDS.x1 - BOUNDS.x0);
      const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
      const room = outside(x, y);
      if (room < 60 || room > 420) continue;
      const size = (22 + 95 * random() * random()) * Math.min(1, room / 150);
      if (outside(x, y - size * 2.2) < 10) continue;
      list.push({
        matrix: new THREE.Matrix4()
          .makeTranslation(x, heightAt(x, y) - size * 0.12, y)
          .multiply(new THREE.Matrix4().makeRotationY(random() * TAU))
          .scale(new THREE.Vector3(size * (1 + 0.25 * random()), size * (0.62 + 0.3 * random()), size)),
        tint: new THREE.Color('#ffffff').lerp(tintColor(x, y), 0.25 + 0.3 * random()),
      });
    }
    add(scene, ball, stuff, list);
  }
}

function add(scene: THREE.Scene, shape: THREE.BufferGeometry, stuff: THREE.Material, list: Placed[]): void {
  if (!list.length) return;
  const mesh = new THREE.InstancedMesh(shape, stuff, list.length);
  list.forEach(({ matrix, tint }, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, tint);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
}

/** A round cap on a stem that swells at the foot. Above 40 it is lamp, below it stem. */
function caps(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    new THREE.SplineCurve(
      [
        [9, 0],
        [5, 12],
        [4.5, 34],
        [7, 42],
        [27, 40],
        [31, 45],
        [27, 57],
        [15, 67],
        [0.1, 71],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    ).getPoints(15),
    16,
  );
}

/** A ram's horn of a shell, standing on its edge: one flat coil that gets thicker to its wide mouth. */
function snail(): THREE.BufferGeometry {
  const [along, around] = [72, 12];
  const place: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    // From the mouth at the foot up and round into the middle.
    const angle = -1.1 - t * 2.4 * TAU;
    const r = 56 * Math.exp(-2.1 * t);
    const flare = 1 + 0.35 * Math.exp(-t * 40);
    const thick = r * 0.41 * flare * (1 + 0.07 * Math.sin(t * 118));
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * TAU;
      const out = r + Math.cos(a) * thick;
      place.push(Math.cos(angle) * out, 72 + Math.sin(angle) * out, Math.sin(a) * thick * 0.95);
      if (i === along || j === around) continue;
      const k = i * (around + 1) + j;
      index.push(k, k + around + 1, k + 1, k + 1, k + around + 1, k + around + 2);
    }
  }
  const geometry = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(place, 3))
    .setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function lampStuff(paint: PaintTexture): THREE.MeshPhysicalMaterial {
  const stuff = porcelain('#ffffff');
  stuff.side = THREE.DoubleSide;
  return patchShader(stuff, {
    name: 'pool-lamp',
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: { after: { common: `${PAINT_GLSL}\n${WAKES_NEEDS}`, begin_vertex: WAKES } },
    fragment: {
      after: {
        common: `uniform float uTime;\n${WAKES_NEEDS}`,
        color_fragment: `
  vec3 lamp = diffuseColor.rgb;
  float up = smoothstep(34., 44., vRise) * (.72 + .28 * sin(vRound * 3. + vRise * .14));
  vec3 asleep = mix(vec3(.2, .34, .5), vec3(.2, .46, .62), up);
  diffuseColor.rgb = mix(asleep, mix(vec3(.9, .97, 1.), lamp, up), vWake);`,
        lights_fragment_end: `
  // Even asleep there is a little light in them.
  float glows = (.3 + .75 * vWake) * up * (.88 + .12 * sin(uTime * 2.2 + vRound * 2.));
  reflectedLight.indirectDiffuse += mix(vec3(.3, .75, .85), lamp, vWake) * glows;`,
      },
    },
  });
}

/** Cream, with soft blue seas, and a wide halo that is only its own edge. */
function moonStuff(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    vertexShader: `
varying vec3 vBall, vN;
void main() {
  vBall = position;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`,
    fragmentShader: `
varying vec3 vBall, vN;
void main() {
  float seas = sin(vBall.x * 4.1 + sin(vBall.y * 5.) * 1.2) * sin(vBall.y * 3.7 + sin(vBall.x * 3.3 + 1.) * 1.5);
  vec3 col = mix(vec3(1., .96, .82), vec3(.72, .84, .96), smoothstep(.12, .3, seas) * .75);
  float edge = vN.z;
  col = mix(vec3(.62, .86, 1.), col, smoothstep(0., .45, edge));
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`,
  });
}
