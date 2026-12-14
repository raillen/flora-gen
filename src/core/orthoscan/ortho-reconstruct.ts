import { computeFrameCameraBasis, type Vec3Tuple } from '../impostor/octahedral-math';
import { analyzePhotoRgba } from '../photo3d/image-analysis';
import type { ReconstructedMeshData } from '../photo3d/reconstruct-geometry';
import type { OrthoScanConfig } from '../../model/assets/orthoscan';

export interface OrthoCameraPreset {
  id: string;
  label: string;
  direction: Vec3Tuple;
}

/**
 * 6 canonical orthogonal studio directions (+Z, -Z, +X, -X, +Y, -Y)
 * plus 4 optional 45° diagonal orthographic angles for tighter visual hull carving.
 */
export const CANONICAL_6_ORTHO_VIEWS: readonly OrthoCameraPreset[] = [
  { id: 'front', label: 'Frente (+Z)', direction: [0, 0, 1] },
  { id: 'right', label: 'Direita (+X)', direction: [1, 0, 0] },
  { id: 'back', label: 'Trás (-Z)', direction: [0, 0, -1] },
  { id: 'left', label: 'Esquerda (-X)', direction: [-1, 0, 0] },
  { id: 'top', label: 'Topo (+Y)', direction: [0, 1, 0] },
  { id: 'bottom', label: 'Base (-Y)', direction: [0, -1, 0] },
];

export const DIAGONAL_4_ORTHO_VIEWS: readonly OrthoCameraPreset[] = [
  { id: 'front-right', label: '3/4 Frente-Dir', direction: [0.68, 0.28, 0.68] },
  { id: 'front-left', label: '3/4 Frente-Esq', direction: [-0.68, 0.28, 0.68] },
  { id: 'back-right', label: '3/4 Trás-Dir', direction: [0.68, 0.28, -0.68] },
  { id: 'back-left', label: '3/4 Trás-Esq', direction: [-0.68, 0.28, -0.68] },
];

export function getOrthoViewPresets(viewSet: '6-ortho' | '10-multi'): readonly OrthoCameraPreset[] {
  return viewSet === '10-multi'
    ? [...CANONICAL_6_ORTHO_VIEWS, ...DIAGONAL_4_ORTHO_VIEWS]
    : CANONICAL_6_ORTHO_VIEWS;
}

export interface OrthoPhotoInput {
  id: string;
  label: string;
  direction: Vec3Tuple;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  /** Optional orthographic Z-buffer depth in [0..1] (1 = closest to camera at +radius, 0 = farthest at -radius). */
  geometricDepth?: Float32Array;
}

export interface PreparedOrthoView {
  id: string;
  label: string;
  dir: [number, number, number];
  right: [number, number, number];
  up: [number, number, number];
  width: number;
  height: number;
  /** Alpha-bled straight sRGB RGBA pixels. */
  rgba: Uint8ClampedArray;
  /** Foreground opacity mask in [0..1]. */
  alphaMask: Float32Array;
  /** Surface depth in normalized bounding-sphere units [-1..+1] along `dir` (+1 = nearest to camera). */
  surfaceDepthSigned: Float32Array;
  /** Normalized [0..1] depth visualization map (1 = closest, 0 = background/farthest). */
  depthVisual01: Float32Array;
}

export interface OrthoWorldSpaceBounds {
  /** Radius of the orthographic capture cube [-radius..+radius]^3. */
  orthoRadius: number;
  /** World Y center offset used during capture so reconstructed meshes restore exact scale and ground grounding. */
  worldCenterY: number;
}

/**
 * Prepares a single orthographic photo for multi-view 3D reconstruction:
 * runs foreground matting + pure photo depth estimation (Chamfer distance + Shape-from-Shading)
 * and optionally fuses with orthographic Z-buffer depth in hybrid mode.
 */
