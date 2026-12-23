// Renderer, light, air, lens, quality. Everything else adds itself to `scene`.
import * as THREE from 'three';
import type { Camera, GameEvent, World } from '../../model/index.ts';
import { LAND_LOOK } from '../../theme/index.ts';
import { aliveAt } from '../ground/index.ts';
import { LIGHT_UNIFORMS, bakeStudio } from '../materials/index.ts';
/** Handed to every view each frame. */
export interface Frame {
  world: World;
  camera: Camera;
  time: number;
  dt: number;
  calm: boolean;
  scene: THREE.Scene;
  lens: THREE.PerspectiveCamera;
  /** Ground height under a point. */ ground: (x: number, y: number) => number;
  /** Roughly what is on screen: centre and radius on the ground. */ visible: {
    x: number;
    y: number;
    r: number;
  };
  quality: number;
}
const HUES = ['sky', 'fog', 'horizon', 'bounce', 'key', 'fill'] as const;
type Hue = (typeof HUES)[number];
type Air = Record<Hue, THREE.Color>;
const air = (): Air => Object.fromEntries(HUES.map((h) => [h, new THREE.Color(0, 0, 0)])) as Air;
const KEY = new THREE.Vector3(-420, 900, -260).normalize();
const RIGHT = new THREE.Vector3(0, 1, 0).cross(KEY).normalize();
const UP = KEY.clone().cross(RIGHT);
const FULL = 'varying vec2 vP;void main(){vP=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export class Stage {
  readonly scene = new THREE.Scene();
  readonly lens = new THREE.PerspectiveCamera(30, 1, 40, 14000);
  readonly renderer: THREE.WebGLRenderer;
  quality = 1;
  private key = new THREE.DirectionalLight('#fff', 3);
  private hemi = new THREE.HemisphereLight('#fff', '#fff', 0.75);
  private air = air();
  private looks: { a: Air }[] = [];
  private near = new Float32Array(8);
  private fog = new THREE.Fog('#000', 1, 2);
  private dome: THREE.Mesh;
  private spot = new THREE.Vector3();
  private far = { value: new THREE.Color() };
  private high = { value: new THREE.Color() };
  private low = { value: new THREE.Color() };
  private grey = new THREE.Color();
  // The lens: everything is drawn to one target, then printed with soft edges, a gentle vignette and grain.
  private film?: THREE.WebGLRenderTarget;
  private print: THREE.ShaderMaterial;
  private sheet = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private settled = 0;
  private slow = 0.016;
  private late = false;
  constructor(canvas: HTMLCanvasElement) {
    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    }));
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.info.autoReset = false;
    const scene = this.scene;
    scene.environment = bakeStudio(renderer);
    scene.fog = this.fog;
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 3.2;
    this.key.shadow.intensity = 0.86;
    scene.add(this.key, this.key.target, this.hemi);
    // Beyond the land: soft bodies rising out of the haze, lit from behind, one behind another.
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 24),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uFar: this.far, uHigh: this.high, uLow: this.low, uTime: LIGHT_UNIFORMS.uTime },
        vertexShader:
          'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}',
        fragmentShader: /* glsl */ `
varying vec3 vD;uniform vec3 uFar;uniform vec3 uHigh;uniform vec3 uLow;uniform float uTime;
float body(float a,float k,float s){float q=0.;for(int i=0;i<3;i++){float f=k*float(i+1);q+=pow(abs(sin(a*f+s*float(i+2))),1.6)/float(i+1);}return q*.55;}
void main(){vec3 d=normalize(vD);float a=atan(d.x,-d.z);float y=d.y;vec3 c=mix(uLow,uHigh,smoothstep(.02,.55,y));c+=uLow*.35*exp(-y*y*60.);
for(int i=0;i<4;i++){float k=float(i);float h=.17-.042*k+body(a,3.+k*2.,k*1.7+uTime*.004*(k+1.))*(.055+.012*k);float e=fwidth(y)*1.2;float in_=smoothstep(h+e,h-e,y);vec3 b=mix(uHigh,uFar,.35+.2*k);b+=uLow*(.32*smoothstep(h-.035,h,y)+.05);c=mix(c,b,in_);}
c=mix(c,uFar,smoothstep(.03,-.03,y));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
      }),
    );
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -10;
    scene.add(this.dome);
    this.print = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tFilm: { value: null },
        uPx: { value: new THREE.Vector2() },
        uSoft: { value: 1 },
        uEdge: this.far,
        uTime: LIGHT_UNIFORMS.uTime,
      },
      vertexShader: FULL,
      fragmentShader: /* glsl */ `
