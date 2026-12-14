import type { Photo3dReconstructionConfig } from '../../model/assets/impostor';
import type { PhotoAnalysisResult } from './image-analysis';

export interface ReconstructedMeshData {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors?: Float32Array;
  indices: Uint32Array;
  triangleCount: number;
  bounds: {
    min: readonly [number, number, number];
    max: readonly [number, number, number];
    dimensions: readonly [number, number, number];
  };
}

export interface LayeredSliceSpec {
  sliceIndex: number;
  depthMin: number;
  depthMax: number;
  zOffset: number;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

function srgbByteToLinear(byte: number): number {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function sampleFieldBilinear(
  field: Float32Array,
  width: number,
  height: number,
  fx: number,
  fy: number,
): number {
  const x = Math.max(0, Math.min(width - 1, fx));
  const y = Math.max(0, Math.min(height - 1, fy));
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(width - 1, x0 + 1);
  const y1 = Math.min(height - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;

  const v00 = field[y0 * width + x0]!;
  const v10 = field[y0 * width + x1]!;
  const v01 = field[y1 * width + x0]!;
  const v11 = field[y1 * width + x1]!;

  return (v00 * (1 - tx) + v10 * tx) * (1 - ty) + (v01 * (1 - tx) + v11 * tx) * ty;
}

function computeSmoothVertexNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);

  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i]! * 3;
    const i1 = indices[i + 1]! * 3;
    const i2 = indices[i + 2]! * 3;

    const ax = positions[i1]! - positions[i0]!;
    const ay = positions[i1 + 1]! - positions[i0 + 1]!;
    const az = positions[i1 + 2]! - positions[i0 + 2]!;
    const bx = positions[i2]! - positions[i0]!;
    const by = positions[i2 + 1]! - positions[i0 + 1]!;
    const bz = positions[i2 + 2]! - positions[i0 + 2]!;

    const nx = ay * bz - az * by;
    const ny = az * bx - ax * bz;
    const nz = ax * by - ay * bx;

    normals[i0] = normals[i0]! + nx;
    normals[i0 + 1] = normals[i0 + 1]! + ny;
    normals[i0 + 2] = normals[i0 + 2]! + nz;

    normals[i1] = normals[i1]! + nx;
    normals[i1 + 1] = normals[i1 + 1]! + ny;
    normals[i1 + 2] = normals[i1 + 2]! + nz;

    normals[i2] = normals[i2]! + nx;
    normals[i2 + 1] = normals[i2 + 1]! + ny;
    normals[i2 + 2] = normals[i2 + 2]! + nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i]!, normals[i + 1]!, normals[i + 2]!);
    if (len > 1e-8) {
      normals[i] = normals[i]! / len;
      normals[i + 1] = normals[i + 1]! / len;
      normals[i + 2] = normals[i + 2]! / len;
    } else {
      normals[i] = 0;
      normals[i + 1] = 1;
      normals[i + 2] = 0;
    }
  }

  return normals;
}

function finalizeGroundedMesh(
  positions: Float32Array,
  uvs: Float32Array,
  indices: Uint32Array,
  providedNormals?: Float32Array,
  colors?: Float32Array,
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
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = positions[i]! - cx;
      positions[i + 1] = positions[i + 1]! - minY;
      positions[i + 2] = positions[i + 2]! - cz;
    }
    maxX -= cx;
    minX -= cx;
    maxY -= minY;
    minY = 0;
    maxZ -= cz;
    minZ -= cz;
  }

  const normals = providedNormals ?? computeSmoothVertexNormals(positions, indices);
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
 * Technique 1: Inflated 2.5D/3D Depth Relief Mesh.
 * Builds a closed front + back sculpted volume directly from the distance-transform + shading depth field,
 * stitched seamlessly along the foreground silhouette boundary.
 */
