// Every surface in the white world, made from numbers: no image files. Ask for a material here, never build one elsewhere.
import * as THREE from 'three';
import { clamp, tilingNoise } from '../../math/index.ts';
import { patchShader } from '../../view/materials/index.ts';
import type { Tint } from '../model/index.ts';

/** The five sleeping colours: rich underglaze pigments, distinct across the whole screen. */
export const TINT_COLORS: Record<Tint, string> = {
  red: '#e81c2c',
  gold: '#f59200',
  green: '#0fa84c',
  blue: '#0d7ae8',
  violet: '#9d2be8',
};
/** What lies halfway from each colour to the next. Mixed straight, gold and green make mud; this way they pass through lime. */
export const TINT_VIAS: readonly string[] = ['#ff6212', '#a3c916', '#00bdb4', '#5a4ff2'];
export const PORCELAIN = '#f5f0e7';

/** What makes a land look like itself from afar: its bare clay, its sun and its air. */
export interface Look {
  /** The bare floor and banks. */
  clay: string;
  /** Where the sun stands, seen from the ground. Not longer than it needs to be: only the direction counts. */
  sunFrom: readonly [number, number, number];
  sun: string;
  sunStrength: number;
  /** Light from above and thrown back from below, blank and awake. */
  sky: string;
  skyStrength: number;
  bounce: readonly [string, string];
  /** The air far off, blank and awake; then the sky from the hills up. */
  air: readonly [string, string];
  horizon: string;
  rose: string;
  high: string;
  /** Painted under the glaze of the bare floor: GLSL for `vec2 patternAt(vec2 p)`, wash and line, and their colours. */
  pattern?: { glsl: string; wash: string; line: string };
  /** How much of the studio's windows shines back from everything: 1 unless it is dim there. */
  shine?: number;
  /** The colour of those windows, if they are not a warm evening's. */
  windows?: string;
  /** What floats in its air, if not everything. */
  floats?: 'specks';
}
export const WHITE_LOOK: Look = {
  clay: PORCELAIN,
  sunFrom: [-640, 405, -640],
  sun: '#ffe9c8',
  sunStrength: 2.06,
  sky: '#cdd1ff',
  skyStrength: 0.46,
  bounce: ['#9c96c2', '#c8bdd4'],
  air: ['#e6e4f5', '#f3e7e0'],
  horizon: '#ffc9a3',
  rose: '#f6b9cf',
  high: '#a9b4f2',
};
export const MINT = '#1ec492';
export const INK = '#241638';

/** Seconds, shared by every shader that moves by itself. */
export const TIME = { value: 0 };
/** How many of the screen's pixels the picture has, along each side. Points are measured in them. */
export const FILM = { value: 1 };

/** World-space unit vector toward the sun, kept in step by Light so translucency follows it. */
export const SUN_DIR = { value: new THREE.Vector3(-760, 420, -480).normalize() };

interface GlazeTextures {
  normal: THREE.DataTexture;
  /** R = crazing hairline, G = roughness (read by Three), B = cavity openness. */
  detail: THREE.DataTexture;
}

interface BisqueTextures {
  normal: THREE.DataTexture;
  rough: THREE.DataTexture;
}

let glazeCache: GlazeTextures | undefined;
let bisqueCache: BisqueTextures | undefined;

/** Tileable Worley edge distance: returns 0..1 where 1 is the centre of a crazing hairline. */
function crazingAt(u: number, v: number, cells: number, seed: number): number {
  const gx = u * cells;
  const gy = v * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  let nearest = 9;
  let second = 9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = (((ix + dx) % cells) + cells) % cells;
      const cy = (((iy + dy) % cells) + cells) % cells;
      const h1 = Math.sin(cx * 127.1 + cy * 311.7 + seed * 74.7) * 43758.5453;
      const h2 = Math.sin(cx * 269.5 + cy * 183.3 + seed * 41.3) * 43758.5453;
      const px = ix + dx + 0.15 + 0.7 * (h1 - Math.floor(h1));
      const py = iy + dy + 0.15 + 0.7 * (h2 - Math.floor(h2));
      const d = Math.hypot(px - gx, py - gy);
      if (d < nearest) {
        second = nearest;
        nearest = d;
      } else if (d < second) {
        second = d;
      }
    }
  }
  const edge = second - nearest;
  return clamp(1 - edge / 0.032, 0, 1);
}

