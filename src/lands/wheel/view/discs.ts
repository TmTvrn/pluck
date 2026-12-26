// The wheels: thick discs of clay with a spiral drawn into them by somebody's finger, and pegs round the rim that show from
// afar how fast they go. The faster they turn the hotter the spiral glows; then it flashes, and everybody flies.
import * as THREE from 'three';
import { TAU } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import type { Frame, PaintTexture, Part } from '../../../engine/view/index.ts';
import { PAINT_GLSL, TIME, awake, porcelain, tintColor } from '../../../engine/view/index.ts';
import type { Wheel, Works } from '../sim/index.ts';

/** How high the top of a wheel lies over the ground, and how far it goes down into it. */
export const DISC = 13;
const DEEP = 22;
/** Between two pegs, along the rim. The same on every wheel, so that gears could really mesh. */
const PEG = 62;

interface Disc {
  wheel: Wheel;
  mesh: THREE.Mesh;
  pegs: THREE.InstancedMesh;
  heat: { value: number };
  flash: { value: number };
  way: { value: number };
}

export class Discs implements Part {
  private readonly discs: Disc[];

  constructor(scene: THREE.Scene, paint: PaintTexture, { wheels }: Works, clay: string) {
    const [knob, stuff] = [pegGeometry(), awake('#ffffff')];
    this.discs = wheels.map((wheel) => {
      const uniforms = {
        ...paint.uniforms,
        uTime: TIME,
        uHeat: { value: 0 },
        uFlash: { value: 0 },
        uWay: { value: 1 },
        uSpan: { value: new THREE.Vector2(wheel.r0, wheel.r) },
        uTint: { value: tintColor(wheel.x, wheel.y) },
      };
      const mesh = new THREE.Mesh(discGeometry(wheel), discStuff(uniforms, clay));
      const count = Math.round((TAU * wheel.r) / PEG);
      const pegs = new THREE.InstancedMesh(knob, stuff, count);
      const [cream, bright] = [new THREE.Color('#fff1da'), uniforms.uTint.value.clone()];
      const place = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * TAU;
        place.makeTranslation(Math.cos(angle) * (wheel.r - 15), DISC - 2, Math.sin(angle) * (wheel.r - 15));
        pegs.setMatrixAt(i, place);
        pegs.setColorAt(i, i % 3 ? cream : bright);
      }
      mesh.receiveShadow = pegs.receiveShadow = true;
      mesh.add(pegs);
      mesh.position.set(wheel.x, 0, wheel.y);
      scene.add(mesh);
      const { uHeat: heat, uFlash: flash, uWay: way } = uniforms;
      return { wheel, mesh, pegs, heat, flash, way };
    });
  }

  update({ dt, time, focus, calm }: Frame): void {
    for (const { wheel, mesh, heat, flash, way } of this.discs) {
      mesh.visible = Math.hypot(focus.x - wheel.x, focus.y - wheel.y) < 2100;
      mesh.rotation.y = -wheel.turn;
      const hot = Math.max(0, (wheel.share - 0.45) / 0.55);
      heat.value += (hot - heat.value) * (1 - Math.exp(-9 * dt));
      flash.value = wheel.flung;
      way.value = Math.sign(wheel.speed || 1);
      // It begins to rattle on its axle before it lets go.
      const shake = calm ? 0 : hot * hot * 0.008;
      mesh.rotation.x = shake * Math.sin(time * 47);
      mesh.rotation.z = shake * Math.cos(time * 53);
      mesh.position.y = wheel.flung * 7 * Math.abs(Math.sin(wheel.flung * 9));
    }
  }
}

