import { applyAlphaBleedAndOutline, computeSobelNormalsFromHeight } from '../photo3d/image-analysis';
import type { ReconstructedMeshData } from '../photo3d/reconstruct-geometry';
import type { OrthoWorldSpaceBounds, PreparedOrthoView } from './ortho-reconstruct';

export interface BakedOrthoTextureMaps {
  width: number;
  height: number;
  /** Straight sRGB Albedo RGBA atlas ready for Canvas/DataTexture & PNG export. */
  albedoRgba: Uint8ClampedArray;
  /** Tangent/surface normal map derived from projected multi-view shading relief. */
  normalRgba: Uint8ClampedArray;
  /** Roughness map RGBA derived from luminance micro-contrast. */
  roughnessRgba: Uint8ClampedArray;
}

export interface UnwrappedOrthoMeshResult {
  mesh: ReconstructedMeshData;
  maps: BakedOrthoTextureMaps;
}

/**
 * Unwraps any reconstructed 3D triangle mesh into a non-overlapping 6-face Tri-Planar / Box UV Atlas
 * arranged on a 3×2 tile grid:
 *   Tile (0,0): +Z Front   | Tile (1,0): -Z Back  | Tile (2,0): +X Right
 *   Tile (0,1): -X Left    | Tile (1,1): +Y Top   | Tile (2,1): -Y Bottom
 *
 * Splits shared vertices across tile seams so UV islands never stretch or overlap.
 */
export function packBoxProjectionUvs(
  mesh: ReconstructedMeshData,
  bounds: OrthoWorldSpaceBounds,
): ReconstructedMeshData {
  const triCount = Math.floor(mesh.indices.length / 3);
  const outPositions = new Float32Array(triCount * 9);
  const outNormals = new Float32Array(triCount * 9);
  const outUvs = new Float32Array(triCount * 6);
  const outIndices = new Uint32Array(triCount * 3);

  const R = Math.max(0.25, bounds.orthoRadius);
  // Recover vertical shift applied when grounding bottom to y = 0
  const centerY = (mesh.bounds.min[1] + mesh.bounds.max[1]) * 0.5;
  const centerX = (mesh.bounds.min[0] + mesh.bounds.max[0]) * 0.5;
  const centerZ = (mesh.bounds.min[2] + mesh.bounds.max[2]) * 0.5;
  const spanScale = Math.max(R, (mesh.bounds.dimensions[0] + mesh.bounds.dimensions[1] + mesh.bounds.dimensions[2]) * 0.22);

  const pad = 0.03;
  const tileW = 1 / 3;
  const tileH = 1 / 2;

  for (let t = 0; t < triCount; t++) {
    const ia = mesh.indices[t * 3]!;
    const ib = mesh.indices[t * 3 + 1]!;
    const ic = mesh.indices[t * 3 + 2]!;

    // Determine dominant face axis from triangle average normal
    const fnx = (mesh.normals[ia * 3]! + mesh.normals[ib * 3]! + mesh.normals[ic * 3]!) / 3;
    const fny = (mesh.normals[ia * 3 + 1]! + mesh.normals[ib * 3 + 1]! + mesh.normals[ic * 3 + 1]!) / 3;
    const fnz = (mesh.normals[ia * 3 + 2]! + mesh.normals[ib * 3 + 2]! + mesh.normals[ic * 3 + 2]!) / 3;

    const ax = Math.abs(fnx);
    const ay = Math.abs(fny);
    const az = Math.abs(fnz);

    let tileCol = 0;
    let tileRow = 0;
    let axisMode: 'z+' | 'z-' | 'x+' | 'x-' | 'y+' | 'y-' = 'z+';

    if (az >= ax && az >= ay) {
      if (fnz >= 0) {
        tileCol = 0; tileRow = 0; axisMode = 'z+';
      } else {
        tileCol = 1; tileRow = 0; axisMode = 'z-';
      }
    } else if (ax >= ay) {
      if (fnx >= 0) {
        tileCol = 2; tileRow = 0; axisMode = 'x+';
      } else {
        tileCol = 0; tileRow = 1; axisMode = 'x-';
      }
    } else if (fny >= 0) {
      tileCol = 1; tileRow = 1; axisMode = 'y+';
    } else {
      tileCol = 2; tileRow = 1; axisMode = 'y-';
    }

    const triVerts = [ia, ib, ic];
    for (let k = 0; k < 3; k++) {
      const srcV = triVerts[k]!;
      const dstV = t * 3 + k;
      const px = mesh.positions[srcV * 3]!;
      const py = mesh.positions[srcV * 3 + 1]!;
      const pz = mesh.positions[srcV * 3 + 2]!;
      outPositions[dstV * 3] = px;
      outPositions[dstV * 3 + 1] = py;
      outPositions[dstV * 3 + 2] = pz;

      outNormals[dstV * 3] = mesh.normals[srcV * 3]!;
      outNormals[dstV * 3 + 1] = mesh.normals[srcV * 3 + 1]!;
      outNormals[dstV * 3 + 2] = mesh.normals[srcV * 3 + 2]!;

      const lx = (px - centerX) / spanScale;
      const ly = (py - centerY) / spanScale;
      const lz = (pz - centerZ) / spanScale;

      let localU = 0.5;
      let localV = 0.5;
      if (axisMode === 'z+') {
        localU = lx * 0.5 + 0.5;
        localV = ly * 0.5 + 0.5;
      } else if (axisMode === 'z-') {
        localU = -lx * 0.5 + 0.5;
        localV = ly * 0.5 + 0.5;
      } else if (axisMode === 'x+') {
        localU = -lz * 0.5 + 0.5;
        localV = ly * 0.5 + 0.5;
      } else if (axisMode === 'x-') {
        localU = lz * 0.5 + 0.5;
        localV = ly * 0.5 + 0.5;
      } else if (axisMode === 'y+') {
        localU = lx * 0.5 + 0.5;
        localV = -lz * 0.5 + 0.5;
      } else {
        localU = lx * 0.5 + 0.5;
        localV = lz * 0.5 + 0.5;
      }

      const clampedU = Math.max(pad, Math.min(1 - pad, localU));
      const clampedV = Math.max(pad, Math.min(1 - pad, localV));
      outUvs[dstV * 2] = (tileCol + clampedU) * tileW;
      outUvs[dstV * 2 + 1] = (tileRow + clampedV) * tileH;
      outIndices[dstV] = dstV;
    }
  }

  return {
    positions: outPositions,
    normals: outNormals,
    uvs: outUvs,
    indices: outIndices,
    triangleCount: triCount,
    bounds: mesh.bounds,
  };
}

