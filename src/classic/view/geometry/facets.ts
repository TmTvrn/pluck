import * as THREE from 'three';

/** Triangles thinner than this have no facing worth drawing. */
const SMALLEST_TRIANGLE = 1e-2;
/** An edge this far from its corner is no edge at all. */
const NO_EDGE = 999;
/** The two corners an edge joins, by the corner it lies opposite. */
const EDGES = [
  [1, 2],
  [2, 0],
  [0, 1],
] as const;

interface Facet {
  corners: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  normal: THREE.Vector3;
  /** Twice its area. */
  span: number;
}

/** Flat facets with bright cut edges: gives any low geometry the aEdge input that crystal() draws. */
export function facet(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const facets = facetsOf(source.index ? source.toNonIndexed() : source);
  const neighbours = groupByEdge(facets);
  const positions = new Float32Array(facets.length * 9);
  const normals = new Float32Array(facets.length * 9);
  const edges = new Float32Array(facets.length * 12);
  facets.forEach((one, i) => {
    for (let corner = 0; corner < 3; corner++) {
      one.corners[corner]!.toArray(positions, i * 9 + corner * 3);
      one.normal.toArray(normals, i * 9 + corner * 3);
      const [from, to] = edgeOf(one, corner);
      const isFlat = neighbours
        .get(edgeName(from, to))!
        .some((other) => other !== one && other.normal.dot(one.normal) > 0.999);
      const height = one.span / from.distanceTo(to);
      for (let at = 0; at < 3; at++)
        edges[i * 12 + at * 4 + corner] = isFlat ? NO_EDGE : at === corner ? height : 0;
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aEdge', new THREE.BufferAttribute(edges, 4));
  return geometry;
}

function facetsOf(geometry: THREE.BufferGeometry): Facet[] {
  const position = geometry.attributes.position!;
  const corner = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(position, i);
  const facets: Facet[] = [];
  for (let i = 0; i < position.count; i += 3) {
    const corners: Facet['corners'] = [corner(i), corner(i + 1), corner(i + 2)];
    const [a, b, c] = corners;
    const across = b.clone().sub(a).cross(c.clone().sub(a));
    const span = across.length();
    if (span < SMALLEST_TRIANGLE) continue;
    facets.push({ corners, normal: across.normalize(), span });
  }
  return facets;
}

const edgeOf = (one: Facet, opposite: number): [THREE.Vector3, THREE.Vector3] => {
  const [from, to] = EDGES[opposite]!;
  return [one.corners[from], one.corners[to]];
};

/** Two facets share an edge if its ends are in the same places, to a fiftieth of a unit. */
function edgeName(from: THREE.Vector3, to: THREE.Vector3): string {
  const name = ({ x, y, z }: THREE.Vector3): string =>
    `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)}`;
  const a = name(from);
  const b = name(to);
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function groupByEdge(facets: readonly Facet[]): Map<string, Facet[]> {
  const groups = new Map<string, Facet[]>();
  for (const one of facets)
    for (let opposite = 0; opposite < 3; opposite++) {
      const name = edgeName(...edgeOf(one, opposite));
      const group = groups.get(name);
      if (group) group.push(one);
      else groups.set(name, [one]);
    }
  return groups;
}