varying vec2 vP;uniform sampler2D tFilm;uniform vec2 uPx;uniform float uSoft;uniform vec3 uEdge;uniform float uTime;
void main(){float top=smoothstep(.84,1.06,vP.y),low=smoothstep(.09,-.05,vP.y);float b=(top+low*.8)*uSoft;vec3 c;
if(b<.01)c=textureLod(tFilm,vP,0.).rgb;else{float l=b*1.9;vec2 o=uPx*exp2(l)*.75;c=(textureLod(tFilm,vP,l).rgb*2.+textureLod(tFilm,vP+o*vec2(1.,.4),l).rgb+textureLod(tFilm,vP+o*vec2(-.4,1.),l).rgb+textureLod(tFilm,vP+o*vec2(-1.,-.4),l).rgb+textureLod(tFilm,vP+o*vec2(.4,-1.),l).rgb)/6.;}
vec2 q=vP-.5;float v=dot(q,q);c*=1.-smoothstep(.16,.62,v)*.42;c=mix(c,uEdge*.6,smoothstep(.3,.8,v)*.2);gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.011;}`,
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const mesh = new THREE.Mesh(geometry, this.print);
    mesh.frustumCulled = false;
    this.sheet.add(mesh);
  }
  get aspect(): number {
    return innerWidth / Math.max(1, innerHeight);
  }
  resize(): void {
    const renderer = this.renderer;
    renderer.setPixelRatio(
      Math.min(this.quality >= 1 ? 2 : 1.5, devicePixelRatio || 1) * Math.max(0.5, this.quality),
    );
    renderer.setSize(innerWidth, innerHeight, false);
    this.lens.aspect = this.aspect;
    this.lens.updateProjectionMatrix();
    this.film?.dispose();
    this.film = undefined;
    if (this.quality > 0.7) {
      const w = renderer.domElement.width;
      const h = renderer.domElement.height;
      this.film = new THREE.WebGLRenderTarget(w, h, {
        type: THREE.HalfFloatType,
        samples: w * h > 3.2e6 ? 2 : 4,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
      });
      this.print.uniforms.tFilm!.value = this.film.texture;
      (this.print.uniforms.uPx!.value as THREE.Vector2).set(1 / w, 1 / h);
    }
    const size = this.quality > 0.6 ? 2048 : 1024;
    if (this.key.shadow.mapSize.x !== size) {
      this.key.shadow.mapSize.set(size, size);
      this.key.shadow.map?.dispose();
      this.key.shadow.map = null;
    }
  }
  /** Air of the place we look at: every land's, by nearness. */
  private breathe(world: World, camera: Camera): void {
    if (!this.looks.length)
      this.looks = world.lands.map((land) => ({
        a: Object.fromEntries(HUES.map((h) => [h, new THREE.Color(LAND_LOOK[land.id][h])])) as Air,
      }));
    let sum = 0;
    world.lands.forEach((land, i) => {
      sum += this.near[i] =
        1 / Math.max(120, Math.hypot(land.x - camera.x, land.y - camera.y) - land.r * 0.55) ** 4;
    });
    for (const h of HUES) this.air[h].setRGB(0, 0, 0);
    let alive = 0;
    world.lands.forEach((_land, i) => {
      const k = this.near[i]! / sum;
      if (k < 0.002) return;
      const otherLand = world.lands[i]!;
      alive +=
        k *
        aliveAt(
          otherLand.x + (camera.x - otherLand.x) * 0.5,
          otherLand.y + (camera.y - otherLand.y) * 0.5,
          i,
        );
      for (const h of HUES) {
        const c = this.looks[i]!.a[h];
        this.air[h].r += c.r * k;
        this.air[h].g += c.g * k;
        this.air[h].b += c.b * k;
      }
    });
    // Stillness: thinner colour, lower light.
    for (const h of HUES) {
      const c = this.air[h];
      const y = c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
      c.lerp(this.grey.setRGB(y, y, y * 1.06), 0.24 * (1 - alive)).multiplyScalar(0.9 + 0.1 * alive);
    }
    const a = this.air;
    this.fog.color.copy(a.fog);
    this.far.value.copy(a.fog);
    this.high.value.copy(a.sky);
    this.low.value.copy(a.horizon);
    this.key.color.copy(a.key);
    this.key.intensity = 2.75 + 0.35 * alive;
    this.hemi.color.copy(a.fill);
    this.hemi.groundColor.copy(a.bounce);
    this.hemi.intensity = 0.7 + 0.12 * alive;
    this.scene.environmentIntensity = 0.8 + 0.12 * alive;
    LIGHT_UNIFORMS.uKey.value.copy(a.key);
    LIGHT_UNIFORMS.uFill.value.copy(a.fill);
    LIGHT_UNIFORMS.uSky.value.copy(a.sky).lerp(a.fill, 0.18);
    LIGHT_UNIFORMS.uHorizon.value.copy(a.horizon);
    LIGHT_UNIFORMS.uBounce.value.copy(a.bounce);
    LIGHT_UNIFORMS.uKeyDir.value.copy(KEY);
  }
  /** Places the lens and the light. `shake` is in ground units. */
  prepare(
    world: World,
    camera: Camera,
    _events: readonly GameEvent[],
    dt: number,
    shake: { x: number; y: number; punch: number },
  ): void {
    LIGHT_UNIFORMS.uTime.value = (LIGHT_UNIFORMS.uTime.value + dt) % 3600;
    this.breathe(world, camera);
    const d = camera.distance * (1 - shake.punch);
    const x = camera.x + shake.x;
    const z = camera.y + shake.y;
    this.lens.position.set(
      x + Math.sin(camera.turn) * Math.sin(camera.tilt) * d,
      Math.cos(camera.tilt) * d,
      z + Math.cos(camera.turn) * Math.sin(camera.tilt) * d,
    );
    this.lens.lookAt(x, 0, z);
    this.lens.near = Math.max(20, d * 0.06);
    this.lens.updateProjectionMatrix();
    this.fog.near = d * 1.18;
    this.fog.far = d * 2.3 + 900;
    // The shadow box follows the view in whole texels, so edges never crawl.
    const box = Math.ceil((d * 0.66 * Math.max(0.9, Math.min(1.25, this.aspect * 0.72))) / 100) * 100;
    const s = this.key.shadow;
    if (s.camera.right !== box) {
      Object.assign(s.camera, {
        left: -box,
        right: box,
        top: box,
        bottom: -box,
        near: 50,
        far: box * 2 + 2400,
      });
      s.camera.updateProjectionMatrix();
      s.normalBias = box / 520;
    }
    const step = (2 * box) / s.mapSize.x;
    const cz = z - d * 0.09 * Math.sin(camera.tilt);
    this.spot.set(x, 0, cz);
    const u = Math.round(this.spot.dot(RIGHT) / step) * step;
    const v = Math.round(this.spot.dot(UP) / step) * step;
    const k = this.spot.dot(KEY);
    this.spot.set(0, 0, 0).addScaledVector(RIGHT, u).addScaledVector(UP, v).addScaledVector(KEY, k);
    this.key.target.position.copy(this.spot);
    this.key.position.copy(this.spot).addScaledVector(KEY, box + 1200);
  }
  render(): void {
    const renderer = this.renderer;
    renderer.info.reset();
    if (!this.film) {
      renderer.render(this.scene, this.lens);
      return;
    }
    renderer.setRenderTarget(this.film);
    renderer.render(this.scene, this.lens);
    renderer.setRenderTarget(null);
    renderer.render(this.sheet, this.flat);
  }
  /** Told how long real frames take. Lasting slowness steps the quality down, once at a time; a hitch or a hidden tab does nothing, and it never climbs back to try again. */
  adaptQuality(seconds: number): void {
    // One long frame is a hitch or a tab coming back; two running is a slow machine.
    const hitch = seconds > 0.09 && !this.late;
    this.late = seconds > 0.09;
    if (hitch) return;
    const dt = Math.min(0.5, seconds);
    this.settled += dt;
    this.slow += (dt - this.slow) * (1 - Math.exp(-dt / 0.7));
    if (this.settled < (this.slow > 0.05 ? 1.2 : 2.5) || this.slow < 0.0225 || this.quality <= 0.5) return;
    this.quality = Math.max(0.5, this.quality * (this.slow > 0.05 ? 0.62 : 0.82));
    this.settled = 0;
    this.slow = 0.016;
    this.resize();
  }
}
