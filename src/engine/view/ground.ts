// The floor and its banks: smooth porcelain glaze when blank, five distinct living countries when awake.
import * as THREE from 'three';
import { NOISE, NOISE_GLSL, patchShader } from '../../shaders/index.ts';
import type { World } from '../model/index.ts';
import { BOUNDS, GROOVES, GROOVE_HALF, PLACE, START, TINTS, heightAt, tintAt } from '../model/index.ts';
import type { Look } from './materials.ts';
import { TIME, TINT_COLORS, TINT_VIAS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

/** How far the land goes on past the edge of play. */
const MARGIN = 900;
const STEP = 22;

/** So near to its amount a square is there: a small part of one step of the texture. */
const SETTLED = 1e-4;

/** The colour amounts as a texture that every shader may read, so plants and creatures can wake with their ground. */
export class PaintTexture {
  readonly uniforms: { tPaint: THREE.IUniform<THREE.DataTexture>; uBounds: THREE.IUniform<THREE.Vector4> };
  private readonly pixels: Uint8Array;
  private readonly shown: Float32Array;

  constructor({ paint }: World) {
    this.shown = new Float32Array(paint.amount);
    this.pixels = Uint8Array.from(paint.amount, (amount) => amount * 255);
    const texture = new THREE.DataTexture(this.pixels, paint.columns, paint.rows, THREE.RedFormat);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.unpackAlignment = 1;
    texture.needsUpdate = true;
    const { x0, y0, x1, y1 } = BOUNDS;
    this.uniforms = {
      tPaint: { value: texture },
      uBounds: { value: new THREE.Vector4(x0, y0, x1 - x0, y1 - y0) },
    };
  }

  dispose(): void {
    this.uniforms.tPaint.value.dispose();
  }

  update({ world: { paint }, dt }: Frame): void {
    const share = 1 - Math.exp(-7 * dt);
    const { shown, pixels } = this;
    const { amount } = paint;
    let hasChanged = false;
    for (let i = 0; i < shown.length; i++) {
      const off = amount[i]! - shown[i]!;
      // Nearly all of the land stands still at any moment.
      if (off === 0) continue;
      shown[i] = Math.abs(off) < SETTLED ? amount[i]! : shown[i]! + off * share;
      const pixel = (shown[i]! * 255) | 0;
      if (pixels[i] === pixel) continue;
      pixels[i] = pixel;
      hasChanged = true;
    }
    // It goes to the card whole: 30 kB in one go cost less than three's one call for each row.
    if (hasChanged) this.uniforms.tPaint.value.needsUpdate = true;
  }
}

export const PAINT_GLSL = /* glsl */ `
uniform sampler2D tPaint;
uniform vec4 uBounds;
/* 0 blank, 1 in full colour, at a point of the ground. */
float paintAt(vec2 at) { return texture2D(tPaint, clamp((at - uBounds.xy) / uBounds.zw, 0., 1.)).r; }
`;

/** Exact groove height offset from model/land.ts, subtracted from vertices' base-gradient so grooves are shaded purely per pixel. */
function grooveHeightAt(x: number, z: number): number {
  let h = 0;
  for (const g of GROOVES) {
    const off = Math.abs(Math.hypot(x - g.x, z - g.y) - g.r) / GROOVE_HALF;
    if (off < 1.6) h -= 11 * Math.exp(-off * off * 2.2) - 3 * Math.exp(-((off - 1.15) ** 2) * 9);
  }
  return h;
}

// Round the joins between intersecting banks before deriving normals. Filtering the heights
// as well as the lighting keeps the silhouette smooth. Grooves are added back at full depth.
function roundBanks(base: Float32Array, columns: number): void {
  const weights = [1, 6, 15, 20, 15, 6, 1];
  const temp = new Float32Array(base.length);
  const last = base.length - columns;
  for (let i = 0; i < base.length; i++) {
    const row = i - (i % columns);
    let sum = 0;
    for (let j = -3; j <= 3; j++) {
      sum += weights[j + 3]! * base[Math.min(row + columns - 1, Math.max(row, i + j))]!;
    }
    temp[i] = sum / 64;
  }
  for (let i = 0; i < base.length; i++) {
    const col = i % columns;
    let sum = 0;
    for (let j = -3; j <= 3; j++) {
      sum += weights[j + 3]! * temp[Math.min(last + col, Math.max(col, i + j * columns))]!;
    }
    base[i] = sum / 64;
  }
}

export class Ground implements Part {
  private readonly geometry: THREE.PlaneGeometry;
  private readonly ray = new THREE.Vector3();

  constructor(scene: THREE.Scene, paint: PaintTexture, look: Look) {
    const width = BOUNDS.x1 - BOUNDS.x0 + MARGIN * 2;
    const depth = BOUNDS.y1 - BOUNDS.y0 + MARGIN * 2;
    const geometry = new THREE.PlaneGeometry(
      width,
      depth,
      Math.round(width / STEP),
      Math.round(depth / STEP),
    );
    this.geometry = geometry;
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.y0 + BOUNDS.y1) / 2);
    const place = geometry.getAttribute('position');
    const norm = geometry.getAttribute('normal');
    const tints = new Float32Array(place.count);
    const baseGrads = new Float32Array(place.count * 2);
    const columns = geometry.parameters.widthSegments + 1;
    const base = new Float32Array(place.count);
    for (let i = 0; i < place.count; i++) {
      const x = place.getX(i);
      const z = place.getZ(i);
      const groove = grooveHeightAt(x, z);
      base[i] = heightAt(x, z) - groove;
      place.setY(i, groove);
      tints[i] = tintAt(x, z);
    }
    roundBanks(base, columns);
    // Broaden the blend at the crests where two capsule walls meet. Keep
    // the shallows and plant roots at their original height.
    const crests = base.slice();
    roundBanks(crests, columns);
    roundBanks(crests, columns);
    for (let i = 0; i < base.length; i++) {
      const weight = THREE.MathUtils.smoothstep(base[i]!, 24, 102);
      base[i] = THREE.MathUtils.lerp(base[i]!, crests[i]!, weight);
    }
    const dx = width / (columns - 1);
    const dz = depth / geometry.parameters.heightSegments;
    for (let i = 0; i < base.length; i++) {
      place.setY(i, place.getY(i) + base[i]!);
      const column = i % columns;
      const dhdx = column === 0 || column === columns - 1 ? 0 : (base[i + 1]! - base[i - 1]!) / (2 * dx);
      const dhdz =
        i < columns || i >= base.length - columns ? 0 : (base[i + columns]! - base[i - columns]!) / (2 * dz);
      baseGrads[i * 2] = dhdx;
      baseGrads[i * 2 + 1] = dhdz;
      const inv = 1 / Math.hypot(dhdx, 1, dhdz);
      norm.setXYZ(i, -dhdx * inv, inv, -dhdz * inv);
    }
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));
    geometry.setAttribute('aBaseGrad', new THREE.BufferAttribute(baseGrads, 2));
    norm.needsUpdate = true;

    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, place.getX(i) / 420, place.getZ(i) / 420);

    const mesh = new THREE.Mesh(geometry, floorMaterial(paint, look));
    mesh.receiveShadow = true;
    // It costs more for each pixel than anything else and fills the screen. Drawn after all that stands on it and before
    // the glass and the smoke, it is not worked out where something hides it.
    mesh.renderOrder = 10;
    scene.add(mesh);
  }

  update({ lens }: Frame): void {
    // The plane index runs across x, one row at a time. Project the frustum
    // down to the lowest possible groove and submit only intersecting rows.
    // Keep sky-facing rays at the fog cutoff so the horizon stays continuous.
    const eye = lens.position;
    let back = eye.z;
    let front = eye.z;
    for (let i = 0; i < 4; i++) {
      const ray = this.ray
        .set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, 1)
        .unproject(lens)
        .sub(eye);
      const reach = ray.y < 0 ? Math.min(1, (eye.y + 32) / -ray.y) : 1;
      back = Math.min(back, eye.z + reach * ray.z);
      front = Math.max(front, eye.z + reach * ray.z);
    }
    const { widthSegments, heightSegments, height } = this.geometry.parameters;
    const step = height / heightSegments;
    const origin = BOUNDS.y0 - MARGIN;
    const first = Math.max(0, Math.floor((back - origin) / step) - 1);
    const end = Math.min(heightSegments, Math.ceil((front - origin) / step) + 1);
    const row = widthSegments * 6;
    this.geometry.setDrawRange(first * row, Math.max(0, end - first) * row);
  }
}