function makeDataTexture(pixels: Uint8Array, size: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Fired glaze: kiln swell, crazing hairlines, hand-sized polish patches and directional scuffs that agree across normal, roughness and cavity. */
function glazeTextures(): GlazeTextures {
  if (glazeCache) return glazeCache;
  const size = 256;
  const wrap = size - 1;
  const height = new Float32Array(size * size);
  const crackle = new Float32Array(size * size);
  const scuffMap = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const idx = y * size + x;
      const swell = 0.62 * tilingNoise(u, v, 4, 4, 1) + 0.28 * tilingNoise(u, v, 11, 11, 2);
      const fine = 0.1 * tilingNoise(u, v, 36, 36, 5);
      // Warp crazing organically so hairlines read as fine kiln crackle rather than geometric tiles.
      const wu = u + (swell - 0.5) * 0.055 + (tilingNoise(u, v, 7, 7, 11) - 0.5) * 0.03;
      const wv = v + (tilingNoise(u, v, 6, 6, 19) - 0.5) * 0.055 + (fine - 0.05) * 0.03;
      const crack = Math.max(crazingAt(wu, wv, 9, 13), crazingAt(wu, wv, 18, 29) * 0.55);
      const lowArea = clamp((0.56 - swell) * 2.2, 0, 1);
      const scuff = Math.max(0, tilingNoise(u, v, 68, 12, 3) - 0.72) * 2.4 * (0.45 + 0.55 * lowArea);
      crackle[idx] = crack;
      scuffMap[idx] = scuff;
      height[idx] = swell + fine - crack * 0.09 - scuff * 0.08;
    }
  }

  const normalPixels = new Uint8Array(size * size * 4);
  const detailPixels = new Uint8Array(size * size * 4);
  const heightAt = (x: number, y: number): number => height[(y & wrap) * size + (x & wrap)]!;
  const steep = 2.4;

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const idx = y * size + x;
      const h = height[idx]!;
      const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * steep;
      const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * steep;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const off = idx * 4;
      normalPixels[off] = clamp((0.5 - dx * inv * 0.5) * 255, 0, 255);
      normalPixels[off + 1] = clamp((0.5 - dy * inv * 0.5) * 255, 0, 255);
      normalPixels[off + 2] = clamp((0.5 + inv * 0.5) * 255, 0, 255);
      normalPixels[off + 3] = 255;

      // Local openness: hollows and crazing grooves sit lower than their neighbours.
      const around =
        (heightAt(x + 4, y) + heightAt(x - 4, y) + heightAt(x, y + 4) + heightAt(x, y - 4)) * 0.25;
      const open = clamp(0.76 + (h - around) * 2.4 - crackle[idx]! * 0.22, 0, 1);
      // Hand-sized uneven polish patches + rougher scuffs and hairline cracks.
      const polishPatch = tilingNoise(u, v, 5, 5, 8);
      const rough = clamp(0.54 + 0.28 * polishPatch + 0.34 * scuffMap[idx]! + 0.2 * crackle[idx]!, 0.25, 1);

      detailPixels[off] = clamp(crackle[idx]! * 255, 0, 255);
      detailPixels[off + 1] = clamp(rough * 255, 0, 255);
      detailPixels[off + 2] = clamp(open * 255, 0, 255);
      detailPixels[off + 3] = 255;
    }
  }

  glazeCache = {
    normal: makeDataTexture(normalPixels, size),
    detail: makeDataTexture(detailPixels, size),
  };
  return glazeCache;
}

