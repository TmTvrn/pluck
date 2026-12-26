// Portraits of the charms for the pages with words: taken once, the first time a page asks for them.
import * as THREE from 'three';
import { charms } from '../../sim/index.ts';
import { studio } from '../light.ts';
import { charmToy } from './models.ts';

const SIDE = 168;
let taken: Record<string, string> | undefined;

/** For each charm, the address of its picture. Empty where the machine will not give us a second canvas. */
export function charmPictures(): Record<string, string> {
  if (taken) return taken;
  const pictures: Record<string, string> = {};
  try {
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(SIDE, SIDE, false);
    renderer.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    scene.environment = studio(renderer).texture;
    scene.environmentIntensity = 0.7;
    const sun = new THREE.DirectionalLight('#fff0d8', 2.4);
    sun.position.set(-50, 90, 80);
    scene.add(sun, new THREE.HemisphereLight('#dfe2ff', '#c8b0c8', 0.9));
    const lens = new THREE.PerspectiveCamera(24, 1, 10, 400);
    lens.position.set(18, 26, 132);
    lens.lookAt(0, 1, 0);
    for (const { id } of charms()) {
      const toy = charmToy(id);
      toy.rotation.y = -0.18;
      scene.add(toy);
      renderer.render(scene, lens);
      pictures[id] = renderer.domElement.toDataURL('image/png');
      scene.remove(toy);
    }
    renderer.dispose();
    renderer.forceContextLoss();
  } catch {
    /* Words alone will do. */
  }
  return (taken = pictures);
}
