// Big soft puffball hills on the far banks. Asleep they are smooth white domes sunk into the ground, breathing slowly.
// When their ground wakes they swell up one after another with a wobble, and turn to deep velvety moss.
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { TINTS, heightAt, outside, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { TIME, TINT_COLORS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

const MOST = 74;
/** Families of hills: a middle, how far they spread, the tallest, how many. Tall ones only behind the play. */
const FAMILIES: readonly (readonly [number, number, number, number, number])[] = [
  [960, -860, 300, 330, 10],
  [330, -1290, 260, 300, 8],
  [-960, -860, 300, 310, 9],
  [-400, -1290, 260, 330, 8],
  [1380, -200, 230, 230, 7],
  [-1400, 60, 230, 210, 7],
  [1440, 760, 240, 160, 6],
  [-1640, 760, 240, 160, 5],
  [380, 960, 90, 70, 3],
  [1230, 1960, 300, 130, 5],
  [-1600, 2260, 260, 140, 4],
];

export class Mounds implements Part {
  private readonly calm = { value: 0 };

  constructor(scene: THREE.Scene, paint: PaintTexture) {
    scene.add(build(paint, this.calm));
  }

  update({ calm }: Frame): void {
    this.calm.value = calm ? 1 : 0;
  }
}

/** Unit dome, a little more than half a ball: full at the shoulders and tucked in at the foot, like bread. */
function dome(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 20, 10, 0, TAU, 0, Math.PI * 0.62);
  const place = geometry.getAttribute('position');
  for (let i = 0; i < place.count; i++) {
    const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
    const around = Math.atan2(z, x);
    // Soft pleats that fade toward the crown.
    const pleat = 1 + 0.045 * Math.sin(around * 5) * (1 - clamp(y, 0, 1)) + 0.02 * Math.sin(around * 3 + 1);
    place.setXYZ(i, x * pleat, y, z * pleat);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function build(paint: PaintTexture, uCalm: { value: number }): THREE.InstancedMesh {
  const material = patchShader(porcelain('#ffffff'), {
    name: 'white-mounds',
    uniforms: { ...paint.uniforms, uTime: TIME, uCalm },
    vertex: {
      after: {
        common: `${PAINT_GLSL}
uniform float uTime;
uniform float uCalm;
varying float vWake;
varying float vUp;
varying vec3 vSpot;`,
        begin_vertex: `
  vec3 root = instanceMatrix[3].xyz;
  float seed = fract(root.x * 0.0137 + root.z * 0.0091);
  // The nearest edge of the land speaks for hills that stand beyond it.
  float amount = paintAt(root.xz);
  vWake = smoothstep(0.1 + seed * 0.25, 0.65 + seed * 0.3, amount);
  vUp = position.y;
  float breath = sin(uTime * (0.7 + seed * 0.4) + seed * 40.0) * (1.0 - 0.7 * uCalm);
  float wobble = sin(vWake * 3.14159) * sin(vWake * 14.0) * 0.1 * (1.0 - uCalm);
  transformed.y *= mix(0.66, 1.0, vWake) + wobble + breath * 0.012;
  transformed.xz *= mix(0.93, 1.0, vWake) - wobble * 0.5 + breath * 0.006;
  vSpot = transformed * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + root;`,
      },
    },
    fragment: {
      after: {
        common: `
varying float vWake;
varying float vUp;
varying vec3 vSpot;
float moundHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float moundNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(moundHash(i), moundHash(i + vec3(1,0,0)), f.x), mix(moundHash(i + vec3(0,1,0)), moundHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(moundHash(i + vec3(0,0,1)), moundHash(i + vec3(1,0,1)), f.x), mix(moundHash(i + vec3(0,1,1)), moundHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`,
        color_fragment: `
  float tuft = moundNoise(vSpot * 0.055) * 0.6 + moundNoise(vSpot * 0.15) * 0.4;
  // Colour rises from the foot, its edge as ragged as moss.
  float climb = smoothstep(-0.08, 0.1, vWake * 1.35 - vUp - 0.2 + tuft * 0.2) * smoothstep(0.0, 0.12, vWake);
  vec3 moss = diffuseColor.rgb * mix(0.6, 1.24, smoothstep(0.2, 0.8, tuft)) * mix(0.72, 1.12, smoothstep(-0.1, 0.9, vUp));
  diffuseColor.rgb = mix(vec3(0.96, 0.94, 0.905), moss, climb);`,
        roughnessmap_fragment: `
  // Asleep it is unglazed, like flour: nothing that shines like a balloon.
  roughnessFactor = mix(0.8, 0.92, climb);
  diffuseColor.rgb *= mix(0.95 + 0.08 * tuft, 1.0, climb);`,
        lights_fragment_end: `
  // Velvet: a bright, soft edge where thousands of tips catch the light behind them.
  float velvet = pow(1.0 - clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0), 2.2);
  reflectedLight.indirectDiffuse += vec3(0.1, 0.085, 0.07) * velvet * (1.0 - climb);
  reflectedLight.indirectDiffuse += (diffuseColor.rgb * 0.16 + (diffuseColor.rgb * 0.7 + vec3(0.18, 0.13, 0.16)) * velvet * 0.55) * climb;
  reflectedLight.directSpecular *= 0.3 - 0.2 * climb;
  reflectedLight.indirectSpecular *= 0.35 - 0.2 * climb;
  #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect *= 0.06;
    clearcoatSpecularIndirect *= 0.12;
  #endif`,
      },
    },
  });
  const mesh = new THREE.InstancedMesh(dome(), material, MOST);
  const random = seededRandom(77);
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  let count = 0;
  for (const [mx, my, spread, tallest, many] of FAMILIES) {
    for (let i = 0; i < many && count < MOST; i++) {
      for (let tries = 0; tries < 30; tries++) {
        const angle = random() * TAU;
        const away = i ? spread * (0.35 + 0.65 * Math.sqrt(random())) : 0;
        const [x, y] = [mx + Math.cos(angle) * away, my + Math.sin(angle) * away * 0.8];
        const tall = tallest * (i ? 0.34 + random() * 0.42 : 1);
        const wide = tall * (0.86 + random() * 0.4);
        // All of it, at its fullest, stays off the floor.
        if (outside(x, y) < wide + 30) continue;
        matrix.makeRotationY(random() * TAU).scale(new THREE.Vector3(wide, tall, wide));
        matrix.setPosition(x, heightAt(x, y) - tall * 0.14, y);
        mesh.setMatrixAt(count, matrix);
        const country = clamp(Math.round(tintAt(x, y) + (random() - 0.5) * 0.9), 0, 4);
        color
          .set(TINT_COLORS[TINTS[country]!])
          .offsetHSL((random() - 0.5) * 0.05, 0, (random() - 0.4) * 0.09);
        mesh.setColorAt(count++, color);
        break;
      }
    }
  }
  mesh.count = count;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
