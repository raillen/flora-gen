/**
 * O(n) 4096-bucket radix back-to-front triangle depth sorter for smooth translucent canopies.
 *
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/leafOpacity.js`),
 * implemented in strict TypeScript with zero per-frame allocations and full index preservation
 * so exporting or returning to opaque cutout mode restores the exact original mesh buffers.
 */

import * as THREE from 'three';

const RADIX_BUCKETS = 4096;

interface FoliageSortState {
  readonly originalIndices: Uint32Array | Uint16Array;
  readonly triCount: number;
  readonly centroids: Float32Array;
  readonly triKeys: Uint16Array;
  readonly counts: Uint32Array;
  readonly offsets: Uint32Array;
  readonly sortedIndices: Uint32Array | Uint16Array;
  readonly originalAlphaTest: number;
  readonly originalTransparent: boolean;
  readonly originalDepthWrite: boolean;
  readonly originalOpacity: number;
  lastCameraDir: THREE.Vector3;
}

const sortStates = new WeakMap<THREE.Mesh, FoliageSortState>();

/**
 * Pure O(n) 4096-bucket back-to-front counting/radix triangle sorter.
 * Exported directly for deterministic unit testing without a WebGL context.
 */
export function sortTrianglesByDepthRadix(
  positions: ArrayLike<number>,
  indices: ArrayLike<number>,
  viewDirection: readonly [number, number, number],
  output?: Uint32Array | Uint16Array,
): Uint32Array | Uint16Array {
  const triCount = Math.floor(indices.length / 3);
  const sorted = output ?? new Uint32Array(triCount * 3);
  if (triCount === 0) return sorted;

  const [vx, vy, vz] = viewDirection;
  const depths = new Float32Array(triCount);
  let minDepth = Infinity;
  let maxDepth = -Infinity;

  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3]! * 3;
    const i1 = indices[t * 3 + 1]! * 3;
    const i2 = indices[t * 3 + 2]! * 3;
    const cx = (positions[i0]! + positions[i1]! + positions[i2]!) / 3;
    const cy = (positions[i0 + 1]! + positions[i1 + 1]! + positions[i2 + 1]!) / 3;
    const cz = (positions[i0 + 2]! + positions[i1 + 2]! + positions[i2 + 2]!) / 3;
    const d = cx * vx + cy * vy + cz * vz;
    depths[t] = d;
    if (d < minDepth) minDepth = d;
    if (d > maxDepth) maxDepth = d;
  }

  const span = Math.max(1e-6, maxDepth - minDepth);
  const scale = (RADIX_BUCKETS - 1) / span;
  const keys = new Uint16Array(triCount);
  const counts = new Uint32Array(RADIX_BUCKETS);

  for (let t = 0; t < triCount; t++) {
    // Higher projection along viewDirection = closer to camera; paint farthest first (bucket 0).
    const bucket = Math.max(0, Math.min(RADIX_BUCKETS - 1, Math.floor((depths[t]! - minDepth) * scale)));
    keys[t] = bucket;
    counts[bucket] = counts[bucket]! + 1;
  }

  const offsets = new Uint32Array(RADIX_BUCKETS);
  let running = 0;
  for (let b = 0; b < RADIX_BUCKETS; b++) {
    offsets[b] = running;
    running += counts[b]!;
  }

  for (let t = 0; t < triCount; t++) {
    const bucket = keys[t]!;
    const dstTri = offsets[bucket]!;
    offsets[bucket] = dstTri + 1;
    const dst = dstTri * 3;
    const src = t * 3;
    sorted[dst] = indices[src]!;
    sorted[dst + 1] = indices[src + 1]!;
    sorted[dst + 2] = indices[src + 2]!;
  }

  return sorted;
}

function getOrInitSortState(mesh: THREE.Mesh): FoliageSortState | null {
  const existing = sortStates.get(mesh);
  if (existing) return existing;

  const geometry = mesh.geometry;
  const posAttr = geometry.getAttribute('position');
  const indexAttr = geometry.getIndex();
  const material = mesh.material;
  if (!posAttr || !indexAttr || !(material instanceof THREE.MeshStandardMaterial)) {
    return null;
  }

  const originalIndices =
    indexAttr.array instanceof Uint16Array
      ? new Uint16Array(indexAttr.array)
      : new Uint32Array(indexAttr.array);
  const triCount = Math.floor(originalIndices.length / 3);
  const centroids = new Float32Array(triCount * 3);

  for (let t = 0; t < triCount; t++) {
    const i0 = originalIndices[t * 3]!;
    const i1 = originalIndices[t * 3 + 1]!;
    const i2 = originalIndices[t * 3 + 2]!;
    centroids[t * 3] = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3;
    centroids[t * 3 + 1] = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3;
    centroids[t * 3 + 2] = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3;
  }

  const state: FoliageSortState = {
    originalIndices,
    triCount,
    centroids,
    triKeys: new Uint16Array(triCount),
    counts: new Uint32Array(RADIX_BUCKETS),
    offsets: new Uint32Array(RADIX_BUCKETS),
    sortedIndices:
      originalIndices instanceof Uint16Array
        ? new Uint16Array(originalIndices.length)
        : new Uint32Array(originalIndices.length),
    originalAlphaTest: material.alphaTest,
    originalTransparent: material.transparent,
    originalDepthWrite: material.depthWrite,
    originalOpacity: material.opacity,
    lastCameraDir: new THREE.Vector3(0, 0, 0),
  };
  sortStates.set(mesh, state);
  return state;
}

