import * as THREE from 'three';

/** Soft ambient light for matte things: the same studio as in studio.glsl.ts, blurred by three's own filter. */
export function bakeStudio(renderer: THREE.WebGLRenderer): THREE.Texture {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#2a2830');
  const hangPanel = (
    [width, height]: [number, number],
    at: [number, number, number],
    color: string,
    brightness: number,
  ): void => {
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(brightness),
        side: THREE.DoubleSide,
      }),
    );
    panel.position.set(...at);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  };
  hangPanel([9, 5], [-3, 8, -4], '#fff2dd', 7);
  hangPanel([4, 8], [9, 3, 2], '#ffd9c4', 2.4);
  hangPanel([4, 8], [-9, 2, 3], '#bcc6ff', 2.4);
  hangPanel([12, 0.6], [0, 5, 8], '#ffffff', 8);
  hangPanel([20, 20], [0, -8, 0], '#4a3b4d', 0.6);
  const filter = new THREE.PMREMGenerator(renderer);
  const texture = filter.fromScene(studio, 0.04).texture;
  filter.dispose();
  return texture;
}
