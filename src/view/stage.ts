// OWNER: Maker. Renderer, light, air, lens, quality. Everything else adds itself to `scene`.
import * as THREE from 'three';
import type { Camera, GameEvent, World } from '../types.ts';
import { LOOK } from './palette.ts';
import { studio } from './materials.ts';
/** Handed to every view each frame. */
export interface Frame { w: World; cam: Camera; t: number; dt: number; calm: boolean; scene: THREE.Scene; lens: THREE.PerspectiveCamera; /** Ground height under a point. */ ground: (x: number, y: number) => number; /** Roughly what is on screen: centre and radius on the ground. */ seen: { x: number; y: number; r: number }; quality: number; }
export class Stage {
  readonly scene = new THREE.Scene(); readonly lens = new THREE.PerspectiveCamera(30, 1, 20, 9000); readonly renderer: THREE.WebGLRenderer; quality = 1;
  private key = new THREE.DirectionalLight('#fff', 3); private hemi = new THREE.HemisphereLight('#fff', '#fff', 0.7);
  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.05; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.scene.environment = studio(r); this.key.castShadow = true; this.key.shadow.mapSize.set(2048, 2048); Object.assign(this.key.shadow.camera, { left: -900, right: 900, top: 900, bottom: -900, near: 100, far: 2600 }); this.key.shadow.normalBias = 2; this.key.shadow.radius = 5; this.scene.add(this.key, this.key.target, this.hemi);
  }
  get aspect(): number { return innerWidth / Math.max(1, innerHeight); }
  resize(): void { this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1) * this.quality); this.renderer.setSize(innerWidth, innerHeight, false); this.lens.aspect = this.aspect; this.lens.updateProjectionMatrix(); }
  /** Places the lens and the light. `shake` is in ground units. */
  frame(w: World, cam: Camera, _events: readonly GameEvent[], _dt: number, shake: { x: number; y: number; punch: number }): void {
    const d = cam.distance * (1 - shake.punch); const x = cam.x + shake.x; const z = cam.y + shake.y; this.lens.position.set(x + Math.sin(cam.turn) * Math.sin(cam.tilt) * d, Math.cos(cam.tilt) * d, z + Math.cos(cam.turn) * Math.sin(cam.tilt) * d); this.lens.lookAt(x, 0, z);
    const l = LOOK[w.here]; this.scene.background = new THREE.Color(l.sky); this.scene.fog = new THREE.Fog(l.fog, d * 1.15, d * 2.4); this.key.color.set(l.key); this.hemi.color.set(l.fill); this.hemi.groundColor.set(l.glow); this.key.position.set(x - 420, 900, z - 260); this.key.target.position.set(x, 0, z);
  }
  render(): void { this.renderer.render(this.scene, this.lens); }
  /** Told how long real frames take. */
  pacing(_seconds: number): void {}
}
