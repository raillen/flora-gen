/**
 * Organic 3D surface generation, Parallel Transport Frame (PTF) tubular sweeps,
 * area-weighted smooth normals, per-vertex tangent generation, and topology validation.
 *
 * Pure geometry module: zero DOM and zero Three.js dependencies.
 */

import type { MeshBuffers, PlantMeshBuffers } from './mesh';
import {
  TAU,
  clamp,
  crossProduct,
  dotProduct,
  lerp,
  mixVectors,
  normalizeVector,
  subtractVectors,
} from './vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from './vector';

export interface MeshTopologyReport {
  readonly valid: boolean;
  readonly vertexCount: number;
  readonly triangleCount: number;
  readonly degenerateTriangleCount: number;
  readonly nonFiniteValueCount: number;
  readonly outOfRangeIndexCount: number;
  readonly nonUnitNormalCount: number;
  readonly errors: readonly string[];
}

export interface ParallelTransportTubeOptions {
  readonly points: readonly ReadonlyVector3Tuple[];
  readonly radii: readonly number[];
  readonly radialSegments: number;
  readonly colorStart: ReadonlyVector3Tuple;
  readonly colorEnd: ReadonlyVector3Tuple;
  readonly windStart?: number;
  readonly windEnd?: number;
  /** Optional radial lobe/flute count (e.g. cactus ribs or fluted roots). Defaults to 0. */
  readonly fluteCount?: number;
  /** Radial flute amplitude fraction in [0, 0.4]. Defaults to 0. */
  readonly fluteDepth?: number;
  /** Optional twist in radians from base to tip. */
  readonly twistRadians?: number;
  readonly capStart?: boolean;
  readonly capEnd?: boolean;
}

/**
 * Generates a twist-free tubular mesh along an arbitrary 3D polyline using Bishop Parallel
 * Transport Frames (PTF), supporting fluted cross-sections, wind weights, and clean UVs.
 */
