// What a thief shows only now and then: the way it is about to charge, and the stars round a dizzy head.
import * as THREE from 'three';

/** A fat arrow from 0 to 1 along +x, lying on the floor: orange, with a cream edge that shows on any colour. */
const markGeo = (() => {
  const arrow = (grow: number): THREE.Shape =>
    new THREE.Shape(
      [
        [0.1 - grow / 300, -13 - grow],
        [0.8 - grow / 300, -17 - grow],
        [0.8 - grow / 300, -36 - grow * 1.7],
        [1 + grow / 170, 0],
        [0.8 - grow / 300, 36 + grow * 1.7],
        [0.8 - grow / 300, 17 + grow],
        [0.1 - grow / 300, 13 + grow],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
    );
  const parts = [new THREE.ShapeGeometry(arrow(6)), new THREE.ShapeGeometry(arrow(0))].map((part) =>
    part.toNonIndexed(),
  );
  const points = parts.flatMap((part) => [...part.getAttribute('position').array]);
  const edge = parts[0]!.getAttribute('position').count;
  const colours = Array.from({ length: points.length / 3 }, (_, i) =>
    new THREE.Color(i < edge ? '#fff3dc' : '#ff6a00').toArray(),
  ).flat();
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    .setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
    .rotateX(-Math.PI / 2);
})();
const starsGeo = (() => {
  const beads = [0, 1, 2].map((i) =>
    new THREE.OctahedronGeometry(6.5).translate(
      Math.cos((i * Math.PI * 2) / 3) * 30,
      0,
      Math.sin((i * Math.PI * 2) / 3) * 30,
    ),
  );
  const all = new THREE.BufferGeometry();
  const points = beads.flatMap((bead) => [...bead.getAttribute('position').array]);
  return all.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
})();
const starsGlaze = new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false });
const markGlaze = new THREE.MeshBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.75,
  depthWrite: false,
  toneMapped: false,
});

export interface Signs {
  /** The way it is about to charge. */
  mark: THREE.Mesh;
  /** Three little stars round a dizzy head. */
  stars: THREE.Mesh;
}
export function makeSigns(): Signs {
  const mark = new THREE.Mesh(markGeo, markGlaze.clone());
  const stars = new THREE.Mesh(starsGeo, starsGlaze);
  mark.visible = stars.visible = false;
  return { mark, stars };
}
