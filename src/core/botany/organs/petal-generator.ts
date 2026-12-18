/**
 * Parametric Organic Petal Generator — Bézier / doubly-curved surfaces.
 *
 * Supports ovate, elongated, pointed, rounded, concave, convex, ruffled, and asymmetric petals
 * with curl/lip roll, axial twist, organic margin irregularity, controlled thickness,
 * linear-space color gradients, clean UVs, smooth normals, and tangents.
 * Pure core module: zero DOM and zero Three.js dependencies.
 */

import type { AssetLod } from '../../../model/assets/contract';
import type { ProductionProfileId } from '../../../model/assets/species-definition';
import { appendMeshVertex, createPlantMeshBuffers } from '../../geometry/mesh';
import type { PlantMeshBuffers } from '../../geometry/mesh';
import { computeVertexTangents, recomputeSmoothNormals } from '../../geometry/organic-surfaces';
import {
  clamp,
  crossProduct,
  mixVectors,
  normalizeVector,
  srgbHexToLinear,
} from '../../geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../geometry/vector';
import { createSeededRandom } from '../../random';

export type PetalShapeStyle =
  | 'ovate'
  | 'elongated'
  | 'pointed'
  | 'rounded'
  | 'concave'
  | 'convex'
  | 'ruffled'
  | 'asymmetric';

export interface ParametricPetalConfig {
  readonly shape: PetalShapeStyle;
  readonly lengthMeters?: number;
  readonly widthMeters?: number;
  readonly archUp?: number;
  readonly tipCurl?: number;
  readonly cupping?: number;
  readonly ruffleStrength?: number;
  readonly axialTwistRad?: number;
  readonly thicknessMeters?: number;
  readonly baseColorHex?: string;
  readonly midColorHex?: string;
  readonly tipColorHex?: string;
  readonly profile?: ProductionProfileId;
  readonly lod?: AssetLod;
  readonly seed?: string;
  readonly origin?: ReadonlyVector3Tuple;
  readonly forward?: ReadonlyVector3Tuple;
  readonly up?: ReadonlyVector3Tuple;
}

export interface GeneratedPetalResult {
  readonly mesh: PlantMeshBuffers<'petal'>;
  readonly tangents: Float32Array;
}

function evaluatePetalHalfWidth(shape: PetalShapeStyle, v: number, side: 1 | -1): number {
  const t = clamp(v, 0, 1);
  if (t <= 0) return 0.08;
  if (t >= 1) return 0;

  switch (shape) {
    case 'ovate':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85) * (0.95 + 0.12 * t);
    case 'elongated':
      return Math.sin(Math.PI * Math.pow(t, 0.78)) * 0.56;
    case 'pointed':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 1.05) * (1 - 0.3 * t);
    case 'rounded':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.88)), 0.55) * 1.06;
    case 'concave':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.65) * 1.04;
    case 'convex':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.75) * 0.96;
    case 'ruffled':
      return Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.6) * (1 + 0.14 * Math.sin(t * Math.PI * 7));
    case 'asymmetric': {
      const base = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.76)), 0.75);
      return base * (1 + side * 0.24 * Math.sin(t * Math.PI));
    }
  }
}

