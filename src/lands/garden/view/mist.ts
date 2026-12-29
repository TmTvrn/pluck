// Morning mist: it lies on the high ground between the paths, so that the terraces seem to float. It thins where the land wakes.
import * as THREE from 'three';
import { NOISE, NOISE_GLSL, patchShader } from '../../../shaders/index.ts';
import { BOUNDS, heightAt, outside } from '../../../engine/model/index.ts';
import type { Frame, PaintTexture, Part } from '../../../engine/view/index.ts';
import { PAINT_GLSL, TIME } from '../../../engine/view/index.ts';

const STEP = 75;
const MARGIN = 900;

export class Mist implements Part {
  constructor(scene: THREE.Scene, paint: PaintTexture) {
    const [wide, deep] = [BOUNDS.x1 - BOUNDS.x0 + 2 * MARGIN, BOUNDS.y1 - BOUNDS.y0 + 2 * MARGIN];
    const geometry = new THREE.PlaneGeometry(wide, deep, Math.round(wide / STEP), Math.round(deep / STEP));
    geometry.rotateX(-Math.PI / 2).translate((BOUNDS.x0 + BOUNDS.x1) / 2, 0, (BOUNDS.y0 + BOUNDS.y1) / 2);
    const at = geometry.getAttribute('position');
    const thick = new Float32Array(at.count);
    for (let i = 0; i < at.count; i++) {
      const [x, y] = [at.getX(i), at.getZ(i)];
      const out = outside(x, y);
      at.setY(i, heightAt(x, y) + 24);
      thick[i] = THREE.MathUtils.smoothstep(out, 95, 330);
    }
    // Over the paths and the hollows there is none. Nothing is drawn there, and that is where you look.
    const corners = [...geometry.index!.array];
    const some: number[] = [];
    for (let i = 0; i < corners.length; i += 3) {
      const three = corners.slice(i, i + 3);
      if (three.some((corner) => thick[corner]! > 0)) some.push(...three);
    }
    geometry.setIndex(some);
    geometry.setAttribute('aThick', new THREE.BufferAttribute(thick, 1));
    const material = patchShader(
      new THREE.MeshBasicMaterial({ color: '#f2fbf3', transparent: true, depthWrite: false }),
      {
        name: 'garden-mist',
        uniforms: { ...paint.uniforms, ...NOISE, uTime: TIME },
        vertex: {
          after: {
            common: 'attribute float aThick; varying float vThick; varying vec3 vPlace; uniform float uTime;',
            begin_vertex: `
  vThick = aThick; vPlace = position;
  transformed.y += 13. * sin(position.x * .007 + uTime * .25) * sin(position.z * .006 - uTime * .19);`,
          },
        },
        fragment: {
          after: {
            common: `${PAINT_GLSL}
varying float vThick; varying vec3 vPlace; uniform float uTime;
${NOISE_GLSL}`,
            color_fragment: `
  vec2 slow = vec2(uTime * 9., uTime * 4.);
  float billow = .6 * noise((vPlace.xz + slow) * .0042) + .28 * noise((vPlace.xz - slow * .7) * .011) + .12 * noise(vPlace.xz * .03 + uTime * .1);
  diffuseColor.a = vThick * smoothstep(.22, .72, billow + .34 * vThick - .16) * .86;
  diffuseColor.a *= 1. - .55 * paintAt(clamp(vPlace.xz, uBounds.xy, uBounds.xy + uBounds.zw));
  /* Brighter on top of each billow. */
  diffuseColor.rgb *= .93 + .1 * smoothstep(.35, .75, billow);`,
          },
        },
      },
    );
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    scene.add(mesh);
  }

  update(_frame: Frame): void {
    // It moves in the shader.
  }
}
