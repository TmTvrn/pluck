// Many copies of one shape in a single draw call, written afresh every frame.
import * as THREE from 'three';

export function addInstances(
  scene: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  capacity: number,
  castShadow = false,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  hideInstances(mesh);
  scene.add(mesh);
  return mesh;
}

export function hideInstances(mesh: THREE.InstancedMesh): void {
  mesh.count = 0;
  mesh.visible = false;
}

/** Shows the first `count` instances and sends only those to the card. Colours go along only if they changed. */
export function showInstances(mesh: THREE.InstancedMesh, count: number, colorsChanged = true): void {
  mesh.count = count;
  mesh.visible = count > 0;
  if (!count) return;
  sendFirst(mesh.instanceMatrix, count);
  if (colorsChanged) sendFirst(mesh.instanceColor!, count);
}

export function sendFirst(attribute: THREE.BufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** Writes one instance's colour. True if it was another colour before. */
export function writeColor(
  mesh: THREE.InstancedMesh,
  index: number,
  r: number,
  g: number,
  b: number,
): boolean {
  const colors = mesh.instanceColor!.array;
  const at = index * 3;
  const isSame =
    colors[at] === Math.fround(r) && colors[at + 1] === Math.fround(g) && colors[at + 2] === Math.fround(b);
  if (isSame) return false;
  colors[at] = r;
  colors[at + 1] = g;
  colors[at + 2] = b;
  return true;
}
