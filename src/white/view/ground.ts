// The floor and its banks: blank glaze until colour reaches it.
import * as THREE from 'three';
import { patchShader } from '../../view/materials/index.ts';
import type { World } from '../model/index.ts';
import { BOUNDS, TINTS, heightAt, tintAt } from '../model/index.ts';
import { TIME, TINT_COLORS, porcelain } from './materials.ts';
import type { Frame, Part } from './part.ts';

/** How far the land goes on past the edge of play. */
const MARGIN = 900;
const STEP = 22;

/** The colour amounts as a texture that every shader may read, so plants and creatures can wake with their ground. */
export class PaintTexture {
  readonly uniforms: { tPaint: THREE.IUniform<THREE.DataTexture>; uBounds: THREE.IUniform<THREE.Vector4> };
  private readonly pixels: Uint8Array;
  private readonly shown: Float32Array;

  constructor({ paint }: World) {
    this.pixels = new Uint8Array(paint.amount.length);
    this.shown = new Float32Array(paint.amount.length);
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

  update({ world: { paint }, dt }: Frame): void {
    const share = 1 - Math.exp(-7 * dt);
    for (let i = 0; i < this.shown.length; i++) {
      this.shown[i]! += (paint.amount[i]! - this.shown[i]!) * share;
      this.pixels[i] = this.shown[i]! * 255;
    }
    this.uniforms.tPaint.value.needsUpdate = true;
  }
}

export const PAINT_GLSL = /* glsl */ `
uniform sampler2D tPaint;
uniform vec4 uBounds;
/* 0 blank, 1 in full colour, at a point of the ground. */
float paintAt(vec2 at) { return texture2D(tPaint, clamp((at - uBounds.xy) / uBounds.zw, 0., 1.)).r; }
`;

export class Ground implements Part {
  constructor(scene: THREE.Scene, paint: PaintTexture) {
    const width = BOUNDS.x1 - BOUNDS.x0 + MARGIN * 2;
    const depth = BOUNDS.y1 - BOUNDS.y0 + MARGIN * 2;
    const geometry = new THREE.PlaneGeometry(
      width,
      depth,
      Math.round(width / STEP),
      Math.round(depth / STEP),
    );
    geometry.rotateX(-Math.PI / 2);
    geometry.translate((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.y0 + BOUNDS.y1) / 2);
    const place = geometry.getAttribute('position');
    const tints = new Float32Array(place.count);
    for (let i = 0; i < place.count; i++) {
      place.setY(i, heightAt(place.getX(i), place.getZ(i)));
      tints[i] = tintAt(place.getX(i), place.getZ(i));
    }
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tints, 1));
    geometry.computeVertexNormals();
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, place.getX(i) / 420, place.getZ(i) / 420);

    const mesh = new THREE.Mesh(geometry, floorMaterial(paint));
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  update(): void {}
}

function floorMaterial(paint: PaintTexture): THREE.Material {
  return patchShader(porcelain(), {
    name: 'white-ground',
    uniforms: {
      ...paint.uniforms,
      uTime: TIME,
      uTints: { value: TINTS.map((tint) => new THREE.Color(TINT_COLORS[tint])) },
    },
    vertex: {
      after: {
        common: 'attribute float aTint;\nvarying float vTint;\nvarying vec3 vPlace;',
        begin_vertex: 'vTint = aTint;\nvPlace = position;',
      },
    },
    fragment: {
      after: {
        common: `${PAINT_GLSL}
varying float vTint;
varying vec3 vPlace;
uniform float uTime;
uniform vec3 uTints[5];
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float gColour;`,
        color_fragment: `
  float ragged = noise(vPlace.xz * .021) * .6 + noise(vPlace.xz * .09) * .4;
  float raw = paintAt(vPlace.xz);
  gColour = smoothstep(ragged * .55, ragged * .55 + .3, raw);
  int low = int(clamp(floor(vTint), 0., 3.));
  vec3 tint = mix(uTints[low], uTints[low + 1], smoothstep(.25, .75, vTint - float(low)));
  tint *= .72 + .5 * noise(vPlace.xz * .012) + .14 * noise(vPlace.xz * .16);
  diffuseColor.rgb = mix(diffuseColor.rgb, tint, gColour);
  float edge = gColour * (1. - gColour) * 4.;`,
        emissivemap_fragment: 'totalEmissiveRadiance += tint * edge * .55;',
      },
    },
  });
}