function projectPointToOrthoColor(
  views: readonly PreparedOrthoView[],
  pxNorm: number,
  pyNorm: number,
  pzNorm: number,
  nx: number,
  ny: number,
  nz: number,
): [number, number, number] {
  let rAcc = 0;
  let gAcc = 0;
  let bAcc = 0;
  let wAcc = 0;

  for (let i = 0; i < views.length; i++) {
    const view = views[i]!;
    const ndv = nx * view.dir[0] + ny * view.dir[1] + nz * view.dir[2];
    if (ndv <= 0.02) continue;

    const uNorm = pxNorm * view.right[0] + pyNorm * view.right[1] + pzNorm * view.right[2];
    const vNorm = pxNorm * view.up[0] + pyNorm * view.up[1] + pzNorm * view.up[2];
    const fx = (uNorm * 0.5 + 0.5) * (view.width - 1);
    const fy = (0.5 - vNorm * 0.5) * (view.height - 1);
    if (fx < 0 || fx > view.width - 1 || fy < 0 || fy > view.height - 1) continue;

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
    if (alpha < 0.08) continue;

    // Depth visibility bonus prefers the view whose estimated depth surface matches this 3D point closely
    const coordDir = pxNorm * view.dir[0] + pyNorm * view.dir[1] + pzNorm * view.dir[2];
    const surfDir = view.surfaceDepthSigned[i00]!;
    const depthFit = surfDir > -1.5 ? Math.exp(-Math.abs(coordDir - surfDir) * 2.4) : 0.45;
    const weight = ndv * ndv * ndv * alpha * (0.35 + 0.65 * depthFit);

    const r =
      view.rgba[i00 * 4]! * w00 +
      view.rgba[i10 * 4]! * w10 +
      view.rgba[i01 * 4]! * w01 +
      view.rgba[i11 * 4]! * w11;
    const g =
      view.rgba[i00 * 4 + 1]! * w00 +
      view.rgba[i10 * 4 + 1]! * w10 +
      view.rgba[i01 * 4 + 1]! * w01 +
      view.rgba[i11 * 4 + 1]! * w11;
    const b =
      view.rgba[i00 * 4 + 2]! * w00 +
      view.rgba[i10 * 4 + 2]! * w10 +
      view.rgba[i01 * 4 + 2]! * w01 +
      view.rgba[i11 * 4 + 2]! * w11;

    rAcc += r * weight;
    gAcc += g * weight;
    bAcc += b * weight;
    wAcc += weight;
  }

  if (wAcc < 1e-5) {
    // Fallback to nearest view even with gentle angle so no texel is ever black
    for (let i = 0; i < views.length; i++) {
      const view = views[i]!;
      const uNorm = pxNorm * view.right[0] + pyNorm * view.right[1] + pzNorm * view.right[2];
      const vNorm = pxNorm * view.up[0] + pyNorm * view.up[1] + pzNorm * view.up[2];
      const ix = Math.max(0, Math.min(view.width - 1, Math.round((uNorm * 0.5 + 0.5) * (view.width - 1))));
      const iy = Math.max(0, Math.min(view.height - 1, Math.round((0.5 - vNorm * 0.5) * (view.height - 1))));
      const idx = iy * view.width + ix;
      const a = view.alphaMask[idx]!;
      if (a > 0.1) {
        rAcc += view.rgba[idx * 4]! * a;
        gAcc += view.rgba[idx * 4 + 1]! * a;
        bAcc += view.rgba[idx * 4 + 2]! * a;
        wAcc += a;
      }
    }
  }

  if (wAcc < 1e-5) return [98, 128, 86];
  return [
    Math.max(0, Math.min(255, Math.round(rAcc / wAcc))),
    Math.max(0, Math.min(255, Math.round(gAcc / wAcc))),
    Math.max(0, Math.min(255, Math.round(bAcc / wAcc))),
  ];
}