export function appendParallelTransportTube(
  mesh: MeshBuffers,
  options: ParallelTransportTubeOptions,
): void {
  const { points, radii } = options;
  const ringCount = Math.min(points.length, radii.length);
  if (ringCount < 2) return;

  const sides = Math.max(3, Math.round(options.radialSegments));
  const fluteCount = Math.max(0, Math.round(options.fluteCount ?? 0));
  const fluteDepth = clamp(options.fluteDepth ?? 0, 0, 0.4);
  const twistTotal = options.twistRadians ?? 0;
  const windStart = clamp(options.windStart ?? 0, 0, 1);
  const windEnd = clamp(options.windEnd ?? 0.35, 0, 1);

  // Compute tangents & arc lengths
  const tangents: Vector3Tuple[] = [];
  const arcLengths: number[] = [0];
  let totalLen = 0;

  for (let i = 0; i < ringCount; i += 1) {
    const prev = points[Math.max(0, i - 1)]!;
    const next = points[Math.min(ringCount - 1, i + 1)]!;
    const diff = subtractVectors(next, prev);
    const len = Math.hypot(diff[0], diff[1], diff[2]);
    tangents.push(len > 1e-8 ? [diff[0] / len, diff[1] / len, diff[2] / len] : [0, 1, 0]);
    if (i > 0) {
      const seg = subtractVectors(points[i]!, points[i - 1]!);
      totalLen += Math.hypot(seg[0], seg[1], seg[2]);
      arcLengths.push(totalLen);
    }
  }

  // Initial orthonormal frame via Parallel Transport
  const t0 = tangents[0]!;
  const ref: Vector3Tuple = Math.abs(t0[1]) > 0.92 ? [1, 0, 0] : [0, 1, 0];
  let normalAxis = normalizeVector(crossProduct(ref, t0));
  let binormalAxis = normalizeVector(crossProduct(t0, normalAxis));

  const startVertex = mesh.positions.length / 3;
  const ringStride = sides + 1;

  for (let i = 0; i < ringCount; i += 1) {
    const tCurr = tangents[i]!;
    if (i > 0) {
      const tPrev = tangents[i - 1]!;
      const axisRaw = crossProduct(tPrev, tCurr);
      const sinTheta = Math.hypot(axisRaw[0], axisRaw[1], axisRaw[2]);
      const cosTheta = clamp(dotProduct(tPrev, tCurr), -1, 1);
      if (sinTheta > 1e-6) {
        const rotAxis: Vector3Tuple = [axisRaw[0] / sinTheta, axisRaw[1] / sinTheta, axisRaw[2] / sinTheta];
        const angle = Math.atan2(sinTheta, cosTheta);
        const c = Math.cos(angle);
        const s = Math.sin(angle);
        const kDotN = dotProduct(rotAxis, normalAxis);
        const kCrossN = crossProduct(rotAxis, normalAxis);
        normalAxis = normalizeVector([
          normalAxis[0] * c + kCrossN[0] * s + rotAxis[0] * kDotN * (1 - c),
          normalAxis[1] * c + kCrossN[1] * s + rotAxis[1] * kDotN * (1 - c),
          normalAxis[2] * c + kCrossN[2] * s + rotAxis[2] * kDotN * (1 - c),
        ]);
      }
      // Re-orthogonalize against current tangent
      const proj = dotProduct(normalAxis, tCurr);
      normalAxis = normalizeVector([
        normalAxis[0] - tCurr[0] * proj,
        normalAxis[1] - tCurr[1] * proj,
        normalAxis[2] - tCurr[2] * proj,
      ]);
      binormalAxis = normalizeVector(crossProduct(tCurr, normalAxis));
    }

    const frac = ringCount === 1 ? 0 : i / (ringCount - 1);
    const vCoord = totalLen > 1e-5 ? arcLengths[i]! / Math.max(0.05, totalLen) : frac;
    const center = points[i]!;
    const baseR = Math.max(0.0008, radii[i]!);
    const color = mixVectors(options.colorStart, options.colorEnd, frac);
    const wind = lerp(windStart, windEnd, frac);
    const twist = twistTotal * frac;

    for (let s = 0; s <= sides; s += 1) {
      const u = s / sides;
      const theta = u * TAU + twist;
      const fluteMod = fluteCount > 0 ? 1 + fluteDepth * Math.cos(theta * fluteCount) : 1;
      const r = baseR * fluteMod;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      const radialDir = normalizeVector([
        normalAxis[0] * cosT + binormalAxis[0] * sinT,
        normalAxis[1] * cosT + binormalAxis[1] * sinT,
        normalAxis[2] * cosT + binormalAxis[2] * sinT,
      ]);

      mesh.positions.push(
        center[0] + radialDir[0] * r,
        center[1] + radialDir[1] * r,
        center[2] + radialDir[2] * r,
      );
      mesh.normals.push(radialDir[0], radialDir[1], radialDir[2]);
      mesh.uvs.push(u, vCoord);
      mesh.colors.push(color[0], color[1], color[2]);
      mesh.weights.push(wind);
    }
  }

  for (let i = 0; i < ringCount - 1; i += 1) {
    const rowA = startVertex + i * ringStride;
    const rowB = rowA + ringStride;
    for (let s = 0; s < sides; s += 1) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      mesh.indices.push(a, c, b, b, c, d);
    }
  }

  if (options.capStart) {
    const p0 = points[0]!;
    const n0: Vector3Tuple = [-t0[0], -t0[1], -t0[2]];
    const capCenterIdx = mesh.positions.length / 3;
    mesh.positions.push(p0[0], p0[1], p0[2]);
    mesh.normals.push(n0[0], n0[1], n0[2]);
    mesh.uvs.push(0.5, 0);
    mesh.colors.push(options.colorStart[0], options.colorStart[1], options.colorStart[2]);
    mesh.weights.push(windStart);
    for (let s = 0; s < sides; s += 1) {
      mesh.indices.push(capCenterIdx, startVertex + s + 1, startVertex + s);
    }
  }

  if (options.capEnd) {
    const lastIdx = ringCount - 1;
    const pEnd = points[lastIdx]!;
    const nEnd = tangents[lastIdx]!;
    const lastRow = startVertex + lastIdx * ringStride;
    const capCenterIdx = mesh.positions.length / 3;
    mesh.positions.push(pEnd[0], pEnd[1], pEnd[2]);
    mesh.normals.push(nEnd[0], nEnd[1], nEnd[2]);
    mesh.uvs.push(0.5, 1);
    mesh.colors.push(options.colorEnd[0], options.colorEnd[1], options.colorEnd[2]);
    mesh.weights.push(windEnd);
    for (let s = 0; s < sides; s += 1) {
      mesh.indices.push(capCenterIdx, lastRow + s, lastRow + s + 1);
    }
  }
}

