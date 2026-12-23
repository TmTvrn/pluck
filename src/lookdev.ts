// OWNER: Maker. The workbench. /lookdev.html?see=kit lays out materials and shapes; the game itself is shot through ?qa=1.
import * as THREE from 'three';
import { POWERS } from './types.ts';
import { crystal, matte, steel, studio } from './view/materials.ts';
import type { Feel } from './view/materials.ts';
import { arcSlab, facet, gem, lathe, slab, spar, tube } from './view/kit/kit.ts';
import { LOOK, POWER } from './view/palette.ts';
const q = new URLSearchParams(location.search);
const near = Number(q.get('d') ?? 1000);
const cx = Number(q.get('x') ?? 0);
const cz = Number(q.get('z') ?? 0);
const r = new THREE.WebGLRenderer({ antialias: true });
r.setSize(innerWidth, innerHeight);
r.toneMapping = THREE.NeutralToneMapping;
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFShadowMap;
document.body.append(r.domElement);
const s = new THREE.Scene();
s.environment = studio(r);
s.background = new THREE.Color(LOOK.suede.sky);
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
s.add(key, new THREE.HemisphereLight('#c9b8ff', '#ff9a6a', 0.7));
const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  s.add(o);
  return o;
};
add(
  new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2),
  matte({ color: LOOK.suede.mid, feel: 'flock', scale: 0.12, glow: LOOK.suede.glow }),
  0,
  0,
  0,
);
(['rubber', 'flock', 'ribbed', 'pores', 'weave', 'plaster', 'glaze', 'hide'] as Feel[]).forEach((feel, i) => {
  const x = -315 + i * 90;
  const c = ['#ff6f61', '#c84f86', '#54b8a4', '#b8c24a', '#d08a4a', '#efe9e0', '#a51d2f', '#5a7bd8'][i]!;
  add(new THREE.SphereGeometry(36, 48, 32), matte({ color: c, feel, scale: 0.3 }), x, 30, -190);
  add(slab(64, 26, 50, 7), matte({ color: c, feel, scale: 0.3 }), x, 0, -110);
});
POWERS.forEach((p, i) => {
  for (const lit of [0, 1]) {
    const o = add(gem(p), crystal({ color: POWER[p], lit }), -200 + i * 100, 16, -30 + lit * 50);
    if (lit) o.scale.setScalar(1.35);
  }
});
add(facet(new THREE.IcosahedronGeometry(22, 0)), crystal({ color: '#ffffff', deep: '#8a90b8' }), 300, 22, 0);
add(new THREE.OctahedronGeometry(22, 0), crystal({ color: '#ffb84a' }), 360, 22, 0);
const honey = crystal({ color: '#ffc58a', size: 40 });
for (let i = 0; i < 9; i++) {
  const o = add(
    spar(50 + ((i * 37) % 70), 9 + ((i * 5) % 11), 6, i + 1),
    honey,
    -330 + Math.cos(i * 2.4) * i * 3.4,
    0,
    60 + Math.sin(i * 2.4) * i * 3.4,
  );
  o.rotation.set(Math.sin(i * 2.4) * i * 0.07, i, -Math.cos(i * 2.4) * i * 0.07);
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
    matte({ color: LOOK.suede.hold, feel: 'hide', scale: 0.3, glow: LOOK.suede.holdGlow }),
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
r.render(s, cam);
(window as unknown as { ready: boolean }).ready = true;
