// The last pass: the picture is drawn to a film, then printed with soft edges, a gentle vignette and grain.
import * as THREE from 'three';
import { LIGHT_UNIFORMS } from '../materials/index.ts';

const VERTEX = /* glsl */ `
varying vec2 vScreen;
void main() {
  vScreen = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

const FRAGMENT = /* glsl */ `
varying vec2 vScreen;
uniform sampler2D tFilm;
uniform vec2 uPixel;
uniform vec3 uHaze;
uniform float uTime;

/* The film through a lens this much out of focus, 0..1: a small ring of samples from its blurred copies. */
vec3 filmAt(vec2 at, float blur) {
  if (blur < .01) return textureLod(tFilm, at, 0.).rgb;
  float level = blur * 1.9;
  vec2 ring = uPixel * exp2(level) * .75;
  return (
    textureLod(tFilm, at, level).rgb * 2.
    + textureLod(tFilm, at + ring * vec2(1., .4), level).rgb
    + textureLod(tFilm, at + ring * vec2(-.4, 1.), level).rgb
    + textureLod(tFilm, at + ring * vec2(-1., -.4), level).rgb
    + textureLod(tFilm, at + ring * vec2(.4, -1.), level).rgb
  ) / 6.;
}

void main() {
  float nearTop = smoothstep(.84, 1.06, vScreen.y), nearBottom = smoothstep(.09, -.05, vScreen.y);
  vec3 color = filmAt(vScreen, nearTop + nearBottom * .8);

  vec2 fromMiddle = vScreen - .5;
  float away = dot(fromMiddle, fromMiddle);
  color *= 1. - smoothstep(.16, .62, away) * .42;
  color = mix(color, uHaze * .6, smoothstep(.3, .8, away) * .2);

  gl_FragColor = vec4(color, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
  gl_FragColor.rgb += grain * .011;
}`;

/** Above this many pixels, fewer samples smooth each edge. */
const MANY_PIXELS = 3.2e6;

export class FinalLens {
  private film?: THREE.WebGLRenderTarget;
  private readonly print: THREE.ShaderMaterial;
  /** One triangle that covers the screen. */
  private readonly screen = new THREE.Scene();
  private readonly screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(haze: THREE.Color) {
    this.print = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFilm: { value: null },
        uPixel: { value: new THREE.Vector2() },
        uHaze: { value: haze },
        uTime: LIGHT_UNIFORMS.uTime,
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    const triangle = new THREE.BufferGeometry();
    const corners = [-1, -1, 0, 3, -1, 0, -1, 3, 0];
    triangle.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    const mesh = new THREE.Mesh(triangle, this.print);
    mesh.frustumCulled = false;
    this.screen.add(mesh);
  }

  /** Loads film the size of the picture, or none on machines that cannot afford this pass. */
  resize(width: number, height: number, isEnabled: boolean): void {
    this.film?.dispose();
    this.film = undefined;
    if (!isEnabled) return;
    this.film = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: width * height > MANY_PIXELS ? 2 : 4,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.print.uniforms.tFilm!.value = this.film.texture;
    (this.print.uniforms.uPixel!.value as THREE.Vector2).set(1 / width, 1 / height);
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    if (!this.film) {
      renderer.render(scene, camera);
      return;
    }
    renderer.setRenderTarget(this.film);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.screen, this.screenCamera);
  }
}