/** Recomputes smooth area-weighted vertex normals in place for an indexed `MeshBuffers`. */
export function recomputeSmoothNormals(mesh: MeshBuffers): void {
  const vertexCount = mesh.positions.length / 3;
  const acc = new Float64Array(vertexCount * 3);

  for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
    const ia = mesh.indices[i]!;
    const ib = mesh.indices[i + 1]!;
    const ic = mesh.indices[i + 2]!;
    if (ia >= vertexCount || ib >= vertexCount || ic >= vertexCount) continue;

    const ax = mesh.positions[ia * 3]!;
    const ay = mesh.positions[ia * 3 + 1]!;
    const az = mesh.positions[ia * 3 + 2]!;
    const abx = mesh.positions[ib * 3]! - ax;
    const aby = mesh.positions[ib * 3 + 1]! - ay;
    const abz = mesh.positions[ib * 3 + 2]! - az;
    const acx = mesh.positions[ic * 3]! - ax;
    const acy = mesh.positions[ic * 3 + 1]! - ay;
    const acz = mesh.positions[ic * 3 + 2]! - az;

    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;

    for (const v of [ia, ib, ic]) {
      const o = v * 3;
      acc[o] = acc[o]! + nx;
      acc[o + 1] = acc[o + 1]! + ny;
      acc[o + 2] = acc[o + 2]! + nz;
    }
  }

  mesh.normals.length = vertexCount * 3;
  for (let v = 0; v < vertexCount; v += 1) {
    const o = v * 3;
    const nx = acc[o]!;
    const ny = acc[o + 1]!;
    const nz = acc[o + 2]!;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-10) {
      mesh.normals[o] = nx / len;
      mesh.normals[o + 1] = ny / len;
      mesh.normals[o + 2] = nz / len;
    } else {
      mesh.normals[o] = 0;
      mesh.normals[o + 1] = 1;
      mesh.normals[o + 2] = 0;
    }
  }
}

/**
 * Computes Lengyel per-vertex tangent vectors (`Float32Array` of length `vertexCount * 4` as `[tx, ty, tz, w]`)
 * directly from indexed positions, normals, and UVs (compatible with glTF 2.0 `TANGENT` attribute).
 */
export function computeVertexTangents(mesh: MeshBuffers): Float32Array {
  const vertexCount = mesh.positions.length / 3;
  const tan1 = new Float64Array(vertexCount * 3);
  const tan2 = new Float64Array(vertexCount * 3);

  for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
    const i1 = mesh.indices[i]!;
    const i2 = mesh.indices[i + 1]!;
    const i3 = mesh.indices[i + 2]!;
    if (i1 >= vertexCount || i2 >= vertexCount || i3 >= vertexCount) continue;

    const x1 = mesh.positions[i2 * 3]! - mesh.positions[i1 * 3]!;
    const y1 = mesh.positions[i2 * 3 + 1]! - mesh.positions[i1 * 3 + 1]!;
    const z1 = mesh.positions[i2 * 3 + 2]! - mesh.positions[i1 * 3 + 2]!;
    const x2 = mesh.positions[i3 * 3]! - mesh.positions[i1 * 3]!;
    const y2 = mesh.positions[i3 * 3 + 1]! - mesh.positions[i1 * 3 + 1]!;
    const z2 = mesh.positions[i3 * 3 + 2]! - mesh.positions[i1 * 3 + 2]!;

    const s1 = mesh.uvs[i2 * 2]! - mesh.uvs[i1 * 2]!;
    const t1 = mesh.uvs[i2 * 2 + 1]! - mesh.uvs[i1 * 2 + 1]!;
    const s2 = mesh.uvs[i3 * 2]! - mesh.uvs[i1 * 2]!;
    const t2 = mesh.uvs[i3 * 2 + 1]! - mesh.uvs[i1 * 2 + 1]!;

    const denom = s1 * t2 - s2 * t1;
    if (Math.abs(denom) < 1e-10) continue;
    const inv = 1 / denom;

    const sdirX = (t2 * x1 - t1 * x2) * inv;
    const sdirY = (t2 * y1 - t1 * y2) * inv;
    const sdirZ = (t2 * z1 - t1 * z2) * inv;

    const tdirX = (s1 * x2 - s2 * x1) * inv;
    const tdirY = (s1 * y2 - s2 * y1) * inv;
    const tdirZ = (s1 * z2 - s2 * z1) * inv;

    for (const v of [i1, i2, i3]) {
      const o = v * 3;
      tan1[o] = tan1[o]! + sdirX;
      tan1[o + 1] = tan1[o + 1]! + sdirY;
      tan1[o + 2] = tan1[o + 2]! + sdirZ;
      tan2[o] = tan2[o]! + tdirX;
      tan2[o + 1] = tan2[o + 1]! + tdirY;
      tan2[o + 2] = tan2[o + 2]! + tdirZ;
    }
  }

  const tangents = new Float32Array(vertexCount * 4);
  for (let v = 0; v < vertexCount; v += 1) {
    const o3 = v * 3;
    const o4 = v * 4;
    const nx = mesh.normals[o3] ?? 0;
    const ny = mesh.normals[o3 + 1] ?? 1;
    const nz = mesh.normals[o3 + 2] ?? 0;
    const tx = tan1[o3]!;
    const ty = tan1[o3 + 1]!;
    const tz = tan1[o3 + 2]!;

    // Gram-Schmidt orthogonalize
    const ndt = nx * tx + ny * ty + nz * tz;
    let ox = tx - nx * ndt;
    let oy = ty - ny * ndt;
    let oz = tz - nz * ndt;
    const len = Math.hypot(ox, oy, oz);
    if (len > 1e-8) {
      ox /= len;
      oy /= len;
      oz /= len;
    } else {
      const fallback = Math.abs(ny) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const ortho = normalizeVector(crossProduct(fallback as Vector3Tuple, [nx, ny, nz]));
      ox = ortho[0];
      oy = ortho[1];
      oz = ortho[2];
    }

    const cx = ny * tz - nz * ty;
    const cy = nz * tx - nx * tz;
    const cz = nx * ty - ny * tx;
    const handedness = cx * tan2[o3]! + cy * tan2[o3 + 1]! + cz * tan2[o3 + 2]! < 0 ? -1 : 1;

    tangents[o4] = ox;
    tangents[o4 + 1] = oy;
    tangents[o4 + 2] = oz;
    tangents[o4 + 3] = handedness;
  }

  return tangents;
}

