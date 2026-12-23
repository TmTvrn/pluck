// The workbench: every material and most shapes laid out side by side. The game itself is shot through ?qa=1.
// /lookdev/index.html?d=1000&x=0&z=0 sets how far off the camera is, and what it looks at.
import * as THREE from 'three';
import { POWERS } from '../src/model/index.ts';
import type { Surface } from '../src/theme/index.ts';
import { LAND_LOOK, POWER_COLOR } from '../src/theme/index.ts';
import { arcSlab, facet, gemShape, lathe, slab, spar, tube } from '../src/view/geometry/index.ts';
import { bakeStudio, crystal, matte, steel } from '../src/view/materials/index.ts';

const GROUND = LAND_LOOK.suede;
const SWATCHES: readonly (readonly [Surface, string])[] = [
  ['rubber', '#ff6f61'],
  ['flock', '#c84f86'],
  ['ribbed', '#54b8a4'],
  ['pores', '#b8c24a'],
  ['weave', '#d08a4a'],
  ['plaster', '#efe9e0'],
  ['glaze', '#a51d2f'],
  ['hide', '#5a7bd8'],
];

const renderer = makeRenderer();
const scene = new THREE.Scene();
scene.environment = bakeStudio(renderer);
scene.background = new THREE.Color(GROUND.sky);
scene.add(makeKeyLight(), new THREE.HemisphereLight('#c9b8ff', '#ff9a6a', 0.7));

layGround();
showSurfaces();
showGems();
showLooseCrystals();
showSpars();
showSteel();
showArmour();
showTube();

renderer.render(scene, makeCamera());
(window as unknown as { ready: boolean }).ready = true;

function makeRenderer(): THREE.WebGLRenderer {
  const made = new THREE.WebGLRenderer({ antialias: true });
  made.setSize(innerWidth, innerHeight);
  made.toneMapping = THREE.NeutralToneMapping;
  made.shadowMap.enabled = true;
  made.shadowMap.type = THREE.PCFShadowMap;
  document.body.append(made.domElement);
  return made;
}

function makeCamera(): THREE.PerspectiveCamera {
  const query = new URLSearchParams(location.search);
  const distance = Number(query.get('d') ?? 1000);
  const x = Number(query.get('x') ?? 0);
  const z = Number(query.get('z') ?? 0);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 10, 5000);
  camera.position.set(x, distance * 0.76, z + distance * 0.64);
  camera.lookAt(x, 0, z);
  return camera;
}

function makeKeyLight(): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight('#fff0dc', 3);
  light.position.set(-420, 900, -260);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  const reach = { left: -500, right: 500, top: 500, bottom: -500, near: 100, far: 2200 };
  Object.assign(light.shadow.camera, reach);
  light.shadow.radius = 4;
  light.shadow.normalBias = 1.5;
  return light;
}

function add(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function layGround(): void {
  const plane = new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2);
  add(plane, matte({ color: GROUND.mid, surface: 'flock', scale: 0.12, glow: GROUND.glow }));
}

/** Each surface on a ball and on a block. */
function showSurfaces(): void {
  SWATCHES.forEach(([surface, color], i) => {
    const x = -315 + i * 90;
    add(new THREE.SphereGeometry(36, 48, 32), matte({ color, surface, scale: 0.3 }), x, 30, -190);
    add(slab(64, 26, 50, 7), matte({ color, surface, scale: 0.3 }), x, 0, -110);
  });
}

/** Each power's crystal, unlit behind and lit in front. */
function showGems(): void {
  POWERS.forEach((power, i) => {
    const color = POWER_COLOR[power];
    const x = -200 + i * 100;
    add(gemShape(power), crystal({ color, lit: 0 }), x, 16, -30);
    add(gemShape(power), crystal({ color, lit: 1 }), x, 16, 20).scale.setScalar(1.35);
  });
}

function showLooseCrystals(): void {
  const knob = facet(new THREE.IcosahedronGeometry(22, 0));
  add(knob, crystal({ color: '#ffffff', deep: '#8a90b8' }), 300, 22, 0);
  add(new THREE.OctahedronGeometry(22, 0), crystal({ color: '#ffb84a' }), 360, 22, 0);
}

/** A spiral of spars, leaning further out the further out they stand. */
function showSpars(): void {
  const honey = crystal({ color: '#ffc58a', size: 40 });
  for (let i = 0; i < 9; i++) {
    const outX = Math.cos(i * 2.4) * i;
    const outZ = Math.sin(i * 2.4) * i;
    const shape = spar(50 + ((i * 37) % 70), 9 + ((i * 5) % 11), 6, i + 1);
    add(shape, honey, -330 + outX * 3.4, 0, 60 + outZ * 3.4).rotation.set(outZ * 0.07, i, -outX * 0.07);
  }
}

/** The top's steel body in a steel ring. */
function showSteel(): void {
  const profile = [
    [0, 0],
    [20, 6],
    [28, 16],
    [14, 22],
    [6, 26],
    [5, 40],
    [0, 41],
  ];
  add(new THREE.TorusGeometry(70, 6, 16, 80).rotateX(Math.PI / 2), steel(), -180, 7, 130);
  add(lathe(profile, 3), steel(0.1), -180, 0, 130);
}

/** A stretch of a Hold's armoured ring. */
function showArmour(): void {
  const hide = matte({ color: GROUND.hold, surface: 'hide', scale: 0.3, glow: GROUND.holdGlow });
  for (let i = 0; i < 5; i++)
    add(arcSlab(120, 32, 0.24, 24, 6), hide, 60, 0, 260).rotation.y = -(i - 2) * 0.53;
}

function showTube(): void {
  const path = [
    new THREE.Vector3(220, 0, 120),
    new THREE.Vector3(260, 60, 130),
    new THREE.Vector3(320, 20, 110),
    new THREE.Vector3(360, 0, 160),
  ];
  add(tube(path, 12), matte({ color: '#d08a4a', surface: 'weave', scale: 0.5 }));
}
