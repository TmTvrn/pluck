// The sun, the sky and the air: low warm sun, cool lilac shade, long sculptural shadows and a pearly studio glaze.
import * as THREE from 'three';
import { clamp } from '../../math/index.ts';
import type { Look } from './materials.ts';
import { SUN_DIR, TIME } from './materials.ts';
import type { Frame, Part } from './part.ts';

const TOWARD_RIM = new THREE.Vector3(640, 260, 560).normalize();

/** Sub-parts smaller than this (eyes, gems, thin ears) never cast a readable shadow, so skip them in the shadow pass. */
const MIN_SHADOW_RADIUS = 9;

export class Light implements Part {
  /** Low and raking, so that ridges, grooves and rings cast long sculptural shadows. */
  private readonly towardSun: THREE.Vector3;
  private readonly air: readonly THREE.Color[];
  private readonly bounce: readonly THREE.Color[];
  /** Low over the hills, where the sun has just been. Seen when the camera looks level: the title and the flight. */
  private readonly horizon: THREE.Color;
  private readonly look: Look;
  private readonly sun: THREE.DirectionalLight;
  private readonly rim = new THREE.DirectionalLight('#fff2e0', 0.24);
  private readonly sky: THREE.HemisphereLight;
  private readonly scene: THREE.Scene;
  private readonly shine: THREE.WebGLRenderTarget;
  private readonly dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly checked = new WeakSet<THREE.Object3D>();
  /** What has come into the scene since the last picture, at whatever depth. */
  private readonly arrived: THREE.Object3D[] = [];
  private readonly notice = ({ child }: { child: THREE.Object3D }): void => void this.arrived.push(child);

  private readonly looking = new THREE.Vector3();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, look: Look) {
    this.scene = scene;
    this.arrived.push(scene);
    this.look = look;
    this.towardSun = new THREE.Vector3(...look.sunFrom).normalize();
    this.air = look.air.map((color) => new THREE.Color(color));
    this.bounce = look.bounce.map((color) => new THREE.Color(color));
    this.horizon = new THREE.Color(look.horizon);
    this.sun = new THREE.DirectionalLight(look.sun, look.sunStrength);
    this.sky = new THREE.HemisphereLight(look.sky, look.bounce[0], look.skyStrength);
    SUN_DIR.value.copy(this.towardSun);
    const { sun, rim } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 3.2;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 1.6;
    const box = sun.shadow.camera;
    // Covers the full ~1000-unit fight half-width with margin so side shadows never clip or pop in.
    [box.left, box.right, box.top, box.bottom, box.near, box.far] = [-1100, 1100, 920, -920, 100, 4800];

    rim.position.copy(TOWARD_RIM).multiplyScalar(1800);
    scene.add(sun, sun.target, rim, rim.target, this.sky);

    scene.background = this.air[0]!.clone();
    // Keep fog well beyond the play bowl so colours in the upper half of the screen never wash pale.
    scene.fog = new THREE.Fog(this.air[0]!, 2200, 4900);
    this.dome = skyDome(look, this.towardSun);
    scene.add(this.dome);
    this.shine = studio(renderer, look.windows);
    scene.environment = this.shine.texture;
    scene.environmentIntensity = 0.49 * (look.shine ?? 1);
  }

  /** Lets adaptive quality trade shadow map resolution on slow machines. */
  setSharpness(size: number): void {
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  dispose(): void {
    this.shine.dispose();
    this.sun.dispose();
  }

  update({ world, focus, lens }: Frame): void {
    this.pruneShadowCasters();
    const share = world.paint.share;
    // Snap the shadow target to shadow-texel steps so shadows never shimmer as the camera glides.
    const texel = 2200 / this.sun.shadow.mapSize.x;
    const tx = Math.round(focus.x / texel) * texel;
    const tz = Math.round((focus.y - 120) / texel) * texel;
    this.sun.target.position.set(tx, 0, tz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.towardSun, 2400);
    this.sun.intensity = this.look.sunStrength + share * 0.14;

    this.rim.target.position.copy(this.sun.target.position);
    this.rim.position.copy(this.sun.target.position).addScaledVector(TOWARD_RIM, 1800);

    // The air and bounce warm gently as colour returns, staying airy and never turning flat pink.
    const air = this.scene.background as THREE.Color;
    air.copy(this.air[0]!).lerp(this.air[1]!, share * 0.6);
    const fog = this.scene.fog as THREE.Fog;
    const look = lens.getWorldDirection(this.looking).y;
    const level = clamp((look + 0.62) / 0.5, 0, 1);
    fog.color.copy(air).lerp(this.horizon, 0.5 * level);
    this.dome.position.copy(lens.position);
    this.dome.visible = level > 0;
    const { uAir, uLevel } = this.dome.material.uniforms;
    uAir!.value = air;
    uLevel!.value = level;
    // Keep the ground below the flying top clear. The same far limit still
    // conceals the end of the drawn strip.
    fog.near =
      world.thrown < 0
        ? 2200
        : Math.max(
            2200,
            Math.hypot(lens.position.x - focus.x, lens.position.y, lens.position.z - focus.y) - 150,
          );
    this.sky.groundColor.copy(this.bounce[0]!).lerp(this.bounce[1]!, share * 0.55);
    this.scene.environmentIntensity = (0.49 + share * 0.06) * (this.look.shine ?? 1);
  }

  /** Strips shadow casting from glowing pieces and tiny decorative sub-parts to keep draw calls within budget. */
  private pruneShadowCasters(): void {
    for (const it of this.arrived) it.traverse((obj) => this.prune(obj));
    this.arrived.length = 0;
  }

  private prune(obj: THREE.Object3D): void {
    if (this.checked.has(obj)) return;
    this.checked.add(obj);
    obj.addEventListener('childadded', this.notice);
    if (!(obj instanceof THREE.Mesh) || !obj.castShadow) return;
    const mat = obj.material;
    if (!Array.isArray(mat) && mat.toneMapped === false) {
      obj.castShadow = false;
      return;
    }
    if (obj instanceof THREE.InstancedMesh) return;
    if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
    const radius = obj.geometry.boundingSphere?.radius ?? 0;
    if (radius > 0 && radius < MIN_SHADOW_RADIUS) obj.castShadow = false;
  }
}