export function buildDepthReliefGeometry(
  analysis: PhotoAnalysisResult,
  config: Photo3dReconstructionConfig,
): ReconstructedMeshData {
  const { width: imgW, height: imgH, bounds, alphaMask, depthMap } = analysis;
  const resY = Math.max(16, Math.min(112, Math.round(config.meshResolution)));
  const resX = Math.max(16, Math.min(112, Math.round(resY * analysis.aspectRatio)));
  const targetH = Math.max(0.3, config.targetHeightMeters);
  const targetW = targetH * analysis.aspectRatio;
  const maxHalfDepth = targetH * Math.max(0.04, Math.min(0.65, config.depthStrength)) * 0.5;

  const cols = resX + 1;
  const rows = resY + 1;
  const gridAlpha = new Float32Array(cols * rows);
  const gridDepth = new Float32Array(cols * rows);
  const gridU = new Float32Array(cols * rows);
  const gridV = new Float32Array(cols * rows);

  for (let gy = 0; gy < rows; gy++) {
    const ty = gy / resY; // 0 = top, 1 = bottom
    const pxY = bounds.minY + ty * (bounds.maxY - bounds.minY);
    for (let gx = 0; gx < cols; gx++) {
      const tx = gx / resX;
      const pxX = bounds.minX + tx * (bounds.maxX - bounds.minX);
      const idx = gy * cols + gx;
      gridAlpha[idx] = sampleFieldBilinear(alphaMask, imgW, imgH, pxX, pxY);
      gridDepth[idx] = sampleFieldBilinear(depthMap, imgW, imgH, pxX, pxY);
      gridU[idx] = pxX / Math.max(1, imgW - 1);
      gridV[idx] = 1 - pxY / Math.max(1, imgH - 1);
    }
  }

  // Mark active foreground cells
  const cellActive = new Uint8Array(resX * resY);
  let activeCount = 0;
  for (let cy = 0; cy < resY; cy++) {
    for (let cx = 0; cx < resX; cx++) {
      const a00 = gridAlpha[cy * cols + cx]!;
      const a10 = gridAlpha[cy * cols + cx + 1]!;
      const a01 = gridAlpha[(cy + 1) * cols + cx]!;
      const a11 = gridAlpha[(cy + 1) * cols + cx + 1]!;
      const avg = (a00 + a10 + a01 + a11) * 0.25;
      if (avg > 0.36) {
        cellActive[cy * resX + cx] = 1;
        activeCount += 1;
      }
    }
  }

  // Fallback to central cells if silhouette is extremely sparse
  if (activeCount === 0) {
    const midY = Math.floor(resY / 2);
    const midX = Math.floor(resX / 2);
    cellActive[midY * resX + midX] = 1;
  }

  const frontIndex = new Int32Array(cols * rows).fill(-1);
  const backIndex = new Int32Array(cols * rows).fill(-1);
  const posList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  const getVertex = (gx: number, gy: number, isBack: boolean): number => {
    const gridIdx = gy * cols + gx;
    const table = isBack ? backIndex : frontIndex;
    if (table[gridIdx]! >= 0) return table[gridIdx]!;

    const x = (gx / resX - 0.5) * targetW;
    const y = (1 - gy / resY) * targetH;
    // Detect silhouette boundary vertices and pinch them cleanly to z = 0 for a closed shell
    let touchesEmpty = false;
    for (let dy = -1; dy <= 0; dy++) {
      for (let dx = -1; dx <= 0; dx++) {
        const cx = gx + dx;
        const cy = gy + dy;
        if (cx < 0 || cx >= resX || cy < 0 || cy >= resY || !cellActive[cy * resX + cx]) {
          touchesEmpty = true;
        }
      }
    }

    const depthVal = touchesEmpty ? 0 : Math.max(0.03, gridDepth[gridIdx]!);
    const z = (isBack ? -1 : 1) * depthVal * maxHalfDepth;
    const vertexId = posList.length / 3;
    posList.push(x, y, z);
    uvList.push(gridU[gridIdx]!, gridV[gridIdx]!);
    table[gridIdx] = vertexId;
    return vertexId;
  };

  for (let cy = 0; cy < resY; cy++) {
    for (let cx = 0; cx < resX; cx++) {
      if (!cellActive[cy * resX + cx]) continue;

      // Front face (+Z, CCW winding)
      const f00 = getVertex(cx, cy, false);
      const f10 = getVertex(cx + 1, cy, false);
      const f01 = getVertex(cx, cy + 1, false);
      const f11 = getVertex(cx + 1, cy + 1, false);
      idxList.push(f00, f01, f11, f00, f11, f10);

      // Back face (-Z, reversed winding so normals point outward)
      if (config.doubleSidedRelief) {
        const b00 = getVertex(cx, cy, true);
        const b10 = getVertex(cx + 1, cy, true);
        const b01 = getVertex(cx, cy + 1, true);
        const b11 = getVertex(cx + 1, cy + 1, true);
        idxList.push(b00, b11, b01, b00, b10, b11);
      }
    }
  }

  return finalizeGroundedMesh(
    new Float32Array(posList),
    new Float32Array(uvList),
    new Uint32Array(idxList),
  );
}