/** Freshly snapped unglazed bisque: fine crystalline grain and bright chalky micro-fracture. */
function bisqueTextures(): BisqueTextures {
  if (bisqueCache) return bisqueCache;
  const size = 128;
  const wrap = size - 1;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      height[y * size + x] =
        0.55 * tilingNoise(u, v, 10, 10, 17) +
        0.3 * tilingNoise(u, v, 28, 28, 23) +
        0.15 * tilingNoise(u, v, 56, 56, 31);
    }
  }
  const normalPixels = new Uint8Array(size * size * 4);
  const roughPixels = new Uint8Array(size * size * 4);
  const heightAt = (x: number, y: number): number => height[(y & wrap) * size + (x & wrap)]!;
  const steep = 4.2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const dx = (heightAt(x + 1, y) - heightAt(x - 1, y)) * steep;
      const dy = (heightAt(x, y + 1) - heightAt(x, y - 1)) * steep;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const off = idx * 4;
      normalPixels[off] = clamp((0.5 - dx * inv * 0.5) * 255, 0, 255);
      normalPixels[off + 1] = clamp((0.5 - dy * inv * 0.5) * 255, 0, 255);
      normalPixels[off + 2] = clamp((0.5 + inv * 0.5) * 255, 0, 255);
      normalPixels[off + 3] = 255;

      const grain = clamp(0.74 + 0.26 * height[idx]!, 0, 1) * 255;
      roughPixels[off] = grain;
      roughPixels[off + 1] = grain;
      roughPixels[off + 2] = grain;
      roughPixels[off + 3] = 255;
    }
  }
  bisqueCache = {
    normal: makeDataTexture(normalPixels, size),
    rough: makeDataTexture(roughPixels, size),
  };
  return bisqueCache;
}

const PORCELAIN_PATCH_COMMON = /* glsl */ `
uniform vec3 uGlazeSunDir;
uniform float uGlazeDepth;
uniform float uGlazeWarmth;
`;

const PORCELAIN_PATCH_ROUGHNESS = /* glsl */ `
#ifdef USE_ROUGHNESSMAP
  float glazeCrack = texelRoughness.r;
  float glazeOpen = texelRoughness.b;
  // Delicate crazing hairlines and glaze pooling in hollows give white-on-white tactile grain.
  float glazePool = mix(0.92, 1.02, glazeOpen);
  diffuseColor.rgb *= glazePool;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.84, 0.83, 0.93), glazeCrack * 0.22);
#endif
`;

const PORCELAIN_PATCH_LIGHTS = /* glsl */ `
{
  vec3 glazeSun = normalize((viewMatrix * vec4(uGlazeSunDir, 0.0)).xyz);
  float glazeNdotL = dot(geometryNormal, glazeSun);
  float glazeNdotV = clamp(dot(geometryNormal, geometryViewDir), 0.0, 1.0);
  float glazeFresnel = pow(1.0 - glazeNdotV, 3.0);
  float glazeChroma = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float glazeRich = clamp(max(uGlazeDepth, smoothstep(0.08, 0.35, glazeChroma)), 0.0, 1.0);

  // Warm light soaking through thin porcelain edges and the shadow terminator.
  float glazeWrap = smoothstep(-0.32, 0.34, glazeNdotL) * (1.0 - smoothstep(0.06, 0.62, glazeNdotL));
  float glazeBack = pow(clamp(dot(geometryViewDir, -glazeSun + geometryNormal * 0.45), 0.0, 1.0), 3.2);
  vec3 glazeSubsurface = mix(vec3(1.0, 0.82, 0.62), diffuseColor.rgb * 1.18, glazeRich);
  reflectedLight.directDiffuse += glazeSubsurface * (glazeWrap * 0.08 + glazeBack * 0.18) * uGlazeWarmth;

  // Cool lilac belongs strictly in the shadows on blank porcelain; lit white stays bright, warm and creamy.
  float glazeShade = 1.0 - smoothstep(-0.22, 0.16, glazeNdotL);
  vec3 shadeTint = mix(vec3(0.76, 0.77, 1.05), vec3(0.92, 0.9, 1.0), glazeRich);
  reflectedLight.indirectDiffuse *= mix(vec3(1.0), shadeTint, glazeShade * (0.64 - 0.38 * glazeRich));

  // Rich underglaze deepens saturation; blank porcelain catches a warm pearly sheen without burning out.
  if (glazeRich > 0.25) {
    float luma = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
    reflectedLight.directDiffuse = mix(vec3(luma), reflectedLight.directDiffuse, 1.0 + 0.16 * glazeRich);
    // The reflected sky leaves pigment visible even inside the cast shadow.
    reflectedLight.indirectDiffuse += diffuseColor.rgb * glazeRich * (0.075 + 0.13 * glazeFresnel);
    reflectedLight.indirectSpecular += vec3(0.96, 0.97, 1.0) * glazeFresnel * 0.11;
  } else {
    vec3 pearl = mix(vec3(0.94, 0.92, 1.03), vec3(1.03, 0.98, 0.9), smoothstep(-0.15, 0.45, glazeNdotL));
    reflectedLight.indirectSpecular += pearl * glazeFresnel * 0.1;
  }
}
`;