export function prepareOrthoPhotoView(
  input: OrthoPhotoInput,
  config: OrthoScanConfig,
): PreparedOrthoView {
  const basis = computeFrameCameraBasis(input.direction);
  const analysis = analyzePhotoRgba(input.rgba, input.width, input.height, {
    bgRemovalEnabled: true,
    bgThreshold: config.bgThreshold,
    shadingWeight: 0.30,
    smoothIterations: 2,
  });

  const count = input.width * input.height;
  const surfaceDepthSigned = new Float32Array(count);
  const depthVisual01 = new Float32Array(count);
  const useHybrid = config.depthSource === 'hybrid-depth' && input.geometricDepth && input.geometricDepth.length === count;

  for (let i = 0; i < count; i++) {
    const a = analysis.alphaMask[i]!;
    if (a <= 0.12) {
      surfaceDepthSigned[i] = -2;
      depthVisual01[i] = 0;
      continue;
    }

    // Pure photo-estimated front surface position in [-0.15 .. +0.88] of capture radius
    const photoDepthSigned = analysis.depthMap[i]! * 0.92 - 0.08;
    if (useHybrid) {
      // Geometric depth 0..1 maps [-1..+1] along camera direction; blend 78% geometric + 22% photo relief detail
      const geoSigned = input.geometricDepth![i]! * 2 - 1;
      const fused = geoSigned * 0.82 + photoDepthSigned * 0.18;
      surfaceDepthSigned[i] = fused;
      depthVisual01[i] = Math.max(0, Math.min(1, fused * 0.5 + 0.5));
    } else {
      surfaceDepthSigned[i] = photoDepthSigned;
      depthVisual01[i] = Math.max(0, Math.min(1, analysis.depthMap[i]!));
    }
  }

  return {
    id: input.id,
    label: input.label,
    dir: basis.dir,
    right: basis.right,
    up: basis.up,
    width: input.width,
    height: input.height,
    rgba: analysis.rgba,
    alphaMask: analysis.alphaMask,
    surfaceDepthSigned,
    depthVisual01,
  };
}

