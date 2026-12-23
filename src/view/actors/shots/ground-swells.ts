import * as THREE from 'three';
import type { Shot } from '../../../model/index.ts';
import { glassPulse } from '../../crystals/index.ts';
import type { Bend } from '../../geometry/index.ts';
import { InstancedDraw, bendMaterial, bentShadow, ringStrip } from '../../geometry/index.ts';

const CAPACITY = 12;
/** A swell rises over this distance at its start and sinks over it at its end. */
const FADING = 60;

/** aSwell: radius, strength. aGaps: the angle and half-angle of two gaps each. No half-angle, no gap. */
const SWELL: Bend = {
  name: 'swell',
  uniforms: { uBeat: glassPulse },
  vertex: /* glsl */ `
attribute vec2 aSwell;
attribute vec4 aGapsA;
attribute vec4 aGapsB;
varying float vCrest;
varying float vStrength;
/* 0 inside a gap, 1 well outside it. */
float outside(float angle, vec2 gap) {
  if (gap.y <= 0.) return 1.;
  float past = abs(mod(angle - gap.x + 3.14159265, 6.2831853) - 3.14159265) - gap.y;
  return smoothstep(0., 1., clamp(past * aSwell.x / 17., 0., 1.));
}
vec3 form(vec3 point) {
  float angle = point.x, across = point.z;
  float strength = min(
    min(outside(angle, aGapsA.xy), outside(angle, aGapsA.zw)),
    min(outside(angle, aGapsB.xy), outside(angle, aGapsB.zw))
  );
  strength *= aSwell.y;
  float crown = max(0., 1. - across * across);
  float width = mix(3., 17., strength);
  float height = pow(crown, .8) * 24. * sqrt(strength) * strength - 3.;
  float radius = aSwell.x + across * width - crown * 5.;
  vStrength = strength;
  return vec3(sin(angle) * radius, height, -cos(angle) * radius);
}
void bend(inout vec3 point, inout vec3 normal) {
  vec3 onStrip = point;
  vCrest = 1. - abs(onStrip.z);
  point = form(onStrip);
  vec3 along = form(onStrip + vec3(.01, 0., 0.)) - point;
  vec3 inward = form(onStrip + vec3(0., 0., .04)) - point;
  normal = normalize(cross(along, -inward));
  if (normal.y < 0.) normal = -normal;
}
`,
  fragment: 'varying float vCrest; varying float vStrength; uniform float uBeat;',
  paint: /* glsl */ `
if (vStrength < .02) discard;
totalEmissiveRadiance += vec3(1., .05, .02) * smoothstep(.62, .95, vCrest) * (1.2 + .4 * uBeat) * vStrength;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .012, .03), smoothstep(.2, .7, vCrest));`,
};

const matrix = new THREE.Matrix4();

/** Swells running through the ground: dark rubber with a hot crest, and clean gaps to stand in. */
export class GroundSwells extends InstancedDraw {
  private readonly shape = this.addInput('aSwell', 2);
  private readonly gaps = [this.addInput('aGapsA', 4), this.addInput('aGapsB', 4)] as const;

  constructor(scene: THREE.Scene) {
    const rubber = new THREE.MeshPhysicalMaterial({
      color: '#12080f',
      roughness: 0.5,
      clearcoat: 0.5,
      side: THREE.DoubleSide,
    });
    super(scene, ringStrip(150, 10, -1), bendMaterial(rubber, SWELL), CAPACITY);
    this.mesh.customDepthMaterial = bentShadow(SWELL);
  }

  add({ x, y, r }: Shot, { gaps, max }: NonNullable<Shot['ring']>): void {
    const i = this.place(matrix.makeTranslation(x, 0, y));
    if (i < 0) return;
    this.shape.setXY(i, r, Math.max(0, Math.min(1, r / FADING, (max - r) / FADING)));
    this.gaps.forEach((pair, k) => {
      const first = gaps[k * 2];
      const second = gaps[k * 2 + 1];
      pair.setXYZW(i, first?.angle ?? 0, first?.halfAngle ?? 0, second?.angle ?? 0, second?.halfAngle ?? 0);
    });
  }
}
