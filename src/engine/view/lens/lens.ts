// The final lens: gentle bloom round bright things, soft depth at the far edge, clean grade, no heavy vignette.
import * as THREE from 'three';
import { FILM, TIME } from '../materials.ts';
import { CardClock } from './card.ts';
import { AdaptiveQuality } from './quality.ts';

const SCREEN_VERTEX = /* glsl */ `
varying vec2 vScreen;
void main() {
  vScreen = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

/** Pulls only pixels brighter than porcelain white into the bloom buffer with a soft knee. */
const BLOOM_EXTRACT_FRAGMENT = /* glsl */ `
varying vec2 vScreen;
uniform sampler2D tFilm;
uniform vec2 uPixel;
uniform float uThreshold;
uniform float uKnee;

void main() {
  // One pixel here is four by four of the film. Each look lies between four of them, so none is left out or flickers.
  vec4 side = vec4(uPixel, -uPixel);
  vec3 c = 0.25 * (
    texture2D(tFilm, vScreen + side.xy).rgb + texture2D(tFilm, vScreen + side.zw).rgb
    + texture2D(tFilm, vScreen + side.xw).rgb + texture2D(tFilm, vScreen + side.zy).rgb);
  float peak = max(c.r, max(c.g, c.b));
  float soft = clamp(peak - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / (4.0 * uKnee + 1e-4);
  float weight = max(soft, peak - uThreshold) / max(peak, 1e-4);
  gl_FragColor = vec4(c * clamp(weight, 0.0, 2.5), 1.0);
}`;

/** Separable 9-tap Gaussian blur for a smooth, halo-free glow. */
const BLUR_FRAGMENT = /* glsl */ `
varying vec2 vScreen;
uniform sampler2D tSource;
uniform vec2 uStep;

void main() {
  vec3 sum = texture2D(tSource, vScreen).rgb * 0.227027;
  sum += (texture2D(tSource, vScreen + uStep * 1.384615).rgb + texture2D(tSource, vScreen - uStep * 1.384615).rgb) * 0.316216;
  sum += (texture2D(tSource, vScreen + uStep * 3.230769).rgb + texture2D(tSource, vScreen - uStep * 3.230769).rgb) * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}`;

/** Final print: soft far-edge depth, gentle bloom, subtle warm-sun/cool-lilac grade, fine grain, no heavy vignette. */
const PRINT_FRAGMENT = /* glsl */ `
varying vec2 vScreen;
uniform sampler2D tFilm;
uniform sampler2D tBloom;
uniform vec2 uPixel;
uniform float uBloomStrength;
uniform float uDepth;
uniform float uTime;
uniform float uSmooth;

/** Between bright and dark there is no end to it here. Squeezed together, edges are what the eye takes for one. */
vec3 squeezed(vec2 at) {
  vec3 c = textureLod(tFilm, at, 0.0).rgb;
  return c / (1.0 + max(c.r, max(c.g, c.b)));
}
float greyOf(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

/** The plainer pictures have no smooth edges from the card. This finds the stairs and blurs them along the edge only. */
vec3 smoothAt(vec2 at) {
  vec3 here = squeezed(at);
  float middle = greyOf(here);
  float nw = greyOf(squeezed(at + uPixel * vec2(-1.0, -1.0)));
  float ne = greyOf(squeezed(at + uPixel * vec2(1.0, -1.0)));
  float sw = greyOf(squeezed(at + uPixel * vec2(-1.0, 1.0)));
  float se = greyOf(squeezed(at + uPixel));
  float least = min(middle, min(min(nw, ne), min(sw, se)));
  float most = max(middle, max(max(nw, ne), max(sw, se)));
  if (most - least > max(0.02, most * 0.09)) {
    vec2 way = vec2(sw + se - nw - ne, nw + sw - ne - se);
    float less = max((nw + ne + sw + se) * 0.03125, 0.0078125);
    way = clamp(way / (min(abs(way.x), abs(way.y)) + less), -8.0, 8.0) * uPixel;
    vec3 near = 0.5 * (squeezed(at - way / 6.0) + squeezed(at + way / 6.0));
    vec3 wide = near * 0.5 + 0.25 * (squeezed(at - way * 0.5) + squeezed(at + way * 0.5));
    float grey = greyOf(wide);
    here = grey < least || grey > most ? near : wide;
  }
  return here / max(1e-3, 1.0 - max(here.r, max(here.g, here.b)));
}

vec3 filmAt(vec2 at, float blur) {
  if (blur < 0.01) return uSmooth > 0.5 ? smoothAt(at) : textureLod(tFilm, at, 0.0).rgb;
  float level = blur * 1.15;
  // Never more than two pixels wide, which needs no smaller copies of the film.
  vec2 ring = uPixel * exp2(level) * 0.65 * (1.0 + 0.5 * level);
  return (
    textureLod(tFilm, at, 0.0).rgb * 2.0
    + textureLod(tFilm, at + ring * vec2(1.0, 0.4), 0.0).rgb
    + textureLod(tFilm, at + ring * vec2(-0.4, 1.0), 0.0).rgb
    + textureLod(tFilm, at + ring * vec2(-1.0, -0.4), 0.0).rgb
    + textureLod(tFilm, at + ring * vec2(0.4, -1.0), 0.0).rgb
  ) / 6.0;
}

void main() {
  // Subtle depth softness only at the very far horizon and a whisper at the bottom edge.
  float farEdge = smoothstep(0.88, 1.05, vScreen.y);
  float nearEdge = smoothstep(0.04, -0.04, vScreen.y) * 0.35;
  vec3 color = filmAt(vScreen, (farEdge + nearEdge) * uDepth);

  if (uBloomStrength > 0.0) {
    color += texture2D(tBloom, vScreen).rgb * uBloomStrength;
  }

  // Clean porcelain grade: keep all five hues distinct and true without washing shadows or highlights.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, 1.08);

  gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor.rgb += grain * 0.005;
}`;

const MANY_PIXELS = 3.2e6;

function makeQuad(material: THREE.ShaderMaterial): { scene: THREE.Scene; camera: THREE.OrthographicCamera } {
  const scene = new THREE.Scene();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  material.addEventListener('dispose', () => geometry.dispose());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
}

export class FinalLens {
  readonly quality: AdaptiveQuality;
  private readonly renderer: THREE.WebGLRenderer;
  private film?: THREE.WebGLRenderTarget;
  private bloomA?: THREE.WebGLRenderTarget;
  private bloomB?: THREE.WebGLRenderTarget;
  private readonly extractMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly printMat: THREE.ShaderMaterial;
  private readonly extractQuad: { scene: THREE.Scene; camera: THREE.OrthographicCamera };
  private readonly blurQuad: { scene: THREE.Scene; camera: THREE.OrthographicCamera };
  private readonly printQuad: { scene: THREE.Scene; camera: THREE.OrthographicCamera };
  private width = 0;
  private height = 0;
  private lastDrawMs = 0;
  private lastStep = -1;
  private readonly card: CardClock;

  constructor(renderer: THREE.WebGLRenderer, quality = new AdaptiveQuality()) {
    this.renderer = renderer;
    this.quality = quality;
    this.card = new CardClock(renderer.getContext() as WebGL2RenderingContext);
    // Count scene + lens passes together in renderer.info so draw call stats stay accurate.
    renderer.info.autoReset = false;

    this.extractMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFilm: { value: null },
        uPixel: { value: new THREE.Vector2() },
        uThreshold: { value: 1.32 },
        uKnee: { value: 0.28 },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: BLOOM_EXTRACT_FRAGMENT,
    });
    this.blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tSource: { value: null },
        uStep: { value: new THREE.Vector2() },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
    });
    this.printMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFilm: { value: null },
        tBloom: { value: null },
        uPixel: { value: new THREE.Vector2() },
        uBloomStrength: { value: 0.34 },
        uDepth: { value: 1 },
        uTime: TIME,
        uSmooth: { value: 0 },
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: PRINT_FRAGMENT,
    });

    this.extractQuad = makeQuad(this.extractMat);
    this.blurQuad = makeQuad(this.blurMat);
    this.printQuad = makeQuad(this.printMat);
  }

  /** The film may have fewer pixels than the screen. The screen always keeps all of its own, so that nothing blinks when
   * the film changes, and no shader has to be made again for it. */
  resize(): void {
    const { renderer, quality } = this;
    const { settings } = quality;
    const share = Math.min(1, settings.ratio / renderer.getPixelRatio());
    const width = Math.max(1, Math.round(renderer.domElement.width * share));
    const height = Math.max(1, Math.round(renderer.domElement.height * share));
    if (width === this.width && height === this.height && this.lastStep === quality.step) return;

    this.disposeTargets();
    this.width = width;
    this.height = height;
    this.lastStep = quality.step;
    FILM.value = share;

    const samples = width * height > MANY_PIXELS ? Math.min(2, settings.samples) : settings.samples;
    this.film = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples,
      // Nobody reads the depth afterwards: without this it was gathered from all its samples in every frame.
      resolveDepthBuffer: false,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.printMat.uniforms.tFilm!.value = this.film.texture;
    this.printMat.uniforms.uSmooth!.value = samples ? 0 : 1;
    this.printMat.uniforms.uDepth!.value = settings.useDepth ? 1 : 0;
    (this.printMat.uniforms.uPixel!.value as THREE.Vector2).set(1 / width, 1 / height);

    if (settings.useBloom) {
      const bw = Math.max(1, Math.floor(width / 4));
      const bh = Math.max(1, Math.floor(height / 4));
      const opts: THREE.RenderTargetOptions = {
        type: THREE.HalfFloatType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      this.bloomA = new THREE.WebGLRenderTarget(bw, bh, opts);
      this.bloomB = new THREE.WebGLRenderTarget(bw, bh, opts);
      this.extractMat.uniforms.tFilm!.value = this.film.texture;
      (this.extractMat.uniforms.uPixel!.value as THREE.Vector2).set(1 / width, 1 / height);
      this.printMat.uniforms.tBloom!.value = this.bloomA.texture;
      this.printMat.uniforms.uBloomStrength!.value = 0.34;
    } else {
      this.printMat.uniforms.uBloomStrength!.value = 0;
    }
  }

  /** Whoever makes shaders ready beforehand has to make them for this. */
  aim(): void {
    this.resize();
    this.renderer.setRenderTarget(this.film!);
  }

  /** Renders the scene through the final lens, and steps the picture down or up if the machine asks for it. */
  draw(scene: THREE.Scene, camera: THREE.Camera): void {
    const now = performance.now();
    const elapsed = (now - this.lastDrawMs) / 1000;
    const card = this.card.read();
    if (this.lastDrawMs > 0 && elapsed < 0.25) this.quality.watch(elapsed, card);
    this.lastDrawMs = now;
    if (this.lastStep !== this.quality.step) this.applyShadowBudget(scene);
    this.resize();

    const { renderer } = this;
    renderer.info.reset();
    this.card.begin();

    renderer.setRenderTarget(this.film!);
    renderer.render(scene, camera);

    if (this.bloomA && this.bloomB) {
      const bw = this.bloomA.width;
      const bh = this.bloomA.height;
      renderer.setRenderTarget(this.bloomA);
      renderer.render(this.extractQuad.scene, this.extractQuad.camera);

      // Horizontal blur: bloomA -> bloomB
      this.blurMat.uniforms.tSource!.value = this.bloomA.texture;
      (this.blurMat.uniforms.uStep!.value as THREE.Vector2).set(1 / bw, 0);
      renderer.setRenderTarget(this.bloomB);
      renderer.render(this.blurQuad.scene, this.blurQuad.camera);

      // Vertical blur: bloomB -> bloomA
      this.blurMat.uniforms.tSource!.value = this.bloomB.texture;
      (this.blurMat.uniforms.uStep!.value as THREE.Vector2).set(0, 1 / bh);
      renderer.setRenderTarget(this.bloomA);
      renderer.render(this.blurQuad.scene, this.blurQuad.camera);
    }

    renderer.setRenderTarget(null);
    renderer.render(this.printQuad.scene, this.printQuad.camera);
    this.card.end();
  }

  private applyShadowBudget(scene: THREE.Scene): void {
    const size = this.quality.settings.shadowSize;
    scene.traverse((obj) => {
      if (obj instanceof THREE.DirectionalLight && obj.castShadow && obj.shadow.mapSize.x !== size) {
        obj.shadow.mapSize.set(size, size);
        obj.shadow.map?.dispose();
        obj.shadow.map = null;
      }
    });
  }

  private disposeTargets(): void {
    this.film?.dispose();
    this.bloomA?.dispose();
    this.bloomB?.dispose();
    this.film = this.bloomA = this.bloomB = undefined;
  }

  dispose(): void {
    this.disposeTargets();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.printMat.dispose();
  }
}