function discGeometry({ r0, r }: Wheel): THREE.BufferGeometry {
  const rows: [number, number][] = [
    [r, -DEEP],
    [r, DISC - 5],
    [r - 2, DISC - 1.5],
    [r - 6, DISC],
  ];
  // Low ridges where a finger went round.
  const steps = Math.round((r - r0) / 11);
  for (let i = 1; i < steps; i++) {
    const at = r - 6 - ((r - 6 - r0) * i) / steps;
    rows.push([at, DISC - 1.4 + 1.4 * Math.cos(i * 2.1)]);
  }
  rows.push([Math.max(0.01, r0 + (r0 ? 6 : 0)), DISC]);
  if (r0) rows.push([r0 + 1, DISC - 3], [r0, -DEEP]);
  return new THREE.LatheGeometry(
    rows.map(([x, y]) => new THREE.Vector2(x, y)),
    Math.max(48, Math.round(r / 4)),
  );
}

/** A round-headed peg, like the ones that hold a cupboard together. */
function pegGeometry(): THREE.BufferGeometry {
  return new THREE.LatheGeometry(
    [
      [0, 17],
      [5, 16],
      [8.6, 12.5],
      [9.6, 8],
      [8.4, 3.5],
      [6.2, 1.5],
      [6.2, 0],
    ]
      .reverse()
      .map(([x, y]) => new THREE.Vector2(x, y)),
    16,
  );
}

function discStuff(uniforms: Record<string, THREE.IUniform>, clay: string): THREE.MeshPhysicalMaterial {
  const material = porcelain(clay);
  return patchShader(material, {
    name: 'wheel-disc',
    uniforms,
    vertex: {
      after: {
        common: 'varying vec3 vDisc;\nvarying vec2 vGround;',
        begin_vertex: 'vDisc = position;\nvGround = (modelMatrix * vec4(position, 1.)).xz;',
      },
    },
    fragment: {
      after: {
        common: `${PAINT_GLSL}
uniform float uTime, uHeat, uFlash, uWay;
uniform vec2 uSpan;
uniform vec3 uTint;
varying vec3 vDisc;
varying vec2 vGround;`,
        color_fragment: `
  float discR = length(vDisc.xz);
  float discTurn = atan(vDisc.z, vDisc.x) / 6.2831853;
  float discIn = clamp((discR - uSpan.x) / (uSpan.y - uSpan.x), 0., 1.);
  float discPaint = smoothstep(.12, .7, paintAt(vGround));
  // Three arms wound up toward the middle: where they are shows how it turns.
  float arm = fract(discTurn * 3. - discR * .0062);
  float soft = fwidth(discR) * .0062 + .012;
  float groove = smoothstep(.0, soft, arm) * (1. - smoothstep(.2, .2 + soft, arm));
  groove *= smoothstep(uSpan.x + 18., uSpan.x + 40., discR) * (1. - smoothstep(uSpan.y - 46., uSpan.y - 34., discR));
  float ringLine = 1. - smoothstep(2.5, 2.5 + fwidth(discR) * 1.5, abs(discR - (uSpan.y - 33.)));
  vec3 bare = diffuseColor.rgb;
  vec3 wet = mix(uTint * .94, uTint * uTint * 1.05 + .05, .35);
  diffuseColor.rgb = mix(bare * vec3(.93, .86, .82), wet, discPaint);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(bare * vec3(.72, .5, .4), mix(wet, vec3(1., .93, .8), .55), discPaint), groove * .85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .94, .84), ringLine * .8);`,
        lights_fragment_end: `
  // It heats up from the rim inwards.
  float edge = smoothstep(1. - uHeat * 1.05, 1.02 - uHeat * .7, discIn) * uHeat;
  float beat = .75 + .25 * sin(uTime * 26.);
  reflectedLight.indirectDiffuse += vec3(1., .34, .05) * edge * (.35 + groove * 1.7) * beat;
  float ringFlash = 1. - smoothstep(.0, .16, abs(discIn - (1. - uFlash) * 1.25));
  reflectedLight.indirectDiffuse += vec3(1., .86, .5) * (ringFlash * uFlash * 1.6 + uFlash * uFlash * .5);`,
      },
    },
  });
}