function sampleViewAtNormalizedPoint(
  view: PreparedOrthoView,
  px: number,
  py: number,
  pz: number,
): { alpha: number; surfaceSigned: number; coordAlongDir: number; r: number; g: number; b: number } {
  const uNorm = px * view.right[0] + py * view.right[1] + pz * view.right[2];
  const vNorm = px * view.up[0] + py * view.up[1] + pz * view.up[2];
  const dNorm = px * view.dir[0] + py * view.dir[1] + pz * view.dir[2];

  const fx = (uNorm * 0.5 + 0.5) * (view.width - 1);
  const fy = (0.5 - vNorm * 0.5) * (view.height - 1);
  if (fx < 0 || fx > view.width - 1 || fy < 0 || fy > view.height - 1) {
    return { alpha: 0, surfaceSigned: -2, coordAlongDir: dNorm, r: 0, g: 0, b: 0 };
  }

  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(view.width - 1, x0 + 1);
  const y1 = Math.min(view.height - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const i00 = y0 * view.width + x0;
  const i10 = y0 * view.width + x1;
  const i01 = y1 * view.width + x0;
  const i11 = y1 * view.width + x1;

  const w00 = (1 - tx) * (1 - ty);
  const w10 = tx * (1 - ty);
  const w01 = (1 - tx) * ty;
  const w11 = tx * ty;

  const alpha =
    view.alphaMask[i00]! * w00 +
    view.alphaMask[i10]! * w10 +
    view.alphaMask[i01]! * w01 +
    view.alphaMask[i11]! * w11;

  const surfaceSigned =
    view.surfaceDepthSigned[i00]! * w00 +
    view.surfaceDepthSigned[i10]! * w10 +
    view.surfaceDepthSigned[i01]! * w01 +
    view.surfaceDepthSigned[i11]! * w11;

  const r =
    (view.rgba[i00 * 4]! * w00 +
      view.rgba[i10 * 4]! * w10 +
      view.rgba[i01 * 4]! * w01 +
      view.rgba[i11 * 4]! * w11) /
    255;
  const g =
    (view.rgba[i00 * 4 + 1]! * w00 +
      view.rgba[i10 * 4 + 1]! * w10 +
      view.rgba[i01 * 4 + 1]! * w01 +
      view.rgba[i11 * 4 + 1]! * w11) /
    255;
  const b =
    (view.rgba[i00 * 4 + 2]! * w00 +
      view.rgba[i10 * 4 + 2]! * w10 +
      view.rgba[i01 * 4 + 2]! * w01 +
      view.rgba[i11 * 4 + 2]! * w11) /
    255;

  return { alpha, surfaceSigned, coordAlongDir: dNorm, r, g, b };
}

/**
 * Evaluates the multi-view occupancy / signed-density value at normalized 3D point p in [-1..+1]^3.
 * Positive (> 0) = inside the reconstructed 3D solid; Negative (< 0) = outside air.
 */
export function evaluateMultiViewOccupancy(
  views: readonly PreparedOrthoView[],
  px: number,
  py: number,
  pz: number,
  depthCarveStrength: number,
): number {
  if (views.length === 0) return -1;
  let minVal = 1.0;

  for (let i = 0; i < views.length; i++) {
    const view = views[i]!;
    const s = sampleViewAtNormalizedPoint(view, px, py, pz);
    // Silhouette membership: > 0 when inside foreground, < 0 when outside
    const silTerm = s.alpha - 0.22;
    if (silTerm < minVal) minVal = silTerm;
    if (minVal < -0.35) return minVal;

    // Depth carving: if this point sits strictly in front of the view's estimated surface, carve it away!
    if (depthCarveStrength > 0.01 && s.surfaceSigned > -1.5) {
      const margin = 0.14 + (1 - depthCarveStrength) * 0.42;
      const depthDelta = (s.surfaceSigned + margin) - s.coordAlongDir;
      const depthTerm = Math.max(-0.5, Math.min(0.6, depthDelta * (0.85 + depthCarveStrength * 1.05)));
      if (depthTerm < minVal) minVal = depthTerm;
    }
  }

  return minVal;
}

function smooth3dScalarField(field: Float32Array, n: number, iterations: number): Float32Array {
  let src = new Float32Array(field);
  let dst = new Float32Array(field.length);
  const strideZ = n * n;

  for (let iter = 0; iter < iterations; iter++) {
    dst.set(src);
    for (let z = 1; z < n - 1; z++) {
      const zOff = z * strideZ;
      for (let y = 1; y < n - 1; y++) {
        const yOff = zOff + y * n;
        for (let x = 1; x < n - 1; x++) {
          const idx = yOff + x;
          // Structure-preserving weighted kernel keeps thin trunks connected while smoothing canopies
          const avg =
            src[idx]! * 8 +
            src[idx - 1]! +
            src[idx + 1]! +
            src[idx - n]! +
            src[idx + n]! +
            src[idx - strideZ]! +
            src[idx + strideZ]!;
          dst[idx] = avg / 14;
        }
      }
    }
    const tmp = src;
    src = dst;
    dst = tmp;
  }

  return src;
}

function computeSmoothVertexNormals(
  positions: Float32Array,
  indices: Uint32Array,
): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i]! * 3;
    const ib = indices[i + 1]! * 3;
    const ic = indices[i + 2]! * 3;
    const abx = positions[ib]! - positions[ia]!;
    const aby = positions[ib + 1]! - positions[ia + 1]!;
    const abz = positions[ib + 2]! - positions[ia + 2]!;
    const acx = positions[ic]! - positions[ia]!;
    const acy = positions[ic + 1]! - positions[ia + 1]!;
    const acz = positions[ic + 2]! - positions[ia + 2]!;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    normals[ia]! += nx;
    normals[ia + 1]! += ny;
    normals[ia + 2]! += nz;
    normals[ib]! += nx;
    normals[ib + 1]! += ny;
    normals[ib + 2]! += nz;
    normals[ic]! += nx;
    normals[ic + 1]! += ny;
    normals[ic + 2]! += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!);
    if (len > 1e-8) {
      normals[i]! /= len;
      normals[i + 1]! /= len;
      normals[i + 2]! /= len;
    } else {
      normals[i] = 0;
      normals[i + 1] = 1;
      normals[i + 2] = 0;
    }
  }
  return normals;
}

