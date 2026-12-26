// The chimes: bars of gold on felt, with a screw at each end, like a glockenspiel laid into the floor. A bar that has been
// struck glows in its colour until its row is over. Then the whole row is dull for a moment, and then it winks at you.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp } from '../../../math/index.ts';
import { patchShader } from '../../../shaders/index.ts';
import type { Frame, Part } from '../../../engine/view/index.ts';
import { TIME, awake, broken, tintColor } from '../../../engine/view/index.ts';
import type { Box } from '../sim/index.ts';
import { CHIME } from '../sim/index.ts';

const HIGH = 13;

export class Chimes implements Part {
  private readonly box: Box;
  private readonly bars: THREE.InstancedMesh;
  private readonly state: THREE.InstancedBufferAttribute;
  private readonly glows: number[];
  private readonly at = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix4();

  constructor(scene: THREE.Scene, box: Box) {
    this.box = box;
    const all = box.rows.flatMap(({ bars }) => bars);
    this.glows = all.map(() => 0);
    const bar = new RoundedBoxGeometry(30, 11, CHIME.half * 2, 4, 5);
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(all.length * 4), 4);
    bar.setAttribute('aState', this.state);
    this.bars = new THREE.InstancedMesh(bar, barStuff(), all.length);
    const screws = new THREE.InstancedMesh(
      new THREE.SphereGeometry(5, 14, 8),
      awake('#fff1d6'),
      all.length * 2,
    );
    // One felt runner under each row, cut to its length.
    const felts = new THREE.InstancedMesh(
      new RoundedBoxGeometry(64, 5, CHIME.half * 1.25, 3, 2.4),
      broken('#b3264a'),
      all.length,
    );
    all.forEach(({ x, y, angle }, i) => {
      this.pose(i, x, y, angle, HIGH);
      this.bars.setColorAt(i, tintColor(x, y));
      for (const side of [-1, 1]) {
        const far = side * (CHIME.half - 12);
        this.at.makeTranslation(x - Math.sin(angle) * far, HIGH + 5, y + Math.cos(angle) * far);
        screws.setMatrixAt(i * 2 + (side + 1) / 2, this.at);
      }
      felts.setMatrixAt(i, this.at.makeTranslation(x, 5, y).multiply(this.turn.makeRotationY(-angle)));
    });
    this.bars.castShadow = this.bars.receiveShadow = felts.receiveShadow = true;
    for (const mesh of [this.bars, screws, felts]) mesh.frustumCulled = false;
    scene.add(felts, this.bars, screws);
  }

  private pose(i: number, x: number, y: number, angle: number, high: number): void {
    this.at.makeTranslation(x, high, y).multiply(this.turn.makeRotationY(-angle));
    this.bars.setMatrixAt(i, this.at);
  }

  update({ world, dt }: Frame): void {
    let i = 0;
    for (const row of this.box.rows) {
      const share = clamp(row.rest / (row.isLast ? CHIME.bossRest : CHIME.rest), 0, 1);
      row.bars.forEach(({ x, y, angle }, k) => {
        const since = world.time - row.struck[k]!;
        // Held as long as the row may still go on.
        const isOn = row.count > 0 && since < CHIME.between * row.bars.length;
        const wants = since < 0.09 ? 1.3 : isOn ? 0.75 : row.rest > 0 && share > 0.7 ? 0.8 : 0;
        this.glows[i]! += (wants - this.glows[i]!) * (1 - Math.exp(-(wants > this.glows[i]! ? 60 : 5) * dt));
        // It gives under you, and hums afterwards.
        const down = since < 1 ? -5 * Math.exp(-7 * since) * Math.cos(since * 42) : 0;
        this.pose(i, x, y, angle, HIGH + down);
        this.state.setXYZW(i, this.glows[i]!, share > 0 ? 1 : 0, k / row.bars.length, 0);
        i++;
      });
    }
    this.bars.instanceMatrix.needsUpdate = this.state.needsUpdate = true;
  }
}

function barStuff(): THREE.MeshPhysicalMaterial {
  const stuff = awake('#ffffff');
  stuff.metalness = 0.35;
  stuff.roughness = 0.2;
  return patchShader(stuff, {
    name: 'box-chime',
    uniforms: { uTime: TIME },
    vertex: {
      after: {
        common: 'attribute vec4 aState;\nvarying vec4 vState;\nvarying vec3 vBar;',
        begin_vertex: 'vState = aState;\nvBar = position;',
      },
    },
    fragment: {
      after: {
        common: 'uniform float uTime;\nvarying vec4 vState;\nvarying vec3 vBar;',
        color_fragment: `
  vec3 own = diffuseColor.rgb;
  vec3 gold = mix(vec3(1., .62, .16), vec3(.86, .62, .44), vState.y * .8);
  // A line of its colour across the middle, so that you know what it will sound like.
  float stripe = 1. - smoothstep(16., 18., abs(vBar.z));
  diffuseColor.rgb = mix(gold, own, max(stripe * (1. - .6 * vState.y), min(1., vState.x)));`,
        lights_fragment_end: `
  // A light runs along the row now and then: this way.
  float wink = exp(-pow((fract(uTime * .55 - vState.z * .55) - .5) * 9., 2.)) * (1. - vState.y);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * (.22 + .5 * wink + 1.3 * vState.x);`,
      },
    },
  });
}