/** The floor takes the sun as it is, and from the rim light, which is weak, its plain brightness only: its glint on level
 * ground goes away from the camera, so nobody has ever seen it, and it cost two highlights for every pixel. */
function floorLights(): string {
  const all = THREE.ShaderChunk.lights_fragment_begin;
  // The light with a shadow comes first in three's list.
  const sun = all.replace('i < NUM_DIR_LIGHTS;', 'i < NUM_DIR_LIGHT_SHADOWS;');
  if (sun === all) throw new Error('three has another way with its lights now');
  return `${sun}
#if NUM_DIR_LIGHTS > NUM_DIR_LIGHT_SHADOWS
  reflectedLight.directDiffuse += saturate(dot(geometryNormal, directionalLights[NUM_DIR_LIGHT_SHADOWS].direction))
    * directionalLights[NUM_DIR_LIGHT_SHADOWS].color * BRDF_Lambert(material.diffuseContribution) * (1. - material.specularColor);
#endif`;
}

function floorMaterial(paint: PaintTexture, look: Look): THREE.Material {
  // Where a land begins red, its shore is a deep pool of ruby glaze.
  const isRuby = tintAt(START.x, START.y) < 0.5;
  const old = PLACE.old && tintAt(PLACE.old.x, PLACE.old.y) < 0.5 ? PLACE.old : undefined;
  const grooveVecs = GROOVES.map((g) => new THREE.Vector3(g.x, g.y, g.r));
  // A shader knows no empty lists.
  if (!grooveVecs.length) grooveVecs.push(new THREE.Vector3());
  return patchShader(porcelain(look.clay), {
    name: 'white-ground',
    uniforms: {
      ...paint.uniforms,
      ...NOISE,
      uTime: TIME,
      uVias: { value: TINT_VIAS.map((via) => new THREE.Color(via)) },
      uTints: { value: TINTS.map((tint) => new THREE.Color(TINT_COLORS[tint])) },
      uGrooves: { value: grooveVecs },
      uWash: { value: new THREE.Color(look.pattern?.wash ?? '#000') },
      uLine: { value: new THREE.Color(look.pattern?.line ?? '#000') },
    },
    vertex: {
      after: {
        common:
          'attribute float aTint;\nattribute vec2 aBaseGrad;\nvarying float vTint;\nvarying vec2 vBaseGrad;\nvarying vec3 vPlace;',
        begin_vertex: 'vTint = aTint;\nvBaseGrad = aBaseGrad;\nvPlace = position;',
      },
    },
    fragment: {
      instead: { lights_fragment_begin: floorLights() },
      before: {
        opaque_fragment: `
  // Keep clearcoat glints on the shore, but tint grazing reflections with ruby.
  // Otherwise the low poster angle turns most of the pool milk-white.
  float ruby = shore * gColour * (1. - edge);
  outgoingLight = mix(outgoingLight,
    vec3(.82 * outgoingLight.r + .08, outgoingLight.g * .19, outgoingLight.b * .27), ruby);`,
      },
      after: {
        common: `${PAINT_GLSL}
varying float vTint;
varying vec2 vBaseGrad;
varying vec3 vPlace;
uniform float uTime;
uniform vec3 uWash, uLine;
uniform vec3 uTints[5];
uniform vec3 uVias[4];
uniform vec3 uGrooves[${Math.max(1, GROOVES.length)}];
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
${NOISE_GLSL}float gColour;
float gGroove;
vec2 gGrad;
vec2 gRise;
vec3 gTint;
${look.pattern?.glsl ?? 'vec2 patternAt(vec2 p) { return vec2(0.); }'}
vec2 grooveEval(vec2 p, out float inGroove) {
  vec2 grad = vec2(0.0);
  inGroove = 0.0;
  for (int i = 0; i < ${GROOVES.length}; i++) {
    vec3 g = uGrooves[i];
    vec2 rel = p - g.xy;
    if (abs(rel.y) > g.z + ${(1.75 * GROOVE_HALF).toFixed(1)}) continue;
    float dist = max(length(rel), 0.001);
    float signedOff = dist - g.z;
    float off = abs(signedOff) / ${GROOVE_HALF.toFixed(1)};
    if (off < 1.75) {
      // Exact analytical derivative of heightAt's groove dip + raised ceramic lip, with smooth fade at 1.75.
      float fade = 1.0 - smoothstep(1.5, 1.75, off);
      float lip = off - 1.15;
      float dhdOff = (48.4 * off * exp(-off * off * 2.2) - 54.0 * lip * exp(-lip * lip * 9.0)) * fade;
      float dhdR = dhdOff * (signedOff >= 0.0 ? 1.0 : -1.0) / ${GROOVE_HALF.toFixed(1)};
      grad += (rel / dist) * dhdR;
      if (off < 1.0) inGroove = max(inGroove, 1.0 - off * off);
    }
  }
  return grad;
}`,
        color_fragment: `
  // Organic domain-warped paint sample removes any grid blockiness along the waking front.
  vec2 warp = vec2(noise(vPlace.xz * .017), noise(vPlace.xz * .017 + 19.4)) - .5;
  float raw = paintAt(vPlace.xz + warp * 18.);
  float ragged = noise(vPlace.xz * .024 + warp * 1.4) * .62 + noise(vPlace.xz * .085) * .38;
  // A translucent band of pigment under a smooth, hot meniscus.
  float wet = raw + (ragged - .5) * .07;
  float shore = ${isRuby ? `smoothstep(${(START.y - 460).toFixed(1)}, ${(START.y - 240).toFixed(1)}, vPlace.z)` : '0.'};
  // So does the old shore, where the title is.
  ${old ? `shore = max(shore, smoothstep(${(old.y - 410).toFixed(1)}, ${(old.y - 190).toFixed(1)}, vPlace.z) * (1. - smoothstep(${(old.y + 420).toFixed(1)}, ${(old.y + 620).toFixed(1)}, vPlace.z)));` : ''}
  // The shore starts with a generous soft falloff. Concentrate that gradient
  // in a narrow rim here, leaving the steeper edges of earned pools untouched.
  gColour = smoothstep(.22 + .05 * shore, .46 - .06 * shore, wet);
  // Pigment gathers just inside the rim, as it does when a glaze runs and stops.
  float gather = smoothstep(.34, .5, wet) * (1. - smoothstep(.5, .84, wet)) * (1. - shore);
  vec2 at = vPlace.xz + warp * 18.;
  // Only the rim of a pool rises. Everywhere else two looks at the paint are saved.
  gRise = vec2(0.);
  if (wet > .16 && wet < .6) {
    gRise = vec2(paintAt(at + vec2(16., 0.)), paintAt(at + vec2(0., 16.))) - raw;
    gRise *= smoothstep(.16, .3, wet) * (1. - smoothstep(.38, .6, wet));
  }

  gGrad = grooveEval(vPlace.xz, gGroove);

  // Nothing of the painting shows through full colour.
  vec2 china = gColour < 1. ? patternAt(vPlace.xz) * (1. - gColour) : vec2(0.);
  float brush = .75 + .5 * ragged;
  diffuseColor.rgb = mix(diffuseColor.rgb, uWash, china.x * .42 * brush);
  diffuseColor.rgb = mix(diffuseColor.rgb, uLine, china.y * .5 * brush);

  int low = int(clamp(floor(vTint), 0., 3.));
  float share = smoothstep(.12, .88, vTint - float(low));
  vec3 tint = share < .5 ? mix(uTints[low], uVias[low], share * 2.) : mix(uVias[low], uTints[low + 1], share * 2. - 1.);

  // Each colour country has its own surface texture and movement (meadow, gold ripples, mossy mounds, blue water caustics, violet hills).
  float blueWater = smoothstep(2.4, 3.1, vTint) * (1. - smoothstep(3.5, 4.1, vTint));
  tint = mix(tint, vec3(.75, .005, .024), shore);
  // On blank ground the tint is only a breath in the hairlines: there it needs no grain.
  float grain = 1.04;
  if (gColour > 0.) {
    if (blueWater < 1.) grain = .82 + .32 * noise(vPlace.xz * .014) + .12 * noise(vPlace.xz * .14);
    if (blueWater > 0.) {
      float caustic = sin(vPlace.x * .038 + uTime * 2.1 + noise(vPlace.xz * .02) * 3.5) * cos(vPlace.z * .042 - uTime * 1.7);
      grain = mix(grain, .94 + .16 * caustic, blueWater);
    }
  }
  tint *= grain;
  gTint = tint;

  // Polished carved grooves catch a subtle luminous ceramic sheen and crisp trough depth without looking like rails.
  diffuseColor.rgb = mix(diffuseColor.rgb, tint, gColour);
  // Deep pigment settles in the trough, while the lip stays bright.
  diffuseColor.rgb *= 1. - gGroove * mix(.03, .1, gColour);
  diffuseColor.rgb *= 1. + (ragged - .5) * mix(.04, .18, gColour);
  float edge = gColour * (1. - gColour) * 4.;
  diffuseColor.rgb *= 1. - .34 * gather;`,
        normal_fragment_begin: `
  // Replace coarse triangle-interpolated groove normal with exact per-pixel analytical normal (zero saw-tooth!).
  vec3 worldN = normalize(vec3(-(vBaseGrad.x + gGrad.x * 1.2 + gRise.x * 3.4), 1.0, -(vBaseGrad.y + gGrad.y * 1.2 + gRise.y * 3.4)));
  normal = normalize((viewMatrix * vec4(worldN, 0.0)).xyz);
  nonPerturbedNormal = normal;`,
        roughnessmap_fragment: `
  // Shallow blue water and worn grooves polish smoother; waking glaze gleams wet.
  float isBlue = smoothstep(2.4, 3.1, vTint) * (1. - smoothstep(3.5, 4.1, vTint)) * gColour;
  roughnessFactor *= mix(1., .52, max(gGroove * .7, isBlue));
  #ifdef USE_ROUGHNESSMAP
    // A whisper of sleeping colour rests inside the hairline cracks even on blank ground.
    diffuseColor.rgb = mix(diffuseColor.rgb, gTint, texelRoughness.r * (1. - gColour) * .12);
  #endif`,
        emissivemap_fragment: `
  totalEmissiveRadiance += gTint * edge * mix(.14, .5, shore);`,
        lights_fragment_end: `
  // Elongated reflections of the studio windows. Use the actual eye ray and the large
  // surface normal so the highlights glide across the floor without glittering.
  vec3 skyRay = reflect(normalize(vPlace - cameraPosition), worldN);
  float across = skyRay.x + (ragged - .5) * .012;
  float warm = 1. - smoothstep(.0, .088, abs(across + .17));
  float cool = 1. - smoothstep(.0, .135, abs(across - .24));
  float thread = 1. - smoothstep(.0, .012, abs(across + .10));
  float polish = smoothstep(.06, .44, skyRay.y) * (1. - smoothstep(.68, .94, skyRay.y));
  reflectedLight.indirectSpecular += (${look.windows ? 'vec3(.3, .74, 1.)' : 'vec3(1., .84, .56)'} * (.31 * warm + .21 * thread)
      + vec3(.60, .70, 1.) * .22 * cool) * polish * (1. - .82 * gColour)${look.shine === undefined ? '' : ` * ${look.shine.toFixed(2)}`};`,
      },
    },
  });
}
