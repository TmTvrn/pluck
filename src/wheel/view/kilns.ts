// Up on the banks stand the kilns: fat bottles of brick with a fire in the mouth and a puff of smoke, and round them
// everything that has come out of them. Blank until their ground wakes; then each pot gets its glaze.
import * as THREE from 'three';
import { TAU, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { BOUNDS, LAND, heightAt, outside } from '../../white/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../white/view/index.ts';
import { PAINT_GLSL, TIME, broken, glow, porcelain, tintColor } from '../../white/view/index.ts';

const POTS = 420;
const PUFFS = 5;

/** Three pots: a jar, a bowl, a bottle. */
const SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  [
    [0.1, 0],
    [15, 0],
    [25, 15],
    [27, 33],
    [18, 49],
    [13, 54],
    [17, 60],
    [15, 61],
    [10, 54],
    [0.1, 48],
  ],
  [
    [0.1, 0],
    [12, 0],
    [13, 5],
    [27, 17],
    [35, 32],
    [33, 33],
    [22, 19],
    [0.1, 10],
  ],
  [
    [0.1, 0],
    [16, 0],
    [22, 14],
    [20, 30],
    [9, 46],
    [7, 70],
    [11, 76],
    [9, 77],
    [4, 70],
    [0.1, 60],
  ],
];

export class Kilns implements Part {
  private readonly smoke: THREE.InstancedMesh;
  private readonly stacks: { x: number; y: number; z: number; size: number }[] = [];
  private readonly place = new THREE.Matrix4();

