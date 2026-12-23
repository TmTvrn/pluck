import type * as THREE from 'three';
import type { Bend } from '../../geometry/index.ts';
import { NORMAL_OF_FORM, moveVertices, sheet } from '../../geometry/index.ts';
import type { MatteOptions } from '../../materials/index.ts';
import type { Mood } from '../body/index.ts';
import { addFlesh } from '../body/index.ts';

const HOOD: Omit<Bend, 'uniforms'> = {
  name: 'hood',
  vertex: /* glsl */ `
uniform float uBase;
uniform float uCurl;
uniform float uFlare;
uniform float uFoot;
uniform float uRib;
uniform float uClock;
varying float vSide;
varying float vUp;
vec3 form(vec3 point) {
  float angle = point.x / uBase;
  float up = point.z;
  float curl = abs(uCurl) < .0015 ? .0015 : uCurl;
  curl *= 1. + .05 * sin(uClock * 2.1 + angle * 2.);
  float lean = uFlare - curl * up;
  float inward = (cos(lean) - cos(uFlare)) / curl;
  float height = (sin(uFlare) - sin(lean)) / curl;
  float thick = point.y + uRib * sin(angle * 11.) * smoothstep(0., 30., up);
  float radius = max(1.5, uBase + inward + thick * cos(lean));
  return vec3(-sin(angle) * radius, uFoot + height - thick * sin(lean), cos(angle) * radius);
}
${NORMAL_OF_FORM}
void bend(inout vec3 point, inout vec3 normal) {
  vSide = step(point.y, 0.);
  vUp = point.z;
  normal = normalOf(point, normal);
  point = form(point);
}
`,
  fragment: 'varying float vSide; varying float vUp; uniform vec3 uInside;',
  paint: /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, uInside, vSide);
diffuseColor.rgb *= .66 + .34 * smoothstep(-2., 18., vUp);`,
};

interface HoodShape {
  /** One leaf, or several merged. */
  leaves: THREE.BufferGeometry;
  inside: THREE.Color;
  /** Radius of the circle it stands in. */
  radius: number;
  /** Height of its foot. */
  foot: number;
  /** How deep its ribs are. */
  ribs: number;
}

/** A sheet standing in a circle that can curl in over the middle or fold back. */
export class Hood {
  private readonly curl = { value: 0 };
  private readonly flare = { value: 0.1 };

  constructor(parent: THREE.Object3D, shape: HoodShape, skin: MatteOptions, mood: Mood) {
    const uniforms = {
      uBase: { value: shape.radius },
      uCurl: this.curl,
      uFlare: this.flare,
      uFoot: { value: shape.foot },
      uRib: { value: shape.ribs },
      uClock: mood.uClock,
      uInside: { value: shape.inside },
    };
    addFlesh(parent, shape.leaves, skin, mood, { ...HOOD, uniforms });
  }

  /**
   * `curl` is how sharply it bends in, per unit of height; `flare` is how far its foot leans out, in radians.
   */
  pose(curl: number, flare: number): void {
    this.curl.value = curl;
    this.flare.value = flare;
  }
}

interface LeafSize {
  /** At the foot, along the arc. */
  width: number;
  thickness: number;
  height: number;
  /** How much narrower it is at its rounded top, 0..1. */
  taper: number;
  spansAcross: number;
  spansUp: number;
}

/** One leaf for a hood. Built flat: x is the arc from the back, z the height. */
export function leaf({
  width,
  thickness,
  height,
  taper,
  spansAcross,
  spansUp,
}: LeafSize): THREE.BufferGeometry {
  const flat = sheet(width, thickness, height, thickness * 0.48, spansAcross, spansUp).translate(
    0,
    0,
    height / 2,
  );
  return moveVertices(flat, (point) => {
    const up = point.z / height;
    const out = point.x / (width / 2);
    point.x *= 1 - taper * up * up;
    point.z *= 1 - 0.22 * out * out * (0.3 + taper);
  });
}