/**
 * Technique 2: Crossed Star Cards (2–4 curved vertical intersecting foliage/prop billboards).
 * Classic ultra-lightweight game-engine foliage reconstruction grounded at y = 0.
 */
export function buildCrossedCardsGeometry(
  analysis: PhotoAnalysisResult,
  config: Photo3dReconstructionConfig,
): ReconstructedMeshData {
  const cardCount = Math.max(1, Math.min(4, Math.round(config.cardCount)));
  const bend = Math.max(0, Math.min(0.45, config.cardBend));
  const targetH = Math.max(0.3, config.targetHeightMeters);
  const targetW = targetH * analysis.aspectRatio;
  const segX = 4;
  const segY = 4;

  const uMin = analysis.bounds.minX / Math.max(1, analysis.width - 1);
  const uMax = analysis.bounds.maxX / Math.max(1, analysis.width - 1);
  const vTop = 1 - analysis.bounds.minY / Math.max(1, analysis.height - 1);
  const vBottom = 1 - analysis.bounds.maxY / Math.max(1, analysis.height - 1);

  const posList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  for (let card = 0; card < cardCount; card++) {
    const angle = (card / cardCount) * Math.PI;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const baseVertex = posList.length / 3;

    for (let iy = 0; iy <= segY; iy++) {
      const ty = iy / segY;
      const y = ty * targetH;
      const v = vBottom + ty * (vTop - vBottom);
      for (let ix = 0; ix <= segX; ix++) {
        const tx = ix / segX;
        const localX = (tx - 0.5) * targetW;
        // Subtle organic curvature softens hard cross-plane intersections
        const arch = (1 - (tx * 2 - 1) * (tx * 2 - 1)) * bend * targetW * 0.28 * Math.sin(ty * Math.PI);
        const wx = localX * cosA - arch * sinA;
        const wz = localX * sinA + arch * cosA;
        posList.push(wx, y, wz);
        uvList.push(uMin + tx * (uMax - uMin), v);
      }
    }

    const rowStride = segX + 1;
    for (let iy = 0; iy < segY; iy++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = baseVertex + iy * rowStride + ix;
        const b = a + 1;
        const c = a + rowStride;
        const d = c + 1;
        idxList.push(a, b, d, a, d, c);
      }
    }
  }

  return finalizeGroundedMesh(
    new Float32Array(posList),
    new Float32Array(uvList),
    new Uint32Array(idxList),
  );
}

/**
 * Technique 3: Layered Parallax Depth Slices (Shell Stack for HD-2D & 2.5D volumetric depth).
 * Produces N parallel RGBA texture layers partitioned by depth bands so orbiting yields real parallax volume.
 */