const tempCameraPos = new THREE.Vector3();
const tempMeshPos = new THREE.Vector3();
const tempLocalDir = new THREE.Vector3();
const tempInvQuat = new THREE.Quaternion();

function sortMeshInPlace(mesh: THREE.Mesh, state: FoliageSortState, camera: THREE.Camera): void {
  camera.getWorldPosition(tempCameraPos);
  mesh.getWorldPosition(tempMeshPos);
  tempLocalDir.subVectors(tempCameraPos, tempMeshPos).normalize();
  mesh.getWorldQuaternion(tempInvQuat).invert();
  tempLocalDir.applyQuaternion(tempInvQuat).normalize();

  // Skip re-sorting when camera angle changed by less than ~2.5 degrees.
  if (state.lastCameraDir.lengthSq() > 0.5 && state.lastCameraDir.dot(tempLocalDir) > 0.999) {
    return;
  }
  state.lastCameraDir.copy(tempLocalDir);

  const { triCount, centroids, triKeys, counts, offsets, originalIndices, sortedIndices } = state;
  const vx = tempLocalDir.x;
  const vy = tempLocalDir.y;
  const vz = tempLocalDir.z;

  let minD = Infinity;
  let maxD = -Infinity;
  for (let t = 0; t < triCount; t++) {
    const o = t * 3;
    const d = centroids[o]! * vx + centroids[o + 1]! * vy + centroids[o + 2]! * vz;
    if (d < minD) minD = d;
    if (d > maxD) maxD = d;
  }

  const scale = (RADIX_BUCKETS - 1) / Math.max(1e-6, maxD - minD);
  counts.fill(0);
  for (let t = 0; t < triCount; t++) {
    const o = t * 3;
    const d = centroids[o]! * vx + centroids[o + 1]! * vy + centroids[o + 2]! * vz;
    const bucket = Math.max(0, Math.min(RADIX_BUCKETS - 1, Math.floor((d - minD) * scale)));
    triKeys[t] = bucket;
    counts[bucket] = counts[bucket]! + 1;
  }

  let running = 0;
  for (let b = 0; b < RADIX_BUCKETS; b++) {
    offsets[b] = running;
    running += counts[b]!;
  }

  for (let t = 0; t < triCount; t++) {
    const bucket = triKeys[t]!;
    const dstTri = offsets[bucket]!;
    offsets[bucket] = dstTri + 1;
    const dst = dstTri * 3;
    const src = t * 3;
    sortedIndices[dst] = originalIndices[src]!;
    sortedIndices[dst + 1] = originalIndices[src + 1]!;
    sortedIndices[dst + 2] = originalIndices[src + 2]!;
  }

  const indexAttr = mesh.geometry.getIndex();
  if (indexAttr && indexAttr.array.length === sortedIndices.length) {
    (indexAttr.array as Uint16Array | Uint32Array).set(sortedIndices);
    indexAttr.needsUpdate = true;
  }
}

function isCanopyMesh(mesh: THREE.Mesh): boolean {
  const n = mesh.name.toLowerCase();
  return n === 'foliage' || n === 'flowers' || n === 'corollas' || n.startsWith('foliage-');
}

/**
 * Sets smooth canopy opacity `[0.2..1.0]` across all foliage/flower meshes in a tree group.
 * Values `< 0.99` switch smoothly to radix-sorted transparency; `>= 0.99` restores crisp opaque cutout.
 */
export function setCanopyOpacityOnGroup(
  group: THREE.Object3D,
  opacity: number,
  camera?: THREE.Camera,
): void {
  const clamped = Math.max(0.15, Math.min(1, opacity));
  const translucent = clamped < 0.99;

  group.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !isCanopyMesh(object)) return;
    const material = object.material;
    if (!(material instanceof THREE.MeshStandardMaterial)) return;
    const state = getOrInitSortState(object);
    if (!state) return;

    if (translucent) {
      material.transparent = true;
      material.opacity = clamped;
      material.alphaTest = Math.min(state.originalAlphaTest, 0.08);
      material.depthWrite = false;
      material.needsUpdate = true;
      object.renderOrder = 2;
      state.lastCameraDir.set(0, 0, 0);
      if (camera) {
        sortMeshInPlace(object, state, camera);
      }
    } else {
      material.transparent = state.originalTransparent;
      material.opacity = state.originalOpacity;
      material.alphaTest = state.originalAlphaTest;
      material.depthWrite = state.originalDepthWrite;
      material.needsUpdate = true;
      object.renderOrder = 0;
      const indexAttr = object.geometry.getIndex();
      if (indexAttr && indexAttr.array.length === state.originalIndices.length) {
        (indexAttr.array as Uint16Array | Uint32Array).set(state.originalIndices);
        indexAttr.needsUpdate = true;
      }
    }
  });
}

/** Re-sorts translucent canopy triangles back-to-front as the camera orbits. */
export function updateTranslucentCanopySort(group: THREE.Object3D, camera: THREE.Camera): void {
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh) || !isCanopyMesh(object)) return;
    const material = object.material;
    if (!(material instanceof THREE.MeshStandardMaterial) || !material.transparent) return;
    const state = sortStates.get(object);
    if (!state) return;
    sortMeshInPlace(object, state, camera);
  });
}
