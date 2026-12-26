// Only what can be seen is drawn, and nobody can tell: whoever owns the row finds it just as it was.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Stock } from '../../src/engine/view/index.ts';
import { Thrift } from '../../src/engine/view/thrift.ts';

const lens = (x: number, z: number): THREE.PerspectiveCamera => {
  const it = new THREE.PerspectiveCamera(30, 16 / 9, 60, 4900);
  it.position.set(x, 900, z + 900);
  it.lookAt(x, 0, z);
  it.updateMatrixWorld();
  return it;
};

/** Balls in a long row, 200 apart, each with its number for a colour. */
function row(size = 20): { scene: THREE.Scene; mesh: THREE.InstancedMesh } {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight();
  sun.position.set(-600, 900, 300);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -1100, right: 1100, top: 920, bottom: -920 });
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(size, 32, 24),
    new THREE.MeshBasicMaterial(),
    80,
  );
  mesh.castShadow = true;
  for (let i = 0; i < 80; i++) {
    mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 40) * 200, 0, 0));
    mesh.setColorAt(i, new THREE.Color(i, 0, 0));
  }
  scene.add(mesh, sun, sun.target);
  return { scene, mesh };
}
const shown = (mesh: THREE.InstancedMesh): number[] =>
  Array.from(
    { length: mesh.count },
    (_, i) => Math.round(mesh.instanceMatrix.array[i * 16 + 12]! / 200) + 40,
  );

test('what is in view is drawn with its own colour, the rest is not, and afterwards all is as before', () => {
  const { scene, mesh } = row();
  const own = mesh.instanceMatrix;
  const thrift = new Thrift(scene);
  thrift.before(lens(0, 0));
  assert.ok(mesh.count > 4 && mesh.count < 30, `${mesh.count} of 80`);
  for (let i = 38; i <= 42; i++) assert.ok(shown(mesh).includes(i));
  shown(mesh).forEach((which, i) => assert.equal(mesh.instanceColor!.getX(i), which));
  thrift.after();
  assert.equal(mesh.instanceMatrix, own);
  assert.equal(mesh.count, 80);
  assert.ok(mesh.visible && mesh.castShadow);
  thrift.before(lens(4000, 0));
  assert.ok(shown(mesh).includes(60) && !shown(mesh).includes(40));
  thrift.after();
  // Out of view altogether.
  thrift.before(lens(0, 9000));
  assert.equal(mesh.visible, false);
  thrift.after();
  assert.equal(mesh.visible, true);
});

test('on the move the rows take turns to be picked anew, and nothing in view is ever missing', () => {
  const { scene, mesh } = row();
  const rows = [mesh];
  for (let i = 0; i < 11; i++) {
    const more = mesh.clone();
    more.instanceMatrix = mesh.instanceMatrix.clone() as THREE.InstancedBufferAttribute;
    scene.add(more);
    rows.push(more);
  }
  const thrift = new Thrift(scene);
  const versions = new Array<number>(rows.length).fill(0);
  let [x, most] = [-4000, 0];
  for (let frame = 0; frame < 400; frame++) {
    // As fast as a dash at 60 pictures a second.
    x += 15;
    const camera = lens(x, 0);
    const view = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    thrift.before(camera);
    let picked = 0;
    rows.forEach((each, i) => {
      if (each.instanceMatrix.version !== versions[i]) picked++;
      versions[i] = each.instanceMatrix.version;
      const there = new Set(shown(each));
      for (let k = 0; k < 80; k++)
        if (view.intersectsSphere(new THREE.Sphere(new THREE.Vector3((k - 40) * 200, 0, 0), 20)))
          assert.ok(there.has(k), `row ${i}, number ${k}, picture ${frame}`);
    });
    if (frame) most = Math.max(most, picked);
    thrift.after();
  }
  assert.ok(most <= 6, `${most} of 12 in one picture`);
});

test('moved ones, hidden ones and a moved group are noticed at once', () => {
  const { scene, mesh } = row();
  const thrift = new Thrift(scene);
  thrift.before(lens(0, 0));
  thrift.after();
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, 40));
  mesh.setMatrixAt(40, new THREE.Matrix4().makeScale(0, 0, 0));
  mesh.instanceMatrix.needsUpdate = true;
  thrift.before(lens(0, 0));
  const middle = Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 14]!);
  assert.ok(middle.includes(40));
  assert.equal(shown(mesh).filter((which) => which === 40).length, 1);
  thrift.after();
  mesh.position.z = 9000;
  thrift.before(lens(0, 0));
  assert.equal(mesh.visible, false);
  thrift.after();
});

test('tiny things cast no shadow, and big ones do from outside the picture', () => {
  for (const [size, casts] of [
    [4, false],
    [60, true],
  ] as const) {
    const { scene, mesh } = row(size);
    const thrift = new Thrift(scene);
    thrift.before(lens(0, 0));
    assert.equal(mesh.castShadow, casts);
    thrift.after();
  }
});

test('a figure in one piece looks the same as in many, mirrored parts too', () => {
  const stuff = new THREE.MeshBasicMaterial();
  const group = new THREE.Group();
  const [a, b, arm] = [
    new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), stuff),
    new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), stuff),
    new THREE.Group(),
  ];
  a.position.x = 30;
  b.scale.y = -2;
  const hand = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), stuff);
  arm.add(hand);
  group.add(a, b, arm);
  const before = new THREE.Box3().setFromObject(group);
  new Stock().fuse('one', group, [arm]);
  assert.deepEqual(new THREE.Box3().setFromObject(group), before);
  assert.equal(group.children.length, 2);
  assert.equal(arm.children[0], hand);
  const one = group.children.find((it) => it instanceof THREE.Mesh)! as THREE.Mesh;
  const { position, normal } = one.geometry.attributes;
  const corner = (i: number, from = position!): THREE.Vector3 =>
    new THREE.Vector3().fromBufferAttribute(from, one.geometry.index!.getX(i));
  for (let i = 0; i < one.geometry.index!.count; i += 3) {
    const face = new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2)).getNormal(new THREE.Vector3());
    assert.ok(face.dot(corner(i, normal)) > 0.99, 'every face looks outwards');
  }
});