/** Peach along the hills, rising through rose to a clear lilac blue, with long soft clouds lit from below. */
function skyDome(
  look: Look,
  towardSun: THREE.Vector3,
): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: TIME,
      uAir: { value: new THREE.Color() },
      uLevel: { value: 0 },
      uSun: { value: towardSun },
      uHorizon: { value: new THREE.Color(look.horizon) },
      uHigh: { value: new THREE.Color(look.high) },
      uRose: { value: new THREE.Color(look.rose) },
    },
    vertexShader: `
varying vec3 vWay;
void main() {
  vWay = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  // Behind everything there is, however near the dome itself is.
  gl_Position.z = gl_Position.w * .99999;
}`,
    fragmentShader: `
varying vec3 vWay;
uniform float uTime, uLevel;
uniform vec3 uAir, uSun, uHorizon, uHigh, uRose;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec3 way = normalize(vWay);
  float up = way.y;
  float side = atan(way.x, -way.z);
  float sun = max(0., dot(normalize(vec3(way.x, 0., way.z)), normalize(vec3(uSun.x, 0., uSun.z))));
  vec3 low = mix(uAir, uHorizon, .5 * uLevel);
  vec3 sky = mix(uHorizon, vec3(1., .80, .52), .55 * pow(sun, 3.));
  sky = mix(sky, uRose, smoothstep(.03, .17, up));
  sky = mix(sky, uHigh, smoothstep(.1, .42, up));
  // Clouds: long, flat below, bright along the lower edge.
  vec2 at = vec2(side * 5. + uTime * .006, up * 26.);
  float body = noise(at) * .6 + noise(at * vec2(2.7, 1.9) + 9.) * .28 + noise(at * vec2(6., 3.3) - 4.) * .12;
  float cloud = smoothstep(.52, .74, body) * smoothstep(.05, .12, up) * (1. - smoothstep(.3, .46, up));
  sky = mix(sky, mix(vec3(1., .86, .74), vec3(1., .96, .95), smoothstep(.5, .85, body)), cloud * .8);
  sky = mix(low, sky, smoothstep(-.02, .035, up));
  gl_FragColor = vec4(mix(uAir, sky, uLevel), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), material);
  dome.frustumCulled = false;
  // After all that is solid, so that clouds are only made where there is sky.
  dome.renderOrder = 20;
  return dome;
}

/** What shines in the glaze: a bright warm sun window, a pearly overhead ribbon, and cool lilac walls. All of it takes on
 * `tone` if there is one: by night no window is warm. */
export function studio(renderer: THREE.WebGLRenderer, tone?: string): THREE.WebGLRenderTarget {
  const room = new THREE.Scene();
  const through = (color: string): THREE.Color => {
    const light = new THREE.Color(color);
    return tone ? new THREE.Color(tone).multiplyScalar((light.r + light.g + light.b) / 3) : light;
  };
  room.background = through('#a8a5c2');
  const panel = (w: number, h: number, at: [number, number, number], color: string, bright: number): void => {
    const material = new THREE.MeshBasicMaterial({
      color: through(color).multiplyScalar(bright),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  // Low strip of sunset reflected in the floor behind the player.
  panel(8, 1.3, [-2.6, 5, -9], '#ffe3b6', 3.8);
  panel(9, 5, [-6, 7, -5], '#fff5e2', 6.4);
  panel(12, 3.5, [0, 10, 0], '#f4f6ff', 2.8);
  panel(5, 8, [8, 3, 4], '#b8c4ff', 2.0);
  panel(6, 3, [-8, 1.8, 5], '#ffe4cc', 1.4);
  const filter = new THREE.PMREMGenerator(renderer);
  const shine = filter.fromScene(room, 0.04);
  filter.dispose();
  room.traverse((it) => {
    if (!(it instanceof THREE.Mesh)) return;
    it.geometry.dispose();
    it.material.dispose();
  });
  return shine;
}