function finalizeOrthoMesh(
  positions: Float32Array,
  uvs: Float32Array,
  indices: Uint32Array,
  colors?: Float32Array,
  customNormals?: Float32Array,
): ReconstructedMeshData {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const y = positions[i + 1]!;
    const z = positions[i + 2]!;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minY)) {
    minX = minY = minZ = 0;
    maxX = maxY = maxZ = 0;
  } else {
    // Ground bottom cleanly at y = 0 while preserving X/Z centering
    for (let i = 1; i < positions.length; i += 3) {
      positions[i] = positions[i]! - minY;
    }
    maxY -= minY;
    minY = 0;
  }

  const normals = customNormals ?? computeSmoothVertexNormals(positions, indices);
  return {
    positions,
    normals,
    uvs,
    colors,
    indices,
    triangleCount: Math.floor(indices.length / 3),
    bounds: {
      min: [minX, minY, minZ],
      max: [maxX, maxY, maxZ],
      dimensions: [maxX - minX, maxY - minY, maxZ - minZ],
    },
  };
}

/**
 * Method 1: Dual Surface Nets Volumetric Reconstruction from Multi-View Orthogonal Photos + Depth.
 * Evaluates a 3D multi-view signed occupancy volume, applies Laplacian fairing, and extracts
 * a smooth watertight manifold surface with vertices placed at zero-crossing centroids.
 */
export function reconstructOrthoSurfaceNets(
  views: readonly PreparedOrthoView[],
  bounds: OrthoWorldSpaceBounds,
  config: OrthoScanConfig,
): ReconstructedMeshData {
  const n = Math.max(20, Math.min(56, Math.round(config.volumeResolution)));
  const strideZ = n * n;
  const rawField = new Float32Array(n * n * n);

  const gridToNorm = (idx: number) => (idx / (n - 1)) * 2 - 1;
  const R = Math.max(0.25, bounds.orthoRadius);

  for (let z = 0; z < n; z++) {
    const nz = gridToNorm(z);
    for (let y = 0; y < n; y++) {
      const ny = gridToNorm(y);
      for (let x = 0; x < n; x++) {
        const nx = gridToNorm(x);
        // Keep a 1-voxel air border so the isosurface is always completely closed
        if (x === 0 || y === 0 || z === 0 || x === n - 1 || y === n - 1 || z === n - 1) {
          rawField[z * strideZ + y * n + x] = -0.5;
        } else {
          rawField[z * strideZ + y * n + x] = evaluateMultiViewOccupancy(
            views,
            nx,
            ny,
            nz,
            config.depthCarveStrength,
          );
        }
      }
    }
  }

  const field = smooth3dScalarField(rawField, n, Math.max(1, config.smoothIterations));
  const cellVertexIndex = new Int32Array(n * n * n).fill(-1);
  const posList: number[] = [];

  const cellEdges: readonly [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const cornerOffsets: readonly [number, number, number][] = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1],
  ];

  // Pass 1: Place 1 dual vertex inside every sign-changing cell at the average of its zero-crossing edges
  const vals = new Float32Array(8);
  for (let z = 0; z < n - 1; z++) {
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const [ox, oy, oz] = cornerOffsets[c]!;
          const v = field[(z + oz) * strideZ + (y + oy) * n + (x + ox)]!;
          vals[c] = v;
          if (v > 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;

        let cx = 0;
        let cy = 0;
        let cz = 0;
        let hits = 0;
        for (let e = 0; e < 12; e++) {
          const [c0, c1] = cellEdges[e]!;
          const v0 = vals[c0]!;
          const v1 = vals[c1]!;
          if ((v0 > 0) === (v1 > 0)) continue;
          const t = v0 / (v0 - v1);
          const o0 = cornerOffsets[c0]!;
          const o1 = cornerOffsets[c1]!;
          cx += o0[0] + t * (o1[0] - o0[0]);
          cy += o0[1] + t * (o1[1] - o0[1]);
          cz += o0[2] + t * (o1[2] - o0[2]);
          hits++;
        }
        if (hits === 0) continue;

        const gx = x + cx / hits;
        const gy = y + cy / hits;
        const gz = z + cz / hits;
        const wx = ((gx / (n - 1)) * 2 - 1) * R;
        const wy = ((gy / (n - 1)) * 2 - 1) * R + bounds.worldCenterY;
        const wz = ((gz / (n - 1)) * 2 - 1) * R;

        cellVertexIndex[z * strideZ + y * n + x] = posList.length / 3;
        posList.push(wx, wy, wz);
      }
    }
  }

  // Pass 2: Connect dual quads across every sign-changing interior grid edge with outward CCW winding
  const idxList: number[] = [];
  const pushQuad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) {
      idxList.push(a, d, c, a, c, b);
    } else {
      idxList.push(a, b, c, a, c, d);
    }
  };

  for (let z = 1; z < n - 1; z++) {
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const v0 = field[z * strideZ + y * n + x]!;

        // Edge along +X: connects 4 cells sharing (x, y, z) -> (x+1, y, z)
        const vx = field[z * strideZ + y * n + (x + 1)]!;
        if ((v0 > 0) !== (vx > 0)) {
          const c00 = cellVertexIndex[(z - 1) * strideZ + (y - 1) * n + x]!;
          const c10 = cellVertexIndex[(z - 1) * strideZ + y * n + x]!;
          const c11 = cellVertexIndex[z * strideZ + y * n + x]!;
          const c01 = cellVertexIndex[z * strideZ + (y - 1) * n + x]!;
          pushQuad(c00, c10, c11, c01, v0 > 0);
        }

        // Edge along +Y
        const vy = field[z * strideZ + (y + 1) * n + x]!;
        if ((v0 > 0) !== (vy > 0)) {
          const c00 = cellVertexIndex[(z - 1) * strideZ + y * n + (x - 1)]!;
          const c10 = cellVertexIndex[z * strideZ + y * n + (x - 1)]!;
          const c11 = cellVertexIndex[z * strideZ + y * n + x]!;
          const c01 = cellVertexIndex[(z - 1) * strideZ + y * n + x]!;
          pushQuad(c00, c10, c11, c01, v0 > 0);
        }

        // Edge along +Z
        const vz = field[(z + 1) * strideZ + y * n + x]!;
        if ((v0 > 0) !== (vz > 0)) {
          const c00 = cellVertexIndex[z * strideZ + (y - 1) * n + (x - 1)]!;
          const c10 = cellVertexIndex[z * strideZ + (y - 1) * n + x]!;
          const c11 = cellVertexIndex[z * strideZ + y * n + x]!;
          const c01 = cellVertexIndex[z * strideZ + y * n + (x - 1)]!;
          pushQuad(c00, c10, c11, c01, v0 > 0);
        }
      }
    }
  }

  // Fallback tiny valid tetrahedron if all photos were empty
  if (idxList.length === 0) {
    return reconstructOrthoShrinkWrap(views, bounds, config);
  }

  const positions = new Float32Array(posList);
  const indices = new Uint32Array(idxList);
  const uvs = new Float32Array((positions.length / 3) * 2);
  return finalizeOrthoMesh(positions, uvs, indices);
}

