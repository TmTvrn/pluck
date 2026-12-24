// The sun, the sky and the air.
import * as THREE from 'three';
import type { Frame, Part } from './part.ts';

const TOWARD_SUN = new THREE.Vector3(-520, 760, -420).normalize();

export class Light implements Part {
  private readonly sun = new THREE.DirectionalLight('#ffedd6', 2.5);
  private readonly sky = new THREE.HemisphereLight('#dcd6ff', '#ffc9bd', 0.62);
  private readonly scene: THREE.Scene;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    const { sun } = this;
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 2;
    const box = sun.shadow.camera;
    [box.left, box.right, box.top, box.bottom, box.near, box.far] = [-1150, 1150, 1000, -1000, 100, 4200];
    scene.add(sun, sun.target, this.sky);
    scene.background = new THREE.Color('#e9e2f3');
    scene.fog = new THREE.Fog('#e9e2f3', 1700, 4200);
    scene.environment = studio(renderer);
    scene.environmentIntensity = 0.42;
  }

  update({ world, focus }: Frame): void {
    this.sun.target.position.set(focus.x, 0, focus.y - 120);
    this.sun.position.copy(this.sun.target.position).addScaledVector(TOWARD_SUN, 2200);
    // The air warms as the colour comes back.
    const air = this.scene.background as THREE.Color;
    air.set('#e9e2f3').lerp(WARM, world.paint.share * 0.8);
    this.scene.fog!.color.copy(air);
  }
}
const WARM = new THREE.Color('#ffd6c9');

/** What shines in the glaze: a big soft window, a warm wall and a cool one. */
function studio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#b9b2c8');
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
  panel(8, 5, [-4, 8, -4], '#fff3e0', 6);
  panel(4, 8, [9, 3, 2], '#ffc9b8', 2);
  panel(4, 8, [-9, 2, 3], '#c3ccff', 2);
  const filter = new THREE.PMREMGenerator(renderer);
  const { texture } = filter.fromScene(room, 0.05);
  filter.dispose();
  return texture;
}
