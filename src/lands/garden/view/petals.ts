// The flower itself: rings of thick glazed petals, and on the floor the exact place where each will fall.
import * as THREE from 'three';
import { patchShader } from '../../../shaders/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { TIME, TINT_COLORS, awake } from '../../../engine/view/index.ts';
import { TINTS } from '../../../engine/model/index.ts';
import type { Flower } from '../sim/index.ts';
import { BUD, middleOf } from '../sim/index.ts';
import { PETAL_GLSL, PETAL_NORMAL, petalGeometry } from './shape.ts';

/** A petal torn off: whole, tumbling away. */
interface Loose {
  /** Seconds since it came off; below 0 it is on. */
  since: number;
  angle: number;
  wasOn: boolean;
}
interface Drawn {
  loose: Loose[];
  petals: THREE.InstancedMesh;
  state: THREE.InstancedBufferAttribute;
  marks: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
}
const PLACE = new THREE.Matrix4();
const STEP = new THREE.Matrix4();
const TUMBLE = new THREE.Euler();
/** How long a torn petal flies before it has shrunk away. */
const FLIGHT = 1.35;

export class Petals implements Part {
  private readonly flower: Flower;
  private readonly drawn: Drawn[];
  /** Shown a little behind the truth, so that they swell softly. */
  private swell = 0;

  constructor(scene: THREE.Scene, flower: Flower) {
    this.flower = flower;
    this.drawn = BUD.layers.map(({ r, long, petals: count }, place) => {
      const uniforms = { uHinge: { value: new THREE.Vector2(r, long) }, uTime: TIME };
      const geometry = petalGeometry(place);
      const state = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      state.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aState', state);
      const petals = new THREE.InstancedMesh(geometry, glaze(uniforms), count);
      petals.customDepthMaterial = patchShader(new THREE.MeshDepthMaterial(), {
        name: 'bud-petal-depth',
        uniforms,
        vertex: {
          after: {
            common: PETAL_GLSL,
            begin_vertex: '  transformed = petalPoint(position.x, position.y);',
          },
        },
      });
      petals.castShadow = petals.receiveShadow = true;
      const marks = new THREE.InstancedMesh(petalGeometry(place, [1]), mark(r, long), count);
      marks.renderOrder = 2;
      for (const mesh of [petals, marks]) {
        mesh.frustumCulled = false;
        mesh.userData.isEverywhere = true;
        scene.add(mesh);
      }
      const loose = Array.from({ length: count }, () => ({ since: -1, angle: 0, wasOn: false }));
      return { petals, state, marks, loose };
    });
  }

  update({ dt, time, calm }: Frame): void {
    const { flower } = this;
    const { mood, since } = flower;
    const isTense = mood === 'swelling' || (mood === 'folding' && since < BUD.tremble);
    const wanted = mood === 'swelling' ? Math.min(1, since / BUD.swell) : 0;
    this.swell += (wanted - this.swell) * (1 - Math.exp(-12 * dt));
    this.drawn.forEach(({ petals, state, marks, loose }, place) => {
      const layer = flower.layers.find((each) => each.place === place);
      const color = COLORS[layer?.tint ?? 0]!;
      let flying = 0;
      loose.forEach((each, slot) => {
        const petal = layer?.petals[slot];
        const isOn = petal !== undefined && petal.life > 0;
        // Only a petal that was struck off flies: one that goes with its whole layer is dealt with by the shards.
        if (each.wasOn && petal && !isOn) Object.assign(each, { since: 0, angle: middleOf(layer!, slot) });
        if (isOn) each.since = -1;
        each.wasOn = isOn;
        if (each.since < 0) return;
        each.since += dt;
        if (each.since > FLIGHT) each.since = -1;
        else flying++;
      });
      petals.visible = layer !== undefined || flying > 0;
      marks.visible = layer !== undefined && mood === 'swelling' && !layer.isOpening;
      loose.forEach((each, slot) => {
        if (each.since < 0) {
          if (!layer) petals.setMatrixAt(slot, HIDDEN);
          return;
        }
        state.setXYZW(slot, 0.82, 1, 0, 1);
        flyAway(place, slot, each, calm);
        petals.setMatrixAt(slot, PLACE);
        if (layer) petals.setColorAt(slot, color);
      });
      state.needsUpdate = petals.instanceMatrix.needsUpdate = true;
      if (!layer) return;
      const breath = 0.02 * Math.sin(time * 1.7 + place);
      layer.petals.forEach((petal, slot) => {
        if (loose[slot]!.since >= 0) {
          marks.setMatrixAt(slot, HIDDEN);
          return;
        }
        const shake = Math.exp(-petal.since * 9) * Math.sin(petal.since * 70) * 0.09;
        const tremble = isTense && !calm ? 0.022 * Math.sin(time * 58 + slot * 2.4) * (0.4 + since) : 0;
        const open = Math.max(0, layer.open + (layer.open < 0.5 ? breath : 0) + shake + tremble);
        const grown = petal.life > 0 ? Math.max(0, layer.grown * (2 - layer.grown)) : 0;
        const full = Math.max(this.swell, petal.load / BUD.swallows);
        state.setXYZW(slot, open, grown, full, petal.life === 1 ? 1 : 0);
        PLACE.makeRotationY(-middleOf(layer, slot));
        petals.setMatrixAt(slot, PLACE);
        PLACE.setPosition(0, 5, 0);
        marks.setMatrixAt(slot, petal.life > 0 ? PLACE : HIDDEN);
        petals.setColorAt(slot, color);
      });
      state.needsUpdate = petals.instanceMatrix.needsUpdate = marks.instanceMatrix.needsUpdate = true;
      petals.instanceColor!.needsUpdate = true;
      const falls = BUD.swell + (flower.layers.length - 1 - place) * BUD.apart;
      marks.material.uniforms.uFill!.value = Math.min(1, since / falls);
      marks.material.uniforms.uLock!.value = since > BUD.swell - BUD.still ? 1 : 0;
    });
  }
}
/** Up and outward, turning over its own middle, and small at the end. */
function flyAway(place: number, slot: number, { since: t, angle }: Loose, calm: boolean): void {
  const { r, long } = BUD.layers[place]!;
  const middle = r + long * 0.5;
  const way = slot % 2 ? 1 : -1;
  const turn = calm ? 0.35 : 1;
  const size = 1 - Math.max(0, (t - 0.85) / (FLIGHT - 0.85)) ** 2;
  PLACE.makeRotationY(-angle);
  PLACE.multiply(STEP.makeTranslation(middle + 330 * t, 24 + 620 * t - 560 * t * t, way * 90 * t));
  TUMBLE.set(way * 5.2 * t * turn, way * 2.4 * t * turn, 3.4 * t * turn);
  PLACE.multiply(STEP.makeRotationFromEuler(TUMBLE));
  PLACE.multiply(STEP.makeScale(size, size, size));
  PLACE.multiply(STEP.makeTranslation(-middle, -24, 0));
}
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const COLORS = TINTS.map((tint) => new THREE.Color(TINT_COLORS[tint]));