export function buildLayeredSlicesData(
  analysis: PhotoAnalysisResult,
  config: Photo3dReconstructionConfig,
): {
  planeWidth: number;
  planeHeight: number;
  slices: readonly LayeredSliceSpec[];
} {
  const sliceCount = Math.max(4, Math.min(12, Math.round(config.sliceCount)));
  const targetH = Math.max(0.3, config.targetHeightMeters);
  const targetW = targetH * analysis.aspectRatio;
  const totalThickness = targetH * Math.max(0.06, Math.min(0.65, config.depthStrength));

  const { width, bounds, rgba, alphaMask, depthMap } = analysis;
  const cropW = bounds.width;
  const cropH = bounds.height;
  const slices: LayeredSliceSpec[] = [];

  for (let s = 0; s < sliceCount; s++) {
    // Symmetric front-to-back shells: s = 0 is back (-depth), s = sliceCount-1 is front (+depth)
    const t = sliceCount > 1 ? s / (sliceCount - 1) : 0.5;
    const zNorm = t * 2 - 1; // -1..+1
    const absZ = Math.abs(zNorm);
    const bandRadius = 1 / Math.max(2, sliceCount - 1) + 0.14;
    const sliceRgba = new Uint8ClampedArray(cropW * cropH * 4);

    for (let y = 0; y < cropH; y++) {
      const sy = bounds.minY + y;
      for (let x = 0; x < cropW; x++) {
        const sx = bounds.minX + x;
        const srcIdx = sy * width + sx;
        const a = alphaMask[srcIdx]!;
        if (a <= 0.1) continue;

        const d = depthMap[srcIdx]!;
        // Pixel belongs to this slice if the object's bilateral volume [-d, +d] spans |zNorm|
        // Outer shells only draw pixels thick enough to reach |zNorm|, creating genuine stepped 3D volume!
        const insideVolume = d + bandRadius * 0.45 >= absZ;
        if (!insideVolume) continue;

        const dstO = (y * cropW + x) * 4;
        const srcO = srcIdx * 4;
        // Subtle ambient occlusion darkening for deeper/inner slices enhances 3D legibility
        const ao = 0.78 + 0.22 * (1 - (1 - t) * 0.65);
        sliceRgba[dstO] = Math.round(rgba[srcO]! * ao);
        sliceRgba[dstO + 1] = Math.round(rgba[srcO + 1]! * ao);
        sliceRgba[dstO + 2] = Math.round(rgba[srcO + 2]! * ao);
        sliceRgba[dstO + 3] = Math.round(a * 255);
      }
    }

    slices.push({
      sliceIndex: s,
      depthMin: Math.max(0, absZ - bandRadius),
      depthMax: Math.min(1, absZ + bandRadius),
      zOffset: zNorm * totalThickness * 0.5,
      width: cropW,
      height: cropH,
      rgba: sliceRgba,
    });
  }

  return {
    planeWidth: targetW,
    planeHeight: targetH,
    slices,
  };
}

/**
 * Technique 4: 360° Axial Silhouette Revolution (Shape-from-Silhouette Lathe).
 * Revolves the extracted left/right silhouette profile into a solid, watertight 3D mesh
 * with cylindrical UV projection wrapped directly from the photo.
 */
export function buildAxialLatheGeometry(
  analysis: PhotoAnalysisResult,
  config: Photo3dReconstructionConfig,
): ReconstructedMeshData {
  const radialSegments = Math.max(12, Math.min(48, Math.round(config.latheSegments)));
  const targetH = Math.max(0.3, config.targetHeightMeters);
  const profile = analysis.profile;
  const rows = profile.length;

  const invW = 1 / Math.max(1, analysis.width - 1);
  const uCenter = ((analysis.bounds.minX + analysis.bounds.maxX) * 0.5) * invW;
  const vTop = 1 - analysis.bounds.minY / Math.max(1, analysis.height - 1);
  const vBottom = 1 - analysis.bounds.maxY / Math.max(1, analysis.height - 1);

  const posList: number[] = [];
  const uvList: number[] = [];
  const idxList: number[] = [];

  for (let r = 0; r < rows; r++) {
    const row = profile[r]!;
    const y = row.vNorm * targetH;
    const radius = row.radiusNorm * targetH;
    const cx = row.centerOffsetNorm * targetH;
    const v = vBottom + row.vNorm * (vTop - vBottom);

    // Constrain U strictly inside this row's opaque silhouette span so narrow stems never sample transparent pixels
    const rowCenterU = Math.max(0.01, Math.min(0.99, uCenter + row.centerOffsetNorm * analysis.bounds.height * invW));
    const rowHalfU = Math.max(0.004, row.radiusNorm * analysis.bounds.height * invW * 0.86);
    const rowUMin = Math.max(0.005, rowCenterU - rowHalfU);
    const rowUMax = Math.min(0.995, rowCenterU + rowHalfU);

    for (let s = 0; s <= radialSegments; s++) {
      const frac = s / radialSegments;
      const theta = frac * Math.PI * 2;
      const x = cx + Math.sin(theta) * radius;
      const z = Math.cos(theta) * radius;
      posList.push(x, y, z);

      // Mirrored cylindrical wrap maps front (theta=0) across photo center and avoids harsh UV seam on back
      const mirroredU = frac <= 0.5 ? frac * 2 : (1 - frac) * 2;
      const u = rowUMin + mirroredU * (rowUMax - rowUMin);
      uvList.push(u, v);
    }
  }

  const stride = radialSegments + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let s = 0; s < radialSegments; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward CCW winding
      idxList.push(a, b, d, a, d, c);
    }
  }

  // Bottom and top caps so the mesh is watertight
  const bottomCenter = posList.length / 3;
  posList.push(profile[0]!.centerOffsetNorm * targetH, 0, 0);
  uvList.push(Math.max(0.01, Math.min(0.99, uCenter + profile[0]!.centerOffsetNorm * analysis.bounds.height * invW)), vBottom);
  for (let s = 0; s < radialSegments; s++) {
    idxList.push(bottomCenter, s + 1, s);
  }

  const topRowBase = (rows - 1) * stride;
  const topCenter = posList.length / 3;
  posList.push(profile[rows - 1]!.centerOffsetNorm * targetH, targetH, 0);
  uvList.push(Math.max(0.01, Math.min(0.99, uCenter + profile[rows - 1]!.centerOffsetNorm * analysis.bounds.height * invW)), vTop);
  for (let s = 0; s < radialSegments; s++) {
    idxList.push(topCenter, topRowBase + s, topRowBase + s + 1);
  }

  return finalizeGroundedMesh(
    new Float32Array(posList),
    new Float32Array(uvList),
    new Uint32Array(idxList),
  );
}

