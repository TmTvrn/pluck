// Shapes and figures that many of a kind have in common: worked out once, and as few pieces as can be.
import * as THREE from 'three';

/** Pieces smaller than this cast no shadow anybody would miss. */
const LEAST_SHADOW = 6.5;

export class Stock {
  private readonly shapes = new Map<string, THREE.BufferGeometry>();

  /** The shape of that name, made when it is asked for the first time. */
  shape(name: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let shape = this.shapes.get(name);
    if (!shape) this.shapes.set(name, (shape = make()));
    return shape;
  }

  /** Makes one piece out of all that is of the same stuff and never moves on its own. `moving` is what does: whatever hangs
   * on such a part becomes one piece with it instead. Every figure called `name` has to be built the same way. */
  fuse(name: string, group: THREE.Object3D, moving: readonly THREE.Object3D[] = []): void {
    group.updateMatrixWorld(true);
    [group, ...moving].forEach((root, r) => {
      const byStuff = new Map<THREE.Material, THREE.Mesh[]>();
      const look = (it: THREE.Object3D): void => {
        for (const child of it.children) {
          if (moving.includes(child)) continue;
          if (child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh) && child.visible)
            byStuff.set(child.material, [...(byStuff.get(child.material) ?? []), child]);
          look(child);
        }
      };
      look(root);
      const back = root.matrixWorld.clone().invert();
      [...byStuff].forEach(([stuff, pieces], s) => {
        // Whatever hangs on a piece would go with it.
        const loose = pieces.filter(({ children }) => !children.length);
        if (loose.length < 2) return;
        const shape = this.shape(`${name} ${r} ${s}`, () =>
          together(
            loose.map(({ geometry, matrixWorld }) => [
              geometry,
              new THREE.Matrix4().multiplyMatrices(back, matrixWorld),
            ]),
          ),
        );
        const one = new THREE.Mesh(shape, stuff);
        one.castShadow = loose.some(({ castShadow }) => castShadow);
        one.receiveShadow = loose.some(({ receiveShadow }) => receiveShadow);
        for (const piece of loose) piece.removeFromParent();
        root.add(one);
      });
    });
    group.traverse((it) => {
      if (!(it instanceof THREE.Mesh)) return;
      if (!it.geometry.boundingSphere) it.geometry.computeBoundingSphere();
      if (it.geometry.boundingSphere!.radius * it.matrixWorld.getMaxScaleOnAxis() < LEAST_SHADOW)
        it.castShadow = false;
    });
  }
}

/** One shape out of many, each in its place. Only where they are, which way they face and their place on a picture. */
export function together(
  pieces: readonly (readonly [THREE.BufferGeometry, THREE.Matrix4])[],
): THREE.BufferGeometry {
  const total = (count: (shape: THREE.BufferGeometry) => number): number =>
    pieces.reduce((sum, [shape]) => sum + count(shape), 0);
  const cornersOf = (shape: THREE.BufferGeometry): number => shape.getAttribute('position').count;
  const all = total(cornersOf);
  const at = new Float32Array(all * 3);
  const facing = new Float32Array(all * 3);
  const uv = new Float32Array(all * 2);
  const index = new Uint32Array(total((shape) => shape.index?.count ?? cornersOf(shape)));
  const point = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  let [corner, k] = [0, 0];
  for (const [shape, matrix] of pieces) {
    const { position, normal, uv: flat } = shape.attributes;
    turn.getNormalMatrix(matrix);
    for (let i = 0; i < position!.count; i++) {
      point
        .fromBufferAttribute(position!, i)
        .applyMatrix4(matrix)
        .toArray(at, (corner + i) * 3);
      if (normal)
        point
          .fromBufferAttribute(normal, i)
          .applyNormalMatrix(turn)
          .toArray(facing, (corner + i) * 3);
      if (flat) uv.set([flat.getX(i), flat.getY(i)], (corner + i) * 2);
    }
    const isMirrored = matrix.determinant() < 0;
    const many = shape.index?.count ?? position!.count;
    for (let i = 0; i < many; i++) {
      // Seen in a mirror, a triangle goes round the other way.
      const j = isMirrored ? i - (i % 3) + (2 - (i % 3)) : i;
      index[k++] = corner + (shape.index ? shape.index.getX(j) : j);
    }
    corner += position!.count;
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(at, 3))
    .setAttribute('normal', new THREE.BufferAttribute(facing, 3))
    .setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    .setIndex(new THREE.BufferAttribute(index, 1));
}
