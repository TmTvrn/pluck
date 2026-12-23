// The workbench. /lookdev.html?see=kit lays out materials and shapes; the game itself is shot through ?qa=1.
import * as THREE from 'three';
import { POWERS } from '../src/model/index.ts';
import { LAND_LOOK, POWER_COLOR } from '../src/theme/index.ts';
import { arcSlab, facet, gemShape, lathe, slab, spar, tube } from '../src/view/geometry/index.ts';
import type { Surface } from '../src/theme/index.ts';
import { crystal, matte, steel, bakeStudio } from '../src/view/materials/index.ts';
const q = new URLSearchParams(location.search);
const near = Number(q.get('d') ?? 1000);
const cx = Number(q.get('x') ?? 0);
const cz = Number(q.get('z') ?? 0);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = bakeStudio(renderer);
scene.background = new THREE.Color(LAND_LOOK.suede.sky);
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 10, 5000);
cam.position.set(cx, near * 0.76, cz + near * 0.64);
cam.lookAt(cx, 0, cz);
const key = new THREE.DirectionalLight('#fff0dc', 3);
key.position.set(-420, 900, -260);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -500, right: 500, top: 500, bottom: -500, near: 100, far: 2200 });
key.shadow.radius = 4;
key.shadow.normalBias = 1.5;
scene.add(key, new THREE.HemisphereLight('#c9b8ff', '#ff9a6a', 0.7));
const add = (
  geometry: THREE.BufferGeometry,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
};
add(
  new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2),
  matte({ color: LAND_LOOK.suede.mid, feel: 'flock', scale: 0.12, glow: LAND_LOOK.suede.glow }),
  0,
  0,
  0,
);
(['rubber', 'flock', 'ribbed', 'pores', 'weave', 'plaster', 'glaze', 'hide'] as Surface[]).forEach(
  (feel, i) => {
    const x = -315 + i * 90;
    const c = ['#ff6f61', '#c84f86', '#54b8a4', '#b8c24a', '#d08a4a', '#efe9e0', '#a51d2f', '#5a7bd8'][i]!;
    add(new THREE.SphereGeometry(36, 48, 32), matte({ color: c, feel, scale: 0.3 }), x, 30, -190);
    add(slab(64, 26, 50, 7), matte({ color: c, feel, scale: 0.3 }), x, 0, -110);
  },
);
POWERS.forEach((power, i) => {
  for (const lit of [0, 1]) {
    const mesh = add(
      gemShape(power),
      crystal({ color: POWER_COLOR[power], lit }),
      -200 + i * 100,
      16,
      -30 + lit * 50,
    );
    if (lit) mesh.scale.setScalar(1.35);
  }
});
add(facet(new THREE.IcosahedronGeometry(22, 0)), crystal({ color: '#ffffff', deep: '#8a90b8' }), 300, 22, 0);
add(new THREE.OctahedronGeometry(22, 0), crystal({ color: '#ffb84a' }), 360, 22, 0);
const honey = crystal({ color: '#ffc58a', size: 40 });
for (let i = 0; i < 9; i++) {
  const mesh = add(
    spar(50 + ((i * 37) % 70), 9 + ((i * 5) % 11), 6, i + 1),
    honey,
    -330 + Math.cos(i * 2.4) * i * 3.4,
    0,
    60 + Math.sin(i * 2.4) * i * 3.4,
  );
  mesh.rotation.set(Math.sin(i * 2.4) * i * 0.07, i, -Math.cos(i * 2.4) * i * 0.07);
}
add(new THREE.TorusGeometry(70, 6, 16, 80).rotateX(Math.PI / 2), steel(), -180, 7, 130);
add(
  lathe(
    [
      [0, 0],
      [20, 6],
      [28, 16],
      [14, 22],
      [6, 26],
      [5, 40],
      [0, 41],
    ],
    3,
  ),
  steel(0.1),
  -180,
  0,
  130,
);
for (let i = 0; i < 5; i++)
  add(
    arcSlab(120, 32, 0.24, 24, 6),
    matte({ color: LAND_LOOK.suede.hold, feel: 'hide', scale: 0.3, glow: LAND_LOOK.suede.holdGlow }),
    60,
    0,
    260,
  ).rotation.y = -(i - 2) * 0.53;
add(
  tube(
    [
      new THREE.Vector3(220, 0, 120),
      new THREE.Vector3(260, 60, 130),
      new THREE.Vector3(320, 20, 110),
      new THREE.Vector3(360, 0, 160),
    ],
    12,
  ),
  matte({ color: '#d08a4a', feel: 'weave', scale: 0.5 }),
  0,
  0,
  0,
);
renderer.render(scene, cam);
(window as unknown as { ready: boolean }).ready = true;