function deterministicVoxelNoise3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return n - Math.floor(n);
}

function stylizeVoxelSrgb(
  rByte: number,
  gByte: number,
  bByte: number,
  colorLevels: number,
  preset: string,
): [number, number, number] {
  let r = rByte / 255;
  let g = gByte / 255;
  let b = bByte / 255;

  if (preset === 'botanical-vivid') {
    const lum = r * 0.299 + g * 0.587 + b * 0.114;
    r = Math.max(0, Math.min(1, lum + (r - lum) * 1.28));
    g = Math.max(0, Math.min(1, lum + (g - lum) * 1.32));
    b = Math.max(0, Math.min(1, lum + (b - lum) * 1.18));
  } else if (preset === 'cozy-pastel') {
    r = Math.min(1, r * 0.84 + 0.14);
    g = Math.min(1, g * 0.84 + 0.14);
    b = Math.min(1, b * 0.84 + 0.12);
  } else if (preset === 'retro-pico') {
    const levels = Math.min(colorLevels > 0 ? colorLevels : 8, 8);
    const step = 1 / Math.max(2, levels - 1);
    r = Math.round(r / step) * step;
    g = Math.round(g / step) * step;
    b = Math.round(b / step) * step;
  }

  if (colorLevels >= 4 && preset !== 'retro-pico') {
    const step = 1 / (colorLevels - 1);
    r = Math.round(r / step) * step;
    g = Math.round(g / step) * step;
    b = Math.round(b / step) * step;
  }

  return [
    srgbByteToLinear(Math.round(r * 255)),
    srgbByteToLinear(Math.round(g * 255)),
    srgbByteToLinear(Math.round(b * 255)),
  ];
}

/**
 * Technique 5: Pro 3D Photo-to-Voxel Sculpture with:
 * - 5 sculptural 3D volume profiles (organic-canopy, ellipsoid, cylindrical, pyramidal, flat-slab)
 * - Optional true 360° radial revolution in voxel space
 * - 3D deterministic organic surface carving
 * - 26-neighbor MagicaVoxel-style per-vertex Ambient Occlusion (with anisotropy-free quad flip)
 * - Micro-bevel gap between blocks, palette presets, and color quantization
 * - 6-neighbor hidden-face culling and optional hollow shell mode
 */