function applyGlazeShader(
  material: THREE.MeshPhysicalMaterial,
  name: string,
  depth: number,
  warmth: number,
): THREE.MeshPhysicalMaterial {
  return patchShader(material, {
    name,
    uniforms: {
      uGlazeSunDir: SUN_DIR,
      uGlazeDepth: { value: depth },
      uGlazeWarmth: { value: warmth },
    },
    fragment: {
      after: {
        common: PORCELAIN_PATCH_COMMON,
        roughnessmap_fragment: PORCELAIN_PATCH_ROUGHNESS,
        lights_fragment_end: PORCELAIN_PATCH_LIGHTS,
      },
    },
  });
}

/** Blank glazed porcelain, or any colour of it: rounded, crazed with hairlines, uneven polish, warm through thin parts. */
export function porcelain(color: THREE.ColorRepresentation = PORCELAIN): THREE.MeshPhysicalMaterial {
  const { normal, detail } = glazeTextures();
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.34,
    roughnessMap: detail,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
    ior: 1.52,
    reflectivity: 0.7,
  });
  return applyGlazeShader(material, 'white-porcelain', 0, 1);
}

/** Awake porcelain: vivid, jewel-like colour sealed under thick, wet, crystal-clear glaze. */
export function awake(color: THREE.ColorRepresentation): THREE.MeshPhysicalMaterial {
  const { normal, detail } = glazeTextures();
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.22,
    roughnessMap: detail,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    ior: 1.56,
    reflectivity: 0.85,
  });
  return applyGlazeShader(material, 'white-awake', 1, 0.85);
}

/** Fresh, bright unglazed bisque porcelain for broken faces and snapped edges. */
export function broken(color: THREE.ColorRepresentation = '#fffaf0'): THREE.MeshStandardMaterial {
  const { normal, rough } = bisqueTextures();
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.84,
    roughnessMap: rough,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    emissive: new THREE.Color('#fff4e2'),
    emissiveIntensity: 0.08,
  });
}

/** Lit from inside. `strength` above 1 blooms; keeps a saturated rim and warm-shifted core so orange never washes to pink. */
export function glow(color: THREE.ColorRepresentation, strength = 1.6): THREE.MeshBasicMaterial {
  const material = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    toneMapped: false,
  });
  return patchShader(material, {
    name: 'white-glow',
    uniforms: {
      uGlowStrength: { value: strength },
    },
    vertex: {
      after: {
        common: 'varying vec3 vGlowNormal;\nvarying vec3 vGlowView;',
        project_vertex: `
  vec3 glowN = normal;
  #ifdef USE_INSTANCING
    glowN = mat3(instanceMatrix) * glowN;
  #endif
  vGlowNormal = normalize(normalMatrix * glowN);
  vGlowView = normalize(-mvPosition.xyz);`,
      },
    },
    fragment: {
      after: {
        common: 'varying vec3 vGlowNormal;\nvarying vec3 vGlowView;\nuniform float uGlowStrength;',
        color_fragment: `
  float glowCore = pow(clamp(abs(dot(normalize(vGlowNormal), normalize(vGlowView))), 0.0, 1.0), 1.5);
  vec3 glowBase = diffuseColor.rgb;
  // Shift warm hues toward golden-yellow at the core rather than pale pink; keep cool hues crisp.
  float glowWarm = clamp(glowBase.r - glowBase.b, 0.0, 1.0);
  vec3 glowHot = glowBase + vec3(0.18, 0.26 * glowWarm + 0.16 * (1.0 - glowWarm), 0.06 + 0.18 * (1.0 - glowWarm));
  vec3 glowRim = glowBase * 0.92;
  diffuseColor.rgb = mix(glowRim, glowHot, glowCore * 0.65) * mix(0.95, max(1.0, uGlowStrength), 0.35 + 0.65 * glowCore);`,
      },
    },
  });
}