/**
 * Software barycentric UV rasterizer that projects ALL captured orthogonal photos onto the
 * unwrapped 3D mesh atlas, synthesizing synchronized Albedo, Normal, and Roughness texture maps.
 */
export function bakeOrthoProjectedTextureAtlas(
  rawMesh: ReconstructedMeshData,
  views: readonly PreparedOrthoView[],
  bounds: OrthoWorldSpaceBounds,
  atlasSize: number,
): UnwrappedOrthoMeshResult {
  const size = Math.max(256, Math.min(1024, Math.round(atlasSize)));
  const unwrapped = packBoxProjectionUvs(rawMesh, bounds);
  const albedoRaw = new Uint8ClampedArray(size * size * 4);
  const heightMap = new Float32Array(size * size);

  const R = Math.max(0.25, bounds.orthoRadius);
  const meshCenterY = (unwrapped.bounds.min[1] + unwrapped.bounds.max[1]) * 0.5;
  const triCount = unwrapped.triangleCount;

  for (let t = 0; t < triCount; t++) {
    const i0 = unwrapped.indices[t * 3]!;
    const i1 = unwrapped.indices[t * 3 + 1]!;
    const i2 = unwrapped.indices[t * 3 + 2]!;

    // Convert UV [0..1] to pixel space (top-left origin matches HTML Canvas / Three.js flipY=true)
    const u0 = unwrapped.uvs[i0 * 2]! * (size - 1);
    const v0 = (1 - unwrapped.uvs[i0 * 2 + 1]!) * (size - 1);
    const u1 = unwrapped.uvs[i1 * 2]! * (size - 1);
    const v1 = (1 - unwrapped.uvs[i1 * 2 + 1]!) * (size - 1);
    const u2 = unwrapped.uvs[i2 * 2]! * (size - 1);
    const v2 = (1 - unwrapped.uvs[i2 * 2 + 1]!) * (size - 1);

    const minX = Math.max(0, Math.floor(Math.min(u0, u1, u2)));
    const maxX = Math.min(size - 1, Math.ceil(Math.max(u0, u1, u2)));
    const minY = Math.max(0, Math.floor(Math.min(v0, v1, v2)));
    const maxY = Math.min(size - 1, Math.ceil(Math.max(v0, v1, v2)));

    const denom = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
    if (Math.abs(denom) < 1e-6) continue;
    const invDenom = 1 / denom;

    const p0x = unwrapped.positions[i0 * 3]!;
    const p0y = unwrapped.positions[i0 * 3 + 1]!;
    const p0z = unwrapped.positions[i0 * 3 + 2]!;
    const p1x = unwrapped.positions[i1 * 3]!;
    const p1y = unwrapped.positions[i1 * 3 + 1]!;
    const p1z = unwrapped.positions[i1 * 3 + 2]!;
    const p2x = unwrapped.positions[i2 * 3]!;
    const p2y = unwrapped.positions[i2 * 3 + 1]!;
    const p2z = unwrapped.positions[i2 * 3 + 2]!;

    const n0x = unwrapped.normals[i0 * 3]!;
    const n0y = unwrapped.normals[i0 * 3 + 1]!;
    const n0z = unwrapped.normals[i0 * 3 + 2]!;
    const n1x = unwrapped.normals[i1 * 3]!;
    const n1y = unwrapped.normals[i1 * 3 + 1]!;
    const n1z = unwrapped.normals[i1 * 3 + 2]!;
    const n2x = unwrapped.normals[i2 * 3]!;
    const n2y = unwrapped.normals[i2 * 3 + 1]!;
    const n2z = unwrapped.normals[i2 * 3 + 2]!;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const w0 = ((v1 - v2) * (x - u2) + (u2 - u1) * (y - v2)) * invDenom;
        const w1 = ((v2 - v0) * (x - u2) + (u0 - u2) * (y - v2)) * invDenom;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;

        const px = p0x * w0 + p1x * w1 + p2x * w2;
        const py = p0y * w0 + p1y * w1 + p2y * w2;
        const pz = p0z * w0 + p1z * w1 + p2z * w2;

        const nx = n0x * w0 + n1x * w1 + n2x * w2;
        const ny = n0y * w0 + n1y * w1 + n2y * w2;
        const nz = n0z * w0 + n1z * w1 + n2z * w2;
        const nLen = Math.hypot(nx, ny, nz) || 1;

        const pxNorm = px / R;
        const pyNorm = (py - meshCenterY) / R;
        const pzNorm = pz / R;

        const [r, g, b] = projectPointToOrthoColor(
          views,
          pxNorm,
          pyNorm,
          pzNorm,
          nx / nLen,
          ny / nLen,
          nz / nLen,
        );

        const pixIdx = y * size + x;
        const o = pixIdx * 4;
        albedoRaw[o] = r;
        albedoRaw[o + 1] = g;
        albedoRaw[o + 2] = b;
        albedoRaw[o + 3] = 255;
        heightMap[pixIdx] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      }
    }
  }

  // Dilate UV island borders so bilinear filtering never shows dark seams
  const albedoRgba = applyAlphaBleedAndOutline(albedoRaw, size, size, 6, 0);
  // Make dilated background opaque too for clean solid export
  for (let i = 0; i < size * size; i++) {
    const o = i * 4;
    if (albedoRgba[o + 3]! === 0) {
      albedoRgba[o] = 92;
      albedoRgba[o + 1] = 114;
      albedoRgba[o + 2] = 82;
      albedoRgba[o + 3] = 255;
    } else {
      albedoRgba[o + 3] = 255;
    }
  }

  const normalRgba = computeSobelNormalsFromHeight(heightMap, size, size, 2.2);
  const roughnessRgba = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const lum = heightMap[i]!;
    // Organic botanical matte-satin roughness range [0.68..0.92]
    const rough = Math.round((0.90 - lum * 0.22) * 255);
    const o = i * 4;
    roughnessRgba[o] = rough;
    roughnessRgba[o + 1] = rough;
    roughnessRgba[o + 2] = rough;
    roughnessRgba[o + 3] = 255;
  }

  return {
    mesh: unwrapped,
    maps: {
      width: size,
      height: size,
      albedoRgba,
      normalRgba,
      roughnessRgba,
    },
  };
}
