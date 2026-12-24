// The sun, the sky and the air: low warm sun, cool lilac shade, long sculptural shadows and a pearly studio glaze.
import * as THREE from 'three';
import { SUN_DIR } from './materials.ts';
import type { Frame, Part } from './part.ts';

/** Low raking sun (~25 deg elevation) so white-on-white ridges, grooves and rings cast long sculptural shadows. */
const TOWARD_SUN = new THREE.Vector3(-760, 420, -480).normalize();
const TOWARD_RIM = new THREE.Vector3(640, 260, 560).normalize();

const AIR_BLANK = new THREE.Color('#e6e4f5');
const AIR_AWAKE = new THREE.Color('#f3e7e0');
const BOUNCE_BLANK = new THREE.Color('#a6a0cc');
const BOUNCE_AWAKE = new THREE.Color('#cfc4d8');

export class Light implements Part {
  private readonly sun = new THREE.DirectionalLight('#ffebd0', 2.05);
  private readonly rim = new THREE.DirectionalLight('#cad6ff', 0.28);
  private readonly sky = new THREE.HemisphereLight('#b6b8ff', '#8e88ba', 0.48);
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    SUN_DIR.value.copy(TOWARD_SUN);
    const { sun, rim } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 3.5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 1.8;
    const box = sun.shadow.camera;
    [box.left, box.right, box.top, box.bottom, box.near, box.far] = [-1200, 1200, 1050, -1050, 100, 4800];

    rim.position.copy(TOWARD_RIM).multiplyScalar(1800);
    scene.add(sun, sun.target, rim, rim.target, this.sky);

    scene.background = AIR_BLANK.clone();
    scene.fog = new THREE.Fog(AIR_BLANK, 1650, 4000);
    scene.environment = studio(renderer);
    scene.environmentIntensity = 0.52;
  }

  /** Lets adaptive quality trade shadow map resolution on slow machines. */
  setSharpness(size: number): void {
    if (this.sun.shadow.mapSize.x === size) return;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  update({ world, focus }: Frame): void {
    const share = world.paint.share;
    this.sun.target.position.set(focus.x, 0, focus.y - 120);
    this.sun.position.copy(this.sun.target.position).addScaledVector(TOWARD_SUN, 2400);
    this.sun.intensity = 2.05 + share * 0.2;

    this.rim.target.position.copy(this.sun.target.position);
    this.rim.position.copy(this.sun.target.position).addScaledVector(TOWARD_RIM, 1800);

    // The air and bounce warm gently as colour returns, staying airy and never turning flat pink.
    const air = this.scene.background as THREE.Color;
    air.copy(AIR_BLANK).lerp(AIR_AWAKE, share * 0.65);
    this.scene.fog!.color.copy(air);
    this.sky.groundColor.copy(BOUNCE_BLANK).lerp(BOUNCE_AWAKE, share * 0.55);
    this.scene.environmentIntensity = 0.52 + share * 0.08;
  }
}

/** What shines in the glaze: a bright warm sun window, a pearly overhead ribbon, and cool lilac walls. */
function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#aba8c4');
  const panel = (w: number, h: number, at: [number, number, number], color: string, bright: number): void => {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(bright),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(9, 5, [-6, 7, -5], '#fff6e5', 7.5);
  panel(12, 3.5, [0, 10, 0], '#f4f6ff', 3.2);
  panel(5, 8, [8, 3, 4], '#b8c6ff', 2.4);
  panel(6, 3, [-8, 1.8, 5], '#ffe4cc', 1.6);
  const filter = new THREE.PMREMGenerator(renderer);
  const { texture } = filter.fromScene(room, 0.04);
  filter.dispose();
  return texture;
}