/** Appends a parametric organic petal directly into a target `PlantMeshBuffers` (for zero-overhead flower assembly). */
export function appendParametricPetalToMesh<Slot extends string>(
  mesh: PlantMeshBuffers<Slot>,
  config: ParametricPetalConfig,
): void {
  const rng = createSeededRandom(`petal:${config.shape}:${config.seed ?? 'default'}`);
  const profile = config.profile ?? 'game';
  const lod = config.lod ?? 0;

  const length = Math.max(0.004, config.lengthMeters ?? 0.048);
  const width = Math.max(0.002, config.widthMeters ?? length * 0.68);
  const archUp = config.archUp ?? (config.shape === 'concave' ? 0.36 : config.shape === 'convex' ? -0.18 : 0.22);
  const tipCurl = config.tipCurl ?? (config.shape === 'convex' ? 0.42 : 0.24);
  const cupping = config.cupping ?? (config.shape === 'concave' ? 0.45 : config.shape === 'convex' ? -0.22 : 0.2);
  const ruffle = config.ruffleStrength ?? (config.shape === 'ruffled' ? 0.58 : 0.08);
  const twist = config.axialTwistRad ?? (config.shape === 'asymmetric' ? 0.24 : 0);
  const thickness = clamp(config.thicknessMeters ?? 0.0009, 0.0002, 0.004);

  const baseColor = srgbHexToLinear(config.baseColorHex ?? '#e89cb2');
  const midColor = srgbHexToLinear(config.midColorHex ?? config.baseColorHex ?? '#f25c84');
  const tipColor = srgbHexToLinear(config.tipColorHex ?? '#ffd2df');

  const segsL = profile === 'archviz' ? (lod === 0 ? 12 : 8) : lod === 0 ? 7 : lod === 1 ? 5 : 3;
  const segsW = profile === 'archviz' ? (lod === 0 ? 8 : 6) : lod === 0 ? 4 : 2;
  const extrude = profile === 'archviz' && lod === 0;

  const origin = config.origin ?? [0, 0, 0];
  const fwd = normalizeVector(config.forward ?? [0, 0, 1]);
  const upHint = config.up ?? [0, 1, 0];
  const rawRight = crossProduct(fwd, upHint);
  const right =
    Math.hypot(rawRight[0], rawRight[1], rawRight[2]) > 1e-5
      ? normalizeVector(rawRight)
      : normalizeVector(crossProduct(fwd, Math.abs(fwd[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const up = normalizeVector(crossProduct(right, fwd));

  const phaseA = rng() * Math.PI * 2;
  const phaseB = rng() * Math.PI * 2;
  const stride = segsW + 1;

  const emitSheet = (thicknessSign: number, flip: boolean): number => {
    const startIdx = mesh.positions.length / 3;
    for (let row = 0; row <= segsL; row += 1) {
      const v = row / segsL;
      const wRight = evaluatePetalHalfWidth(config.shape, v, 1);
      const wLeft = evaluatePetalHalfWidth(config.shape, v, -1);

      // Longitudinal Bézier-like arch + recurved lip roll near the petal apex
      const arch = Math.sin(v * Math.PI) * length * 0.28 * archUp;
      const lipT = clamp((v - 0.62) / 0.38, 0, 1);
      const curlDrop = -lipT * lipT * length * 0.34 * tipCurl;
      const curlPullBack = -lipT * lipT * lipT * length * 0.12 * Math.max(0, tipCurl);

      const twistAngle = twist * v;
      const cosTw = Math.cos(twistAngle);
      const sinTw = Math.sin(twistAngle);

      for (let col = 0; col <= segsW; col += 1) {
        const u = col / segsW;
        const s = u * 2 - 1;
        const absS = Math.abs(s);
        const halfW = s >= 0 ? wRight : wLeft;

        // Subtle organic irregularity along petal edge
        const edgeJitter = 1 + 0.04 * Math.sin(v * 9 + phaseA) * absS;
        const rawX = s * halfW * width * 0.5 * edgeJitter;
        const cupY = (s * s - 0.4) * width * 0.22 * cupping * Math.sin(v * Math.PI);
        const ruffleY =
          Math.pow(absS, 1.5)
          * Math.pow(v, 1.1)
          * Math.sin(v * Math.PI * 5.5 + s * 3.8 + phaseB)
          * width
          * 0.12
          * ruffle;
        const striation = Math.sin(s * Math.PI * 6) * width * 0.004 * Math.sin(v * Math.PI);
        const halfThick = extrude ? thickness * 0.5 * Math.sin(clamp(v, 0.08, 0.92) * Math.PI) : 0;

        const rawY = arch + curlDrop + cupY + ruffleY + striation + thicknessSign * halfThick;
        const localX = rawX * cosTw - rawY * sinTw;
        const localY = rawX * sinTw + rawY * cosTw;
        const localZ = v * length + curlPullBack;

        const pos: Vector3Tuple = [
          origin[0] + right[0] * localX + up[0] * localY + fwd[0] * localZ,
          origin[1] + right[1] * localX + up[1] * localY + fwd[1] * localZ,
          origin[2] + right[2] * localX + up[2] * localY + fwd[2] * localZ,
        ];

        const color =
          v < 0.5
            ? mixVectors(baseColor, midColor, v * 2)
            : mixVectors(midColor, tipColor, (v - 0.5) * 2);

        appendMeshVertex(
          mesh,
          pos,
          flip ? [-up[0], -up[1], -up[2]] : up,
          u,
          v,
          color,
          clamp(0.12 + v * 0.88, 0, 1),
        );
      }
    }

    for (let row = 0; row < segsL; row += 1) {
      for (let col = 0; col < segsW; col += 1) {
        const a = startIdx + row * stride + col;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        if (flip) {
          mesh.indices.push(a, c, b, b, c, d);
        } else {
          mesh.indices.push(a, b, c, b, d, c);
        }
      }
    }
    return startIdx;
  };

  if (extrude) {
    emitSheet(1, false);
    emitSheet(-1, true);
  } else {
    emitSheet(0, false);
  }
}

/** Generates a standalone parametric 3D petal with smooth normals and tangents. */
export function generateParametricPetal(config: ParametricPetalConfig): GeneratedPetalResult {
  const mesh = createPlantMeshBuffers('petal');
  appendParametricPetalToMesh(mesh, config);
  recomputeSmoothNormals(mesh);
  const tangents = computeVertexTangents(mesh);
  return { mesh, tangents };
}
