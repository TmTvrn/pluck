import * as THREE from 'three';
import { join } from './merging.ts';

/** A tube of one radius along points, with rounded ends unless closed. */
export function tube(
  points: readonly THREE.Vector3[],
  radius: number,
  isClosed = false,
  along = points.length * 4,
  around = 10,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points as THREE.Vector3[], isClosed, 'centripetal');
  const side = new THREE.TubeGeometry(curve, along, radius, around, isClosed);
  if (isClosed) return side;
  const cap = (at: THREE.Vector3): THREE.BufferGeometry =>
    new THREE.SphereGeometry(radius, around, 8).translate(at.x, at.y, at.z);
  return join([side, cap(points[0]!), cap(points[points.length - 1]!)]);
}

/** An open tube of changing thickness: `radiusAt` takes 0..1 along it. */
export function taperedTube(
  points: readonly THREE.Vector3[],
  radiusAt: (t: number) => number,
  along: number,
  around: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points as THREE.Vector3[]);
  const geometry = new THREE.TubeGeometry(curve, along, 1, around);
  const position = geometry.attributes.position!;
  const centre = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    curve.getPointAt(i / along, centre);
    const radius = radiusAt(i / along);
    for (let j = 0; j <= around; j++) {
      const vertex = i * (around + 1) + j;
      point.fromBufferAttribute(position, vertex).sub(centre).multiplyScalar(radius).add(centre);
      position.setXYZ(vertex, point.x, point.y, point.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}