function buildUnitIcosphere(subdivisions: number): { vertices: [number, number, number][]; triangles: [number, number, number][] } {
  const phi = (1 + Math.sqrt(5)) * 0.5;
  const norm = (x: number, y: number, z: number): [number, number, number] => {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };

  const vertices: [number, number, number][] = [
    norm(-1, phi, 0), norm(1, phi, 0), norm(-1, -phi, 0), norm(1, -phi, 0),
    norm(0, -1, phi), norm(0, 1, phi), norm(0, -1, -phi), norm(0, 1, -phi),
    norm(phi, 0, -1), norm(phi, 0, 1), norm(-phi, 0, -1), norm(-phi, 0, 1),
  ];

  let triangles: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  for (let s = 0; s < subdivisions; s++) {
    const midpointCache = new Map<string, number>();
    const getMidpoint = (a: number, b: number): number => {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      const existing = midpointCache.get(key);
      if (existing !== undefined) return existing;
      const va = vertices[a]!;
      const vb = vertices[b]!;
      const idx = vertices.length;
      vertices.push(norm((va[0] + vb[0]) * 0.5, (va[1] + vb[1]) * 0.5, (va[2] + vb[2]) * 0.5));
      midpointCache.set(key, idx);
      return idx;
    };

    const nextTris: [number, number, number][] = [];
    for (const [a, b, c] of triangles) {
      const ab = getMidpoint(a, b);
      const bc = getMidpoint(b, c);
      const ca = getMidpoint(c, a);
      nextTris.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    triangles = nextTris;
  }

  return { vertices, triangles };
}

/**
 * Method 2: Multi-View Shrink-Wrap Envelope Reconstruction.
 * Ray-marches every vertex of a subdivided icosphere inward until it lands cleanly on the
 * multi-view visual hull + depth-estimated surface, followed by Laplacian surface fairing.
 */
export function reconstructOrthoShrinkWrap(
  views: readonly PreparedOrthoView[],
  bounds: OrthoWorldSpaceBounds,
  config: OrthoScanConfig,
): ReconstructedMeshData {
  const subs = Math.max(2, Math.min(4, Math.round(config.shrinkWrapSubdivisions)));
  const { vertices, triangles } = buildUnitIcosphere(subs);
  const vCount = vertices.length;
  const radii = new Float32Array(vCount);
  const R = Math.max(0.25, bounds.orthoRadius);

  // Ray-march inward from r = 0.98 down to r = 0.05 to locate outermost occupied surface point
  const steps = 42;
  for (let i = 0; i < vCount; i++) {
    const [dx, dy, dz] = vertices[i]!;
    let hitR = 0.14;
    for (let st = 0; st < steps; st++) {
      const r = 0.98 - (st / (steps - 1)) * 0.92;
      const occ = evaluateMultiViewOccupancy(views, dx * r, dy * r, dz * r, config.depthCarveStrength);
      if (occ > 0) {
        // Binary refine between previous outside radius and current inside radius
        let lo = r;
        let hi = Math.min(0.99, r + 0.92 / (steps - 1));
        for (let b = 0; b < 5; b++) {
          const mid = 0.5 * (lo + hi);
          const mOcc = evaluateMultiViewOccupancy(views, dx * mid, dy * mid, dz * mid, config.depthCarveStrength);
          if (mOcc > 0) lo = mid;
          else hi = mid;
        }
        hitR = lo;
        break;
      }
    }
    radii[i] = hitR;
  }

  // Build adjacency for radial Laplacian smoothing
  const neighbors: number[][] = Array.from({ length: vCount }, () => []);
  for (const [a, b, c] of triangles) {
    neighbors[a]!.push(b, c);
    neighbors[b]!.push(a, c);
    neighbors[c]!.push(a, b);
  }

  let curR = radii;
  let nextR = new Float32Array(vCount);
  const smoothPasses = Math.max(1, config.smoothIterations);
  for (let pass = 0; pass < smoothPasses; pass++) {
    for (let i = 0; i < vCount; i++) {
      const nbrs = neighbors[i]!;
      let sum = curR[i]! * 2;
      for (const nb of nbrs) sum += curR[nb]!;
      nextR[i] = sum / (nbrs.length + 2);
    }
    const tmp = curR;
    curR = nextR;
    nextR = tmp;
  }

  const positions = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  for (let i = 0; i < vCount; i++) {
    const [dx, dy, dz] = vertices[i]!;
    const r = curR[i]! * R;
    positions[i * 3] = dx * r;
    positions[i * 3 + 1] = dy * r + bounds.worldCenterY;
    positions[i * 3 + 2] = dz * r;
    uvs[i * 2] = Math.atan2(dx, dz) / (Math.PI * 2) + 0.5;
    uvs[i * 2 + 1] = Math.asin(Math.max(-1, Math.min(1, dy))) / Math.PI + 0.5;
  }

  const indices = new Uint32Array(triangles.length * 3);
  for (let i = 0; i < triangles.length; i++) {
    const [a, b, c] = triangles[i]!;
    indices[i * 3] = a;
    indices[i * 3 + 1] = b;
    indices[i * 3 + 2] = c;
  }

  return finalizeOrthoMesh(positions, uvs, indices);
}

/**
 * Method 3: Multi-View Visual Hull Voxel Carving with 6-neighbor culling and multi-view projected vertex colors.
 */
export function reconstructOrthoVoxelHull(
  views: readonly PreparedOrthoView[],
  bounds: OrthoWorldSpaceBounds,
  config: OrthoScanConfig,
): ReconstructedMeshData {
  const n = Math.max(18, Math.min(44, Math.round(config.volumeResolution * 0.85)));
  const strideZ = n * n;
  const occGrid = new Uint8Array(n * n * n);
  const R = Math.max(0.25, bounds.orthoRadius);
  const cellSize = (R * 2) / n;
  const half = cellSize * 0.5;

  const idxOf = (x: number, y: number, z: number) => z * strideZ + y * n + x;
  const cellCenterNorm = (i: number) => ((i + 0.5) / n) * 2 - 1;

  for (let z = 0; z < n; z++) {
    const nz = cellCenterNorm(z);
    for (let y = 0; y < n; y++) {
      const ny = cellCenterNorm(y);
      for (let x = 0; x < n; x++) {
        const nx = cellCenterNorm(x);
        const occ = evaluateMultiViewOccupancy(views, nx, ny, nz, config.depthCarveStrength);
        if (occ > 0) occGrid[idxOf(x, y, z)] = 1;
      }
    }
  }

  const posList: number[] = [];
  const normList: number[] = [];
  const uvList: number[] = [];
  const colList: number[] = [];
  const idxList: number[] = [];

  const faces: readonly {
    dir: [number, number, number];
    corners: readonly [number, number, number][];
  }[] = [
    { dir: [0, 0, 1], corners: [[-half, -half, half], [half, -half, half], [half, half, half], [-half, half, half]] },
    { dir: [0, 0, -1], corners: [[half, -half, -half], [-half, -half, -half], [-half, half, -half], [half, half, -half]] },
    { dir: [1, 0, 0], corners: [[half, -half, half], [half, -half, -half], [half, half, -half], [half, half, half]] },
    { dir: [-1, 0, 0], corners: [[-half, -half, -half], [-half, -half, half], [-half, half, half], [-half, half, -half]] },
    { dir: [0, 1, 0], corners: [[-half, half, half], [half, half, half], [half, half, -half], [-half, half, -half]] },
    { dir: [0, -1, 0], corners: [[-half, -half, -half], [half, -half, -half], [half, -half, half], [-half, -half, half]] },
  ];

  const isFilled = (x: number, y: number, z: number): boolean => {
    if (x < 0 || x >= n || y < 0 || y >= n || z < 0 || z >= n) return false;
    return occGrid[idxOf(x, y, z)] === 1;
  };

  for (let z = 0; z < n; z++) {
    const nz = cellCenterNorm(z);
    for (let y = 0; y < n; y++) {
      const ny = cellCenterNorm(y);
      for (let x = 0; x < n; x++) {
        if (occGrid[idxOf(x, y, z)] === 0) continue;
        const nx = cellCenterNorm(x);
        const cx = nx * R;
        const cy = ny * R + bounds.worldCenterY;
        const cz = nz * R;

        for (const face of faces) {
          const [dx, dy, dz] = face.dir;
          if (isFilled(x + dx, y + dy, z + dz)) continue;

          // Project voxel center into all views facing this normal to sample crisp multi-view color!
          let rAcc = 0;
          let gAcc = 0;
          let bAcc = 0;
          let wAcc = 0;
          for (const view of views) {
            const align = Math.max(0, dx * view.dir[0] + dy * view.dir[1] + dz * view.dir[2]);
            if (align < 0.05) continue;
            const s = sampleViewAtNormalizedPoint(view, nx, ny, nz);
            const w = align * align * Math.max(0.05, s.alpha);
            rAcc += s.r * w;
            gAcc += s.g * w;
            bAcc += s.b * w;
            wAcc += w;
          }
          const r = wAcc > 1e-4 ? Math.pow(rAcc / wAcc, 2.2) : 0.35;
          const g = wAcc > 1e-4 ? Math.pow(gAcc / wAcc, 2.2) : 0.45;
          const b = wAcc > 1e-4 ? Math.pow(bAcc / wAcc, 2.2) : 0.30;

          const baseV = posList.length / 3;
          for (const [ox, oy, oz] of face.corners) {
            posList.push(cx + ox, cy + oy, cz + oz);
            normList.push(dx, dy, dz);
            uvList.push(0.5, 0.5);
            colList.push(r, g, b);
          }
          idxList.push(baseV, baseV + 1, baseV + 2, baseV, baseV + 2, baseV + 3);
        }
      }
    }
  }

  if (idxList.length === 0) {
    return reconstructOrthoShrinkWrap(views, bounds, config);
  }

  return finalizeOrthoMesh(
    new Float32Array(posList),
    new Float32Array(uvList),
    new Uint32Array(idxList),
    new Float32Array(colList),
    new Float32Array(normList),
  );
}