function glaze(uniforms: Record<string, THREE.IUniform>): THREE.MeshPhysicalMaterial {
  return patchShader(awake('#ffffff'), {
    name: 'bud-petal',
    uniforms,
    vertex: {
      after: {
        common: `${PETAL_GLSL}\nvarying vec3 vOn;\nvarying vec4 vState;`,
        beginnormal_vertex: PETAL_NORMAL,
        begin_vertex: `
  vOn = position;
  vState = aState;
  transformed = petalPoint(position.x, position.y);`,
      },
    },
    fragment: {
      after: {
        common: 'varying vec3 vOn;\nvarying vec4 vState;\nuniform float uTime;',
        color_fragment: `
  vec3 own = diffuseColor.rgb;
  float across = abs(vOn.y);
  // Deep where it is hinged, light toward the tip, pale and creamy on the inside.
  diffuseColor.rgb = mix(own * .52, mix(own, vec3(1.), .16), smoothstep(-.1, .85, vOn.x));
  if (vOn.z > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, mix(own, vec3(1., .9, .72), .42), smoothstep(.05, .7, vOn.x));
  // Veins fan out from the hinge.
  float vein = abs(fract(vOn.y * 3.5 / (.35 + vOn.x * .75) + .5) - .5);
  diffuseColor.rgb *= 1. - .3 * (1. - smoothstep(.03, .1, vein)) * (1. - vOn.x) ;
  // A line of gold along the rim, like the ruins.
  float gold = smoothstep(.83, .87, across) * (1. - smoothstep(.92, .96, across)) + smoothstep(.9, .92, vOn.x) * (1. - smoothstep(.95, .97, vOn.x)) * step(across, .83);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .72, .26), clamp(gold, 0., 1.) * .9);
  // Cracked: raw white clay shows in jagged lines.
  float jag = abs(vOn.y - .16 * sin(vOn.x * 21.) - .09 * sin(vOn.x * 47.) + .1);
  float jag2 = abs(vOn.x - .55 - .12 * sin(vOn.y * 13.) - .05 * sin(vOn.y * 31.));
  float crack = vState.w * (1. - smoothstep(.018, .04, min(jag, jag2)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .97, .92), crack);`,
        lights_fragment_end: `
  // What it has swallowed glows through the clay.
  float hot = vState.z * (1. - smoothstep(.1, .95, length(vec2(vOn.y, (vOn.x - .45) * 1.5))));
  reflectedLight.indirectDiffuse += vec3(1., .36, .06) * hot * (1.1 + .35 * sin(uTime * 24.));`,
      },
    },
  });
}

function mark(r: number, long: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uHinge: { value: new THREE.Vector2(r, long) },
      uFill: { value: 0 },
      uLock: { value: 0 },
      uTime: TIME,
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
attribute float aWide;
uniform vec2 uHinge;
varying vec2 vOn;
void main() {
  vOn = position.xy;
  float out_ = uHinge.x + position.x * uHinge.y;
  float angle = position.y * aWide;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(cos(angle) * out_, 0., sin(angle) * out_, 1.);
}`,
    fragmentShader: `
varying vec2 vOn;
uniform float uFill, uLock, uTime;
void main() {
  float rim = max(smoothstep(.84, .9, abs(vOn.y)), smoothstep(.9, .94, vOn.x));
  float outer = max(smoothstep(.94, .97, abs(vOn.y)), smoothstep(.965, .985, vOn.x));
  // It fills from the hinge to the tip. When it is full, it falls.
  float filled = 1. - smoothstep(uFill - .02, uFill, vOn.x);
  vec3 warm = mix(vec3(1., .46, .1), vec3(1., .26, .06), uLock);
  float alpha = max(max(filled * mix(.6, .84, uLock), rim * .95), .2);
  vec3 color = mix(warm, vec3(1., .86, .6), rim * filled * .4);
  gl_FragColor = vec4(mix(color, vec3(.2, .06, .1), outer * .75), alpha);
  #include <colorspace_fragment>
}`,
  });
}