export function buildVoxelSculptGeometry(
  analysis: PhotoAnalysisResult,
  config: Photo3dReconstructionConfig,
): ReconstructedMeshData {
  const { width: imgW, height: imgH, bounds, rgba, alphaMask, depthMap } = analysis;
  const profile = config.voxelProfile ?? 'organic-canopy';
  const symmetry360 = config.voxelSymmetry360 ?? false;
  const depthScale = Math.max(0.25, Math.min(1.8, config.voxelDepthScale ?? 1.0));
  const aoStrength = Math.max(0, Math.min(1.0, config.voxelAoStrength ?? 0.56));
  const bevelGap = Math.max(0, Math.min(0.2, config.voxelBevelGap ?? 0.03));
  const colorLevels = Math.max(0, Math.min(32, Math.round(config.voxelColorLevels ?? 16)));
  const surfaceNoise = Math.max(0, Math.min(1.0, config.voxelSurfaceNoise ?? 0.22));
  const hollowInterior = config.voxelHollowInterior ?? false;
  const palettePreset = config.voxelPalettePreset ?? 'original';

  const resY = Math.max(14, Math.min(64, Math.round(config.voxelResolution)));
  const resX = Math.max(10, Math.min(64, Math.round(resY * analysis.aspectRatio)));
  const baseZRatio = symmetry360
    ? Math.max(0.45, Math.min(1.15, analysis.aspectRatio * depthScale))
    : Math.max(0.16, Math.min(0.95, config.depthStrength * 1.45 * depthScale));
  const resZ = Math.max(5, Math.min(64, Math.round(resY * baseZRatio)));

  const targetH = Math.max(0.3, config.targetHeightMeters);
  const voxelSize = targetH / resY;

  const totalVoxels = resX * resY * resZ;
  const occ = new Uint8Array(totalVoxels);
  const colR = new Float32Array(totalVoxels);
  const colG = new Float32Array(totalVoxels);
  const colB = new Float32Array(totalVoxels);

  const vIdx = (x: number, y: number, z: number) => (z * resY + y) * resX + x;
  const halfZ = (resZ - 1) * 0.5;
  const halfX = (resX - 1) * 0.5;

  if (symmetry360) {
    // True 360° voxel revolution around each horizontal row's silhouette span
    for (let y = 0; y < resY; y++) {
      const ty = 1 - (y + 0.5) / resY;
      const pxY = Math.max(0, Math.min(imgH - 1, Math.round(bounds.minY + ty * (bounds.maxY - bounds.minY))));
      let minRowX = resX;
      let maxRowX = -1;
      for (let x = 0; x < resX; x++) {
        const tx = (x + 0.5) / resX;
        const pxX = Math.max(0, Math.min(imgW - 1, Math.round(bounds.minX + tx * (bounds.maxX - bounds.minX))));
        if (alphaMask[pxY * imgW + pxX]! > 0.34) {
          if (x < minRowX) minRowX = x;
          if (x > maxRowX) maxRowX = x;
        }
      }
      if (maxRowX < minRowX) continue;
      const rowCenterX = (minRowX + maxRowX) * 0.5;
      const rowRadiusX = Math.max(0.65, (maxRowX - minRowX + 1) * 0.5);
      const rowRadiusZ = Math.max(0.65, rowRadiusX * (resZ / Math.max(1, resX)) * depthScale);

      for (let z = 0; z < resZ; z++) {
        const dzNorm = (z - halfZ) / Math.max(0.5, rowRadiusZ);
        for (let x = 0; x < resX; x++) {
          const dxNorm = (x - rowCenterX) / Math.max(0.5, rowRadiusX);
          const radialDist = Math.hypot(dxNorm, dzNorm);
          const noiseDelta =
            surfaceNoise > 0
              ? (deterministicVoxelNoise3(x * 0.7, y * 0.7, z * 0.7) - 0.5) * 0.36 * surfaceNoise
              : 0;
          const threshold =
            profile === 'pyramidal'
              ? Math.abs(dxNorm) + Math.abs(dzNorm)
              : profile === 'flat-slab'
                ? Math.max(Math.abs(dxNorm), Math.abs(dzNorm))
                : radialDist;
          if (threshold > 1.0 + noiseDelta) continue;

          // Sample front silhouette color mirrored across radial angle
          const angle = Math.atan2(dzNorm, dxNorm);
          const uMirror = Math.abs(Math.cos(angle * 0.5));
          const sampleX = Math.round(minRowX + uMirror * (maxRowX - minRowX));
          const tx = (Math.max(0, Math.min(resX - 1, sampleX)) + 0.5) / resX;
          const pxX = Math.max(0, Math.min(imgW - 1, Math.round(bounds.minX + tx * (bounds.maxX - bounds.minX))));
          const pIdx = pxY * imgW + pxX;
          const [rLin, gLin, bLin] = stylizeVoxelSrgb(
            rgba[pIdx * 4]!,
            rgba[pIdx * 4 + 1]!,
            rgba[pIdx * 4 + 2]!,
            colorLevels,
            palettePreset,
          );
          const i = vIdx(x, y, z);
          occ[i] = 1;
          colR[i] = rLin;
          colG[i] = gLin;
          colB[i] = bLin;
        }
      }
    }
  } else {
    for (let y = 0; y < resY; y++) {
      const ty = 1 - (y + 0.5) / resY; // y=0 bottom -> bounds.maxY
      const heightFrac = y / Math.max(1, resY - 1);
      const pxY = Math.max(0, Math.min(imgH - 1, Math.round(bounds.minY + ty * (bounds.maxY - bounds.minY))));
      for (let x = 0; x < resX; x++) {
        const tx = (x + 0.5) / resX;
        const pxX = Math.max(0, Math.min(imgW - 1, Math.round(bounds.minX + tx * (bounds.maxX - bounds.minX))));
        const pIdx = pxY * imgW + pxX;
        if (alphaMask[pIdx]! <= 0.34) continue;

        const dRaw = Math.max(0.1, depthMap[pIdx]!);
        let shapedDepth = dRaw;
        if (profile === 'ellipsoid') {
          shapedDepth = Math.sqrt(Math.max(0.04, dRaw));
        } else if (profile === 'cylindrical') {
          const xNorm = Math.abs((x - halfX) / Math.max(1, halfX));
          shapedDepth = Math.sqrt(Math.max(0.08, 1 - xNorm * xNorm * 0.72)) * (0.45 + dRaw * 0.55);
        } else if (profile === 'pyramidal') {
          shapedDepth = Math.pow(dRaw, 1.35);
        } else if (profile === 'flat-slab') {
          shapedDepth = 0.72 + dRaw * 0.28;
        } else {
          // organic-canopy: fuller rounded mid-crown with tapered roots & natural edge clusters
          const canopyBoost = 0.78 + Math.sin(heightFrac * Math.PI) * 0.32;
          shapedDepth = Math.min(1.0, Math.pow(dRaw, 0.72) * canopyBoost);
        }

        const spanZ = Math.max(0.5, shapedDepth * halfZ);
        const [rLin, gLin, bLin] = stylizeVoxelSrgb(
          rgba[pIdx * 4]!,
          rgba[pIdx * 4 + 1]!,
          rgba[pIdx * 4 + 2]!,
          colorLevels,
          palettePreset,
        );

        for (let z = 0; z < resZ; z++) {
          const distZ = Math.abs(z - halfZ);
          const organicJitter =
            surfaceNoise > 0
              ? (deterministicVoxelNoise3(x * 0.85, y * 0.85, z * 0.85) - 0.5) * 1.45 * surfaceNoise
              : 0;
          if (distZ <= spanZ + organicJitter) {
            const i = vIdx(x, y, z);
            occ[i] = 1;
            // Subtle per-voxel micro-variation so voxel foliage feels alive
            const microVar = 0.95 + deterministicVoxelNoise3(x * 1.7, y * 2.3, z * 1.3) * 0.1;
            colR[i] = Math.min(1, rLin * microVar);
            colG[i] = Math.min(1, gLin * microVar);
            colB[i] = Math.min(1, bLin * microVar);
          }
        }
      }
    }
  }

  // Optional hollow interior pass: keep only surface shell voxels
  if (hollowInterior) {
    const shell = new Uint8Array(occ);
    for (let z = 1; z < resZ - 1; z++) {
      for (let y = 1; y < resY - 1; y++) {
        for (let x = 1; x < resX - 1; x++) {
          const i = vIdx(x, y, z);
          if (!occ[i]) continue;
          if (
            occ[vIdx(x + 1, y, z)] &&
            occ[vIdx(x - 1, y, z)] &&
            occ[vIdx(x, y + 1, z)] &&
            occ[vIdx(x, y - 1, z)] &&
            occ[vIdx(x, y, z + 1)] &&
            occ[vIdx(x, y, z - 1)]
          ) {
            shell[i] = 0;
          }
        }
      }
    }
    occ.set(shell);
  }

  const posList: number[] = [];
  const normList: number[] = [];
  const uvList: number[] = [];
  const colorList: number[] = [];
  const idxList: number[] = [];

  const isOccupied = (x: number, y: number, z: number): boolean => {
    if (x < 0 || x >= resX || y < 0 || y >= resY || z < 0 || z >= resZ) return false;
    return occ[vIdx(x, y, z)] === 1;
  };

  interface VoxelFaceSpec {
    dir: readonly [number, number, number];
    uAxis: readonly [number, number, number];
    vAxis: readonly [number, number, number];
    corners: readonly (readonly [number, number, number])[];
    cornerUvSign: readonly (readonly [number, number])[];
    shade: number;
  }

  const faces: readonly VoxelFaceSpec[] = [
    {
      dir: [1, 0, 0],
      uAxis: [0, 0, -1],
      vAxis: [0, 1, 0],
      corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]],
      cornerUvSign: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
      shade: 0.94,
    },
    {
      dir: [-1, 0, 0],
      uAxis: [0, 0, 1],
      vAxis: [0, 1, 0],
      corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
      cornerUvSign: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
      shade: 0.88,
    },
    {
      dir: [0, 1, 0],
      uAxis: [1, 0, 0],
      vAxis: [0, 0, -1],
      corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]],
      cornerUvSign: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
      shade: 1.06,
    },
    {
      dir: [0, -1, 0],
      uAxis: [1, 0, 0],
      vAxis: [0, 0, 1],
      corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
      cornerUvSign: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
      shade: 0.72,
    },
    {
      dir: [0, 0, 1],
      uAxis: [1, 0, 0],
      vAxis: [0, 1, 0],
      corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
      cornerUvSign: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
      shade: 1.0,
    },
    {
      dir: [0, 0, -1],
      uAxis: [-1, 0, 0],
      vAxis: [0, 1, 0],
      corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]],
      cornerUvSign: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
      shade: 0.9,
    },
  ];

  const inset = bevelGap * 0.5;
  const span = 1 - bevelGap;

  for (let z = 0; z < resZ; z++) {
    for (let y = 0; y < resY; y++) {
      for (let x = 0; x < resX; x++) {
        const i = vIdx(x, y, z);
        if (!occ[i]) continue;
        const r = colR[i]!;
        const g = colG[i]!;
        const b = colB[i]!;

        for (const face of faces) {
          const [dx, dy, dz] = face.dir;
          const nx = x + dx;
          const ny = y + dy;
          const nz = z + dz;
          if (!bevelGap && isOccupied(nx, ny, nz)) continue;
          if (bevelGap > 0 && isOccupied(nx, ny, nz)) continue;

          const base = posList.length / 3;
          const cornerAo: [number, number, number, number] = [1, 1, 1, 1];

          for (let c = 0; c < 4; c++) {
            const [cx, cy, cz] = face.corners[c]!;
            const [su, sv] = face.cornerUvSign[c]!;
            // 26-neighbor MagicaVoxel corner AO sampling in the outward neighbor plane
            let aoFactor = 1.0;
            if (aoStrength > 0.001) {
              const s1 = isOccupied(
                nx + face.uAxis[0] * su,
                ny + face.uAxis[1] * su,
                nz + face.uAxis[2] * su,
              )
                ? 1
                : 0;
              const s2 = isOccupied(
                nx + face.vAxis[0] * sv,
                ny + face.vAxis[1] * sv,
                nz + face.vAxis[2] * sv,
              )
                ? 1
                : 0;
              const cr = isOccupied(
                nx + face.uAxis[0] * su + face.vAxis[0] * sv,
                ny + face.uAxis[1] * su + face.vAxis[1] * sv,
                nz + face.uAxis[2] * su + face.vAxis[2] * sv,
              )
                ? 1
                : 0;
              const occLevel = s1 && s2 ? 3 : s1 + s2 + cr; // 0..3
              aoFactor = 1 - (occLevel / 3) * 0.55 * aoStrength;
            }
            cornerAo[c] = aoFactor;

            const px = (x + inset + cx * span) * voxelSize;
            const py = (y + inset + cy * span) * voxelSize;
            const pz = (z + inset + cz * span) * voxelSize;
            posList.push(px, py, pz);
            normList.push(dx, dy, dz);
            uvList.push(c === 1 || c === 2 ? 1 : 0, c >= 2 ? 1 : 0);
            const shade = face.shade * aoFactor;
            colorList.push(
              Math.min(1, r * shade),
              Math.min(1, g * shade),
              Math.min(1, b * shade),
            );
          }

          // Flip quad diagonal when opposing AO sum is stronger to prevent shading artifacts
          if (cornerAo[0] + cornerAo[2] > cornerAo[1] + cornerAo[3]) {
            idxList.push(base, base + 1, base + 2, base, base + 2, base + 3);
          } else {
            idxList.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
          }
        }
      }
    }
  }

  return finalizeGroundedMesh(
    new Float32Array(posList),
    new Float32Array(uvList),
    new Uint32Array(idxList),
    new Float32Array(normList),
    new Float32Array(colorList),
  );
}
