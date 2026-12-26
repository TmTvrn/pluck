// Big soft puffball hills on the far banks. Asleep they are smooth white domes sunk into the ground, breathing slowly.
// When their ground wakes they swell up one after another with a wobble, and turn to deep velvety moss.
import * as THREE from 'three';
import { TAU, clamp, seededRandom } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import { LAND, TINTS, heightAt, outside, perLand, tintAt } from '../model/index.ts';
import type { PaintTexture } from './ground.ts';
import { PAINT_GLSL } from './ground.ts';
import { TIME, TINT_COLORS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';
import { isInTitle } from './relics.ts';
import { isInBrook } from './water.ts';

/** One family: a middle, how far it spreads, its tallest, how many. */
interface Family {
  x: number;
  y: number;
  spread: number;
  tall: number;
  many: number;
}
/** Behind every hollow the big ones crowd together, and smaller ones look over its sides. */
const familiesHere = perLand<readonly (readonly Family[])[]>(() =>
  LAND.filter(({ ax, ay, bx, by, r }) => ax === bx && ay === by && r > 380).map(({ ax, ay, r }) => {
    const big = clamp(r / 840, 0.55, 1);
    return [
      { at: -0.73, far: 450, tall: 330, many: 10 },
      { at: -1.32, far: 490, tall: 300, many: 8 },
      { at: -2.41, far: 450, tall: 310, many: 9 },
      { at: -1.87, far: 520, tall: 330, many: 8 },
      { at: -0.14, far: 560, tall: 230, many: 7 },
      { at: 3.1, far: 560, tall: 210, many: 7 },
    ].map(({ at, far, tall, many }) => ({
      x: ax + Math.cos(at) * (r + far * big),
      y: ay + Math.sin(at) * (r + far * big),
      spread: 290 * big,
      tall: tall * big,
      many: Math.round(many * big),
    }));
  }),
);

export class Mounds implements Part {
  private readonly calm = { value: 0 };

  /** `asleep`: what they are like before the colour comes. */
  constructor(scene: THREE.Scene, paint: PaintTexture, asleep = '#fbf8f3') {
    const [shape, moss] = [dome(), mossy(paint, this.calm, asleep)];
    const random = seededRandom(77);
    for (const families of familiesHere()) scene.add(raise(shape, moss, families, random));
  }

  update({ calm }: Frame): void {
    this.calm.value = calm ? 1 : 0;
  }
}

/** Unit dome, a little more than half a ball: full at the shoulders and tucked in at the foot, like bread. */
function dome(): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, 28, 13, 0, TAU, 0, Math.PI * 0.62);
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

function mossy(paint: PaintTexture, uCalm: { value: number }, asleep: string): THREE.MeshPhysicalMaterial {
  const material = porcelain('#ffffff');
  // A clear coat takes light away at the rim and must give a reflection back. Unglazed hills have none.
  material.clearcoat = 0;
  return patchShader(material, {
    name: 'white-mounds',
    uniforms: { ...paint.uniforms, uTime: TIME, uCalm, uAsleep: { value: new THREE.Color(asleep) } },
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
uniform vec3 uAsleep;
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
  diffuseColor.rgb = mix(uAsleep, moss, climb);`,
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
  reflectedLight.indirectSpecular *= 0.35 - 0.2 * climb;`,
      },
    },
  });
}

function raise(
  shape: THREE.BufferGeometry,
  moss: THREE.Material,
  families: readonly Family[],
  random: () => number,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(
    shape,
    moss,
    families.reduce((sum, { many }) => sum + many, 0),
  );
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  let count = 0;
  for (const { x: mx, y: my, spread, tall: tallest, many } of families)
    for (let i = 0; i < many; i++) {
      for (let tries = 0; tries < 30; tries++) {
        const angle = random() * TAU;
        const away = i ? spread * (0.35 + 0.65 * Math.sqrt(random())) : 0;
        const [x, y] = [mx + Math.cos(angle) * away, my + Math.sin(angle) * away * 0.8];
        const tall = tallest * (i ? 0.34 + random() * 0.42 : 1);
        const wide = tall * (0.86 + random() * 0.4);
        // All of it, at its fullest, stays off the floor. Never tall in front of a floor you must see.
        if (outside(x, y) < wide + 30 || isInBrook(x, y, wide * 0.8) || isInTitle(x, y)) continue;
        if (tall > 30 && [0, 150, 320, 520].some((back) => outside(x, y - wide - back) < 0)) continue;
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
  mesh.count = count;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