  constructor(scene: THREE.Scene, paint: PaintTexture) {
    const random = seededRandom(404);
    this.pots(scene, paint, random);
    this.kilns(scene, paint, random);
    const puff = broken('#fff3e6');
    puff.transparent = true;
    puff.opacity = 0.82;
    this.smoke = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 9),
      puff,
      this.stacks.length * PUFFS,
    );
    this.smoke.frustumCulled = false;
    scene.add(this.smoke);
  }

  update({ time, calm }: Frame): void {
    this.stacks.forEach(({ x, y, z, size }, i) => {
      for (let k = 0; k < PUFFS; k++) {
        // Round puffs, one after the other, like a little train at rest.
        const t = (time * (calm ? 0.05 : 0.13) + k / PUFFS + i * 0.37) % 1;
        const big = size * (14 + 34 * t) * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.5;
        const drift = 60 * t * t;
        this.place.makeScale(big, big * 0.86, big);
        this.place.setPosition(x + drift + 7 * Math.sin(t * 9 + i), y + 230 * size * t, z - drift * 0.4);
        this.smoke.setMatrixAt(i * PUFFS + k, this.place);
      }
    });
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  private kilns(scene: THREE.Scene, paint: PaintTexture, random: () => number): void {
    const spots: { x: number; y: number; size: number }[] = [];
    // One big one behind every workshop, a little one to one side.
    for (const { ax, ay, bx, by, r } of LAND) {
      if (ax !== bx || ay !== by || r < 380) continue;
      for (const [angle, far, size] of [
        [-1.15, 190, 1.05],
        [-1.9, 230, 0.8],
        [-0.45, 210, 0.7],
        [-2.65, 200, 0.75],
        [-2.95, 330, 0.7],
        [-0.15, 330, 0.75],
      ] as const) {
        const turn = angle + (random() - 0.5) * 0.3;
        const [x, y] = [ax + Math.cos(turn) * (r + far), ay + Math.sin(turn) * (r + far)];
        const room = outside(x, y);
        // Never between you and the one who looks on from the south.
        const hides = [140, 260, 380, 500].some((far) => outside(x, y - far) < 30);
        if (hides || room < 120 || spots.some((s) => Math.hypot(s.x - x, s.y - y) < 330)) continue;
        spots.push({ x, y, size: size * Math.min(1.25, 0.6 + r / 1300) });
      }
    }
    const shape = new THREE.LatheGeometry(
      new THREE.SplineCurve(
        [
          [104, -30],
          [106, 10],
          [112, 62],
          [100, 118],
          [70, 176],
          [44, 236],
          [36, 290],
          [42, 304],
          [38, 312],
          [28, 306],
          [26, 270],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
      ).getPoints(40),
      48,
    );
    const bricks = new THREE.InstancedMesh(shape, brick(paint), spots.length);
    const arch = new THREE.InstancedMesh(archGeometry(), broken('#fff0dc'), spots.length);
    const fire = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 20, 14).scale(16, 34, 27),
      glow('#ff7a1c', 1.5),
      spots.length,
    );
    const [move, turn] = [new THREE.Matrix4(), new THREE.Matrix4()];
    spots.forEach(({ x, y, size }, i) => {
      const high = heightAt(x, y) - 10;
      // The mouth looks at the player, and a little toward the land.
      move.makeTranslation(x, high, y).multiply(turn.makeRotationY(-Math.PI / 2 + (x > 0 ? 0.35 : -0.35)));
      move.scale(new THREE.Vector3(size, size, size));
      bricks.setMatrixAt(i, move);
      bricks.setColorAt(i, tintColor(x, y));
      arch.setMatrixAt(i, move);
      fire.setMatrixAt(i, new THREE.Matrix4().multiplyMatrices(move, turn.makeTranslation(103, 34, 0)));
      this.stacks.push({ x, y: high + 312 * size, z: y, size });
    });
    bricks.castShadow = arch.castShadow = bricks.receiveShadow = true;
    for (const mesh of [bricks, arch, fire]) {
      mesh.computeBoundingSphere();
      scene.add(mesh);
    }
  }

  private pots(scene: THREE.Scene, paint: PaintTexture, random: () => number): void {
    const stuff = glazed(paint);
    // Cut into stretches of the way, so that only the near ones are drawn.
    const deep = (BOUNDS.y1 - BOUNDS.y0) / 6;
    const lists = new Map<string, { matrix: THREE.Matrix4; tint: THREE.Color }[]>();
    let left = POTS;
    for (let tries = 0; tries < 9000 && left > 0; tries++) {
      const x = BOUNDS.x0 - 100 + random() * (BOUNDS.x1 - BOUNDS.x0 + 200);
      const y = BOUNDS.y0 + random() * (BOUNDS.y1 - BOUNDS.y0);
      const room = outside(x, y);
      if (room < 34 || room > 210) continue;
      // In families, never evenly.
      const gather = Math.sin(x * 0.0062 + 1.3) * Math.sin(y * 0.0051 + 0.4);
      if (gather < 0.12 + random() * 0.4) continue;
      const which = Math.floor(random() * 3);
      const size = 0.65 + random() * random() * 1.25;
      const matrix = new THREE.Matrix4()
        .makeTranslation(x, heightAt(x, y) - 4, y)
        .multiply(new THREE.Matrix4().makeRotationY(random() * TAU));
      // Some have fallen over.
      if (random() < 0.12)
        matrix.multiply(new THREE.Matrix4().makeRotationZ(1.35).setPosition(0, 16 * size, 0));
      matrix.scale(new THREE.Vector3(size, size * (0.85 + random() * 0.4), size));
      const tint = tintColor(x, y).lerp(new THREE.Color('#fff4e0'), random() < 0.25 ? 0.75 : 0);
      const key = `${which}:${Math.floor((y - BOUNDS.y0) / deep)}`;
      const list = lists.get(key) ?? [];
      list.push({ matrix, tint });
      lists.set(key, list);
      left--;
    }
    const shapes = SHAPES.map(
      (points) =>
        new THREE.LatheGeometry(
          new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(20),
          24,
        ),
    );
    for (const [key, list] of lists) {
      const mesh = new THREE.InstancedMesh(shapes[Number(key[0])]!, stuff, list.length);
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

function archGeometry(): THREE.BufferGeometry {
  return new THREE.TorusGeometry(33, 10, 10, 26, Math.PI * 1.1)
    .rotateZ(-Math.PI * 0.05)
    .rotateY(Math.PI / 2)
    .translate(106, 32, 0);
}

const WAKES = `
  vec2 wakeAt = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz;
  // The land inside speaks for what stands outside it.
  vWake = 0.;
  for (int i = 0; i < 6; i++) {
    float a = float(i) * 1.0472;
    vWake = max(vWake, paintAt(wakeAt + 190. * vec2(cos(a), sin(a))));
  }
  vWake = smoothstep(.1, .75, vWake);
  vRise = position.y;
  vRound = atan(position.z, position.x);`;

/** Raw clay below, glaze poured over the shoulder with drips: it runs down as the ground wakes. */
function glazed(paint: PaintTexture): THREE.MeshPhysicalMaterial {
  return patchShader(porcelain('#ffffff'), {
    name: 'wheel-pots',
    uniforms: { ...paint.uniforms, uTime: TIME },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nvarying float vWake, vRise, vRound;`,
        begin_vertex: WAKES,
      },
    },
    fragment: {
      after: {
        common: 'varying float vWake, vRise, vRound;',
        color_fragment: `
  float drip = 16. + 7. * sin(vRound * 5.) + 4. * sin(vRound * 11. + 1.);
  float wet = smoothstep(-1.5, 1.5, vRise - mix(84., drip, vWake));
  vec3 raw = mix(vec3(.86, .6, .46), vec3(.76, .4, .27), vWake);
  diffuseColor.rgb = mix(raw * (.93 + .07 * sin(vRise * .9)), diffuseColor.rgb, wet);`,
      },
    },
  });
}

function brick(paint: PaintTexture): THREE.MeshPhysicalMaterial {
  const stuff = porcelain('#ffffff');
  stuff.clearcoat = 0;
  stuff.roughness = 0.7;
  return patchShader(stuff, {
    name: 'wheel-kiln',
    uniforms: { ...paint.uniforms },
    vertex: {
      after: {
        common: `${PAINT_GLSL}\nvarying float vWake, vRise, vRound;`,
        begin_vertex: WAKES,
      },
    },
    fragment: {
      after: {
        common: 'varying float vWake, vRise, vRound;',
        color_fragment: `
  float course = vRise / 17.;
  float row = floor(course);
  vec2 cell = vec2(fract(vRound * 5.4 + mod(row, 2.) * .5), fract(course));
  vec2 soft = fwidth(vec2(vRound * 5.4, course)) + .03;
  float joint = max(1. - smoothstep(.03, .03 + soft.x, min(cell.x, 1. - cell.x)), 1. - smoothstep(.08, .08 + soft.y, min(cell.y, 1. - cell.y)));
  joint *= 1. - smoothstep(.25, .6, max(soft.x, soft.y));
  float odd = fract(sin(dot(vec2(row, floor(vRound * 5.4 + mod(row, 2.) * .5)), vec2(12.99, 78.2))) * 43758.5);
  vec3 sleeping = vec3(.9, .72, .6) * (.92 + .12 * odd);
  vec3 up = mix(vec3(.82, .35, .2), vec3(.95, .5, .28), odd);
  vec3 own = diffuseColor.rgb;
  diffuseColor.rgb = mix(sleeping, up, vWake);
  // Its brim and a belt round it get the colour of the land.
  float belt = smoothstep(1., 3., vRise - 292.) + smoothstep(1., 3., vRise - 122.) * (1. - smoothstep(1., 3., vRise - 140.));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .95, .86), joint * .55);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(sleeping * .92, own, vWake), clamp(belt, 0., 1.));`,
      },
    },
  });
}
