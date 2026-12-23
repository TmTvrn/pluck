// Where everything stands: the renderer, the lens, the light and the air. Everything else adds itself to `scene`.
import * as THREE from 'three';
import type { Camera, World } from '../../model/index.ts';
import { LIGHT_UNIFORMS, bakeStudio } from '../materials/index.ts';
import { AdaptiveQuality } from './adaptive-quality.ts';
import { FinalLens } from './final-lens.ts';
import { KEY_DIRECTION, KeyLight } from './key-light.ts';
import { LandLight } from './land-light.ts';
import { buildSkyDome } from './sky-dome.ts';

/** The camera thrown about by a blow, in ground units; `punch` moves it closer by that share of its distance. */
export interface Shake {
  x: number;
  y: number;
  punch: number;
}

export class Stage {
  readonly scene = new THREE.Scene();
  readonly lens = new THREE.PerspectiveCamera(30, 1, 40, 14000);
  readonly renderer: THREE.WebGLRenderer;
  private readonly fog = new THREE.Fog('#000', 1, 2);
  private readonly landLight = new LandLight();
  private readonly keyLight: KeyLight;
  private readonly skyLight = new THREE.HemisphereLight('#fff', '#fff', 0.75);
  private readonly finalLens: FinalLens;
  private readonly adaptive = new AdaptiveQuality();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = makeRenderer(canvas);
    this.scene.environment = bakeStudio(this.renderer);
    this.scene.fog = this.fog;
    this.keyLight = new KeyLight(this.scene);
    const { fog: haze, sky, horizon } = this.landLight.colors;
    this.scene.add(this.skyLight, buildSkyDome({ haze, sky, horizon }));
    this.finalLens = new FinalLens(haze);
  }

  get aspect(): number {
    return innerWidth / Math.max(1, innerHeight);
  }
  /** 1 on a fast machine, down to 0.5 on a slow one. */
  get quality(): number {
    return this.adaptive.level;
  }

  /** Fits the picture to the window and to what the machine can bear. */
  resize(): void {
    const { renderer, lens, quality } = this;
    const mostPixels = quality >= 1 ? 2 : 1.5;
    renderer.setPixelRatio(Math.min(mostPixels, devicePixelRatio || 1) * Math.max(0.5, quality));
    renderer.setSize(innerWidth, innerHeight, false);
    lens.aspect = this.aspect;
    lens.updateProjectionMatrix();
    this.finalLens.resize(renderer.domElement.width, renderer.domElement.height, quality > 0.7);
    this.keyLight.setSharpness(quality > 0.6 ? 2048 : 1024);
  }

  /** Places the lens and the light for a frame. */
  prepare(world: World, camera: Camera, dt: number, shake: Shake): void {
    LIGHT_UNIFORMS.uTime.value = (LIGHT_UNIFORMS.uTime.value + dt) % 3600;
    this.landLight.update(world, camera);
    this.setLight();
    const distance = camera.distance * (1 - shake.punch);
    const x = camera.x + shake.x;
    const z = camera.y + shake.y;
    this.placeLens(x, z, distance, camera);
    this.keyLight.follow(x, z, distance, camera.tilt, this.aspect);
  }

  private setLight(): void {
    const { colors, alive } = this.landLight;
    this.fog.color.copy(colors.fog);
    this.keyLight.light.color.copy(colors.key);
    this.keyLight.light.intensity = 2.75 + 0.35 * alive;
    this.skyLight.color.copy(colors.fill);
    this.skyLight.groundColor.copy(colors.bounce);
    this.skyLight.intensity = 0.7 + 0.12 * alive;
    this.scene.environmentIntensity = 0.8 + 0.12 * alive;
    LIGHT_UNIFORMS.uKeyDir.value.copy(KEY_DIRECTION);
    LIGHT_UNIFORMS.uKey.value.copy(colors.key);
    LIGHT_UNIFORMS.uFill.value.copy(colors.fill);
    LIGHT_UNIFORMS.uSky.value.copy(colors.sky).lerp(colors.fill, 0.18);
    LIGHT_UNIFORMS.uHorizon.value.copy(colors.horizon);
    LIGHT_UNIFORMS.uBounce.value.copy(colors.bounce);
  }

  private placeLens(x: number, z: number, distance: number, { turn, tilt }: Camera): void {
    this.lens.position.set(
      x + Math.sin(turn) * Math.sin(tilt) * distance,
      Math.cos(tilt) * distance,
      z + Math.cos(turn) * Math.sin(tilt) * distance,
    );
    this.lens.lookAt(x, 0, z);
    this.lens.near = Math.max(20, distance * 0.06);
    this.lens.updateProjectionMatrix();
    this.fog.near = distance * 1.18;
    this.fog.far = distance * 2.3 + 900;
  }

  render(): void {
    this.renderer.info.reset();
    this.finalLens.render(this.renderer, this.scene, this.lens);
  }

  /** Told how long real frames take, so that a slow machine gets less to do. */
  adaptQuality(seconds: number): void {
    if (this.adaptive.watch(seconds)) this.resize();
  }
}

function makeRenderer(canvas: HTMLCanvasElement): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The two passes of a frame are counted together.
  renderer.info.autoReset = false;
  return renderer;
}