/** Validates numerical & topological invariants of a `MeshBuffers` before GPU upload or GLB export. */
export function validateMeshBuffers(mesh: MeshBuffers | PlantMeshBuffers): MeshTopologyReport {
  const errors: string[] = [];
  const vertexCount = Math.floor(mesh.positions.length / 3);
  const triangleCount = Math.floor(mesh.indices.length / 3);
  let nonFiniteValueCount = 0;
  let outOfRangeIndexCount = 0;
  let degenerateTriangleCount = 0;
  let nonUnitNormalCount = 0;

  if (mesh.positions.length % 3 !== 0) errors.push('positions.length não é múltiplo de 3.');
  if (mesh.normals.length !== mesh.positions.length) errors.push('normals.length diverge de positions.length.');
  if (mesh.uvs.length !== vertexCount * 2) errors.push('uvs.length diverge de vertexCount * 2.');
  if (mesh.indices.length % 3 !== 0) errors.push('indices.length não é múltiplo de 3.');

  for (let i = 0; i < mesh.positions.length; i += 1) {
    if (!Number.isFinite(mesh.positions[i]!)) nonFiniteValueCount += 1;
  }
  for (let i = 0; i < mesh.normals.length; i += 1) {
    if (!Number.isFinite(mesh.normals[i]!)) nonFiniteValueCount += 1;
  }
  for (let i = 0; i < mesh.uvs.length; i += 1) {
    if (!Number.isFinite(mesh.uvs[i]!)) nonFiniteValueCount += 1;
  }

  for (let v = 0; v < vertexCount; v += 1) {
    const o = v * 3;
    const len = Math.hypot(mesh.normals[o] ?? 0, mesh.normals[o + 1] ?? 0, mesh.normals[o + 2] ?? 0);
    if (!Number.isFinite(len) || Math.abs(len - 1) > 0.05) {
      nonUnitNormalCount += 1;
    }
  }

  for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
    const a = mesh.indices[i]!;
    const b = mesh.indices[i + 1]!;
    const c = mesh.indices[i + 2]!;
    if (a < 0 || b < 0 || c < 0 || a >= vertexCount || b >= vertexCount || c >= vertexCount) {
      outOfRangeIndexCount += 1;
      continue;
    }
    const ax = mesh.positions[a * 3]!;
    const ay = mesh.positions[a * 3 + 1]!;
    const az = mesh.positions[a * 3 + 2]!;
    const abx = mesh.positions[b * 3]! - ax;
    const aby = mesh.positions[b * 3 + 1]! - ay;
    const abz = mesh.positions[b * 3 + 2]! - az;
    const acx = mesh.positions[c * 3]! - ax;
    const acy = mesh.positions[c * 3 + 1]! - ay;
    const acz = mesh.positions[c * 3 + 2]! - az;
    const cx = aby * acz - abz * acy;
    const cy = abz * acx - abx * acz;
    const cz = abx * acy - aby * acx;
    if (cx * cx + cy * cy + cz * cz <= 1e-18) {
      degenerateTriangleCount += 1;
    }
  }

  if (nonFiniteValueCount > 0) errors.push(`Encontrados ${nonFiniteValueCount} valores não finitos (NaN/Infinity).`);
  if (outOfRangeIndexCount > 0) errors.push(`Encontrados ${outOfRangeIndexCount} índices fora do intervalo de vértices.`);

  return {
    valid: errors.length === 0,
    vertexCount,
    triangleCount,
    degenerateTriangleCount,
    nonFiniteValueCount,
    outOfRangeIndexCount,
    nonUnitNormalCount,
    errors,
  };
}
