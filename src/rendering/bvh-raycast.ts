/**
 * `three-mesh-bvh` Raycasting & Spatial Query Acceleration Helper.
 *
 * Patches Three.js BufferGeometry & Mesh prototypes once safely and provides
 * lifecycle-managed BVH construction/disposal for dense procedural botanical meshes.
 */

import * as THREE from 'three';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
} from 'three-mesh-bvh';

let bvhPatched = false;

/** Installs `three-mesh-bvh` raycast acceleration on Three.js prototypes (idempotent). */
export function installBvhAcceleration(): void {
  if (bvhPatched) return;
  THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
  THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
  THREE.Mesh.prototype.raycast = acceleratedRaycast;
  bvhPatched = true;
}

function getTriangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) return Math.floor(index.count / 3);
  const pos = geometry.getAttribute('position');
  return pos ? Math.floor(pos.count / 3) : 0;
}

/** Builds a MeshBVH bounds tree on `geometry` when triangle count meets `minTriangles`. */
export function ensureGeometryBvh(
  geometry: THREE.BufferGeometry,
  minTriangles = 1_500,
): boolean {
  installBvhAcceleration();
  if (geometry.boundsTree) return true;
  if (getTriangleCount(geometry) < minTriangles) return false;
  if (!geometry.getAttribute('position')) return false;
  geometry.computeBoundsTree();
  return Boolean(geometry.boundsTree);
}

/** Builds BVH trees across all qualifying meshes inside an `Object3D` hierarchy. */
export function buildGroupBvh(root: THREE.Object3D, minTriangles = 1_500): number {
  installBvhAcceleration();
  let builtCount = 0;
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
      if (ensureGeometryBvh(obj.geometry, minTriangles)) {
        builtCount += 1;
      }
    }
  });
  return builtCount;
}

/** Disposes any allocated `boundsTree` instances inside an `Object3D` hierarchy to avoid memory leaks. */
export function disposeGroupBvh(root: THREE.Object3D): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
      if (obj.geometry.boundsTree && typeof obj.geometry.disposeBoundsTree === 'function') {
        obj.geometry.disposeBoundsTree();
      }
    }
  });
}
