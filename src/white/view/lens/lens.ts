// The final lens: gentle bloom round bright things, soft depth at the far edge, clean grade, no heavy vignette.
import * as THREE from 'three';
import { TIME } from '../materials.ts';
import { AdaptiveQuality, qualityOverride } from './quality.ts';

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
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec3 c = texture2D(tFilm, vScreen).rgb;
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
uniform float uTime;

vec3 filmAt(vec2 at, float blur) {
  if (blur < 0.01) return textureLod(tFilm, at, 0.0).rgb;
  float level = blur * 1.65;
  vec2 ring = uPixel * exp2(level) * 0.72;
  return (
    textureLod(tFilm, at, level).rgb * 2.0
    + textureLod(tFilm, at + ring * vec2(1.0, 0.4), level).rgb
    + textureLod(tFilm, at + ring * vec2(-0.4, 1.0), level).rgb
    + textureLod(tFilm, at + ring * vec2(-1.0, -0.4), level).rgb
    + textureLod(tFilm, at + ring * vec2(0.4, -1.0), level).rgb
  ) / 6.0;
}

void main() {
  // Subtle depth softness at the far horizon and a whisper at the very bottom foreground.
  float farEdge = smoothstep(0.76, 1.04, vScreen.y);
  float nearEdge = smoothstep(0.06, -0.04, vScreen.y) * 0.4;
  vec3 color = filmAt(vScreen, farEdge + nearEdge);

  if (uBloomStrength > 0.0) {
    color += texture2D(tBloom, vScreen).rgb * uBloomStrength;
  }

  // Gentle porcelain grade: a touch of cool lilac in shadows, warm cream in highlights, never heavy or muddy.
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  vec3 shadowLift = mix(vec3(0.97, 0.96, 1.03), vec3(1.02, 1.0, 0.97), smoothstep(0.15, 0.95, luma));
  color *= shadowLift;
  // Mild saturation harmony so awake colours stay rich without clipping.
  color = mix(vec3(luma), color, 1.06);

  gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>

  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  gl_FragColor.rgb += grain * 0.006;
}`;

const MANY_PIXELS = 3.2e6;

function makeQuad(material: THREE.ShaderMaterial): { scene: THREE.Scene; camera: THREE.OrthographicCamera } {
  const scene = new THREE.Scene();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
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
  private lastTier = '';

  constructor(renderer: THREE.WebGLRenderer, quality = new AdaptiveQuality(qualityOverride())) {
    this.renderer = renderer;
    this.quality = quality;
    // Count scene + lens passes together in renderer.info so draw call stats stay accurate.
    renderer.info.autoReset = false;

    this.extractMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFilm: { value: null },
        uThreshold: { value: 1.06 },
        uKnee: { value: 0.36 },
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
        uTime: TIME,
      },
      vertexShader: SCREEN_VERTEX,
      fragmentShader: PRINT_FRAGMENT,
    });

    this.extractQuad = makeQuad(this.extractMat);
    this.blurQuad = makeQuad(this.blurMat);
    this.printQuad = makeQuad(this.printMat);
  }

  /** Rebuilds render targets to match the renderer backing size and current quality tier. */
  resize(): void {
    const { renderer, quality } = this;
    const { settings } = quality;
    const targetDpr = Math.min(
      settings.maxPixelRatio,
      (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1) || 1,
    );
    if (Math.abs(renderer.getPixelRatio() - targetDpr) > 0.02 && typeof innerWidth === 'number') {
      renderer.setPixelRatio(targetDpr);
      renderer.setSize(innerWidth, innerHeight, false);
    }

    const width = Math.max(1, renderer.domElement.width);
    const height = Math.max(1, renderer.domElement.height);
    if (width === this.width && height === this.height && this.lastTier === settings.tier) return;

    this.disposeTargets();
    this.width = width;
    this.height = height;
    this.lastTier = settings.tier;

    if (!settings.useLens) return;

    const samples = width * height > MANY_PIXELS ? Math.min(2, settings.samples) : settings.samples;
    this.film = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.printMat.uniforms.tFilm!.value = this.film.texture;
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
      this.printMat.uniforms.tBloom!.value = this.bloomA.texture;
      this.printMat.uniforms.uBloomStrength!.value = 0.34;
    } else {
      this.printMat.uniforms.uBloomStrength!.value = 0;
    }
  }

  /** Renders the scene through the final lens and adapts quality if the machine slows down. */
  draw(scene: THREE.Scene, camera: THREE.Camera): void {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (this.lastDrawMs > 0 && now > this.lastDrawMs) {
      const elapsed = (now - this.lastDrawMs) / 1000;
      if (elapsed < 0.25 && this.quality.watch(elapsed)) {
        this.applyShadowBudget(scene);
        this.resize();
      }
    }
    this.lastDrawMs = now;
    this.resize();

    const { renderer } = this;
    renderer.info.reset();

    if (!this.film) {
      renderer.render(scene, camera);
      return;
    }

    renderer.setRenderTarget(this.film);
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
