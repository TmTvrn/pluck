// Still or moving, for everything rooted in the land: one set of uniforms, one bit of shader.
import * as THREE from 'three';
import { smoothstep } from '../../../math/index.ts';
import type { Land, LandId, World } from '../../model/index.ts';
import { LAND_SPECS } from '../../sim/layout/index.ts';
import { LIGHT_UNIFORMS } from '../materials/index.ts';
import { FREED, freedWaveRadius } from './freed-wave.ts';
import { LAND_AT_GLSL } from './land-borders.ts';

const COUNT = LAND_SPECS.length;
/** Stand-ins for "nothing here is awake" and "all of it is", as distances the waking front has come. */
const NOWHERE = -1e4;
const EVERYWHERE = 1e6;
/** How far your wind reaches, and how far once you are down. */
const WIND = 62;
const WIND_WHEN_DOWN = 20;

export const AWAKENING_UNIFORMS = {
  /** Per land: centre x and z, radius, and how far from its middle it has come alive. */
  uLand: { value: LAND_SPECS.map((land) => new THREE.Vector4(land.x, land.y, land.r, NOWHERE)) },
  /** Per land: 1 while the waking front is on its way, how open it is, and 1 if it has no colour while still. */
  uLandState: {
    value: LAND_SPECS.map((land) => new THREE.Vector3(0, 1, land.id === 'plaster' ? 1 : 0)),
  },
  /** Where you are (x, z), and how far your wind reaches. */
  uTopWind: { value: new THREE.Vector3(0, 0, 60) },
  uTime: LIGHT_UNIFORMS.uTime,
};

export const AWAKENING_GLSL = /* glsl */ `
uniform vec4 uLand[${COUNT}];
uniform vec3 uLandState[${COUNT}];
uniform vec3 uTopWind;
uniform float uTime;
${LAND_AT_GLSL}

/* How awake a point is. x: alive, 0..1. y: the waking front passing over it, 0..1. */
vec2 awakeAt(vec2 at, int land) {
  float away = distance(at, uLand[land].xy), front = uLand[land].w;
  float fromFront = (away - front + 40.) / 170.;
  return vec2(
    1. - smoothstep(front - 170., front + 50., away),
    exp(-fromFront * fromFront) * uLandState[land].x
  );
}

/* Still things are a little grey and dim; in the last land they have no colour at all. */
vec3 awakeColor(vec3 color, int land, vec2 awake) {
  float grey = dot(color, vec3(.3, .55, .15));
  vec3 faded = mix(vec3(grey) * vec3(.98, .96, 1.04), color, .5) * .82;
  vec3 colorless = mix(vec3(.36, .355, .39), vec3(.66, .64, .62), smoothstep(.0, .45, grey));
  vec3 still = mix(faded, colorless, uLandState[land].z) * mix(.82, 1., uLandState[land].y);
  vec3 alive = max(vec3(0.), mix(vec3(grey), color, 1.05)) * 1.02;
  return mix(still, alive, awake.x) * (1. + awake.y * .5) + color * awake.y * .25;
}
`;

/** Reads the world: which lands move, and how far each great wave has come. */
export function updateAwakening(world: World): void {
  const { uLand, uLandState, uTopWind } = AWAKENING_UNIFORMS;
  world.lands.forEach((land, i) => {
    const front = wakingFront(world, land);
    const isOnItsWay = front > 0 && front < EVERYWHERE;
    uLand.value[i]!.set(land.x, land.y, land.r, front);
    uLandState.value[i]!.x = isOnItsWay ? 1 : 0;
    uLandState.value[i]!.y = land.open;
  });
  const { x, y, mode } = world.top;
  uTopWind.value.set(x, y, mode === 'down' ? WIND_WHEN_DOWN : WIND);
}

/** How far from its middle a land has come alive. */
function wakingFront(world: World, land: Land): number {
  const freedAt = freedAtIn(world, land.id);
  if (freedAt !== undefined) {
    const radius = freedWaveRadius(world.time - freedAt, land.id === 'plaster');
    if (radius >= FREED.reach - 10) return EVERYWHERE;
    return radius > 0 ? radius : NOWHERE;
  }
  if (land.moving > 0.995) return EVERYWHERE;
  return land.moving > 0.002 ? land.moving * land.r * 2 : NOWHERE;
}

function freedAtIn(world: World, land: LandId): number | undefined {
  for (const hold of world.holds) if (hold.land === land && hold.freedAt !== undefined) return hold.freedAt;
  return undefined;
}

/** How alive a point of a land is, 0..1: awakeAt(...).x, on this side of the fence. */
export function aliveAt(x: number, y: number, land: number): number {
  const { x: centreX, y: centreY, w: front } = AWAKENING_UNIFORMS.uLand.value[land]!;
  return smoothstep((front + 50 - Math.hypot(x - centreX, y - centreY)) / 220);
}
