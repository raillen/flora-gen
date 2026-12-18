/**
 * Botanical Inflorescence Generator — structured multi-flower clusters.
 *
 * Supports: solitary, raceme, panicle, umbel, spike, capitulum, and cluster groupings
 * built over organic curves, Phyllotaxis placement, and the Parametric Flower Generator.
 * Pure core module: zero DOM and zero Three.js dependencies.
 */

import type { AssetLod } from '../../../model/assets/contract';
import type {
  FlowerSymmetryType,
  InflorescenceType,
  ProductionProfileId,
} from '../../../model/assets/species-definition';
import { createPlantMeshBuffers } from '../../geometry/mesh';
import type { PlantMeshBuffers } from '../../geometry/mesh';
import {
  appendParallelTransportTube,
  computeVertexTangents,
  recomputeSmoothNormals,
} from '../../geometry/organic-surfaces';
import { clamp, lerp, normalizeVector, srgbHexToLinear } from '../../geometry/vector';
import type { Vector3Tuple } from '../../geometry/vector';
import { createSeededRandom } from '../../random';
import { generatePhyllotaxis } from '../phyllotaxis';
import { appendParametricFlowerToMeshes } from './flower-generator';
import type { PetalShapeStyle } from './petal-generator';

export interface InflorescenceConfig {
  readonly type: InflorescenceType;
  readonly symmetry: FlowerSymmetryType;
  readonly flowerCount?: number;
  readonly rachisLengthMeters?: number;
  readonly spreadRadiusMeters?: number;
  readonly petalCount?: number;
  readonly petalLengthMeters?: number;
  readonly petalWidthMeters?: number;
  readonly petalShape?: PetalShapeStyle;
  readonly petalColorHex?: string;
  readonly centerColorHex?: string;
  readonly stemColorHex?: string;
  readonly profile?: ProductionProfileId;
  readonly lod?: AssetLod;
  readonly seed?: string;
}

export interface GeneratedInflorescenceResult {
  readonly stem: PlantMeshBuffers<'flower-stem'>;
  readonly sepals: PlantMeshBuffers<'flower-sepals'>;
  readonly petals: PlantMeshBuffers<'flower-petals'>;
  readonly center: PlantMeshBuffers<'flower-center'>;
  readonly petalTangents: Float32Array;
  readonly flowerCount: number;
}

/** Generates a complete structured inflorescence with shared rachis/pedicels and oriented blooms. */
export function generateInflorescence(config: InflorescenceConfig): GeneratedInflorescenceResult {
  const stem = createPlantMeshBuffers('flower-stem');
  const sepals = createPlantMeshBuffers('flower-sepals');
  const petals = createPlantMeshBuffers('flower-petals');
  const center = createPlantMeshBuffers('flower-center');

  const rng = createSeededRandom(`inflorescence:${config.type}:${config.seed ?? 'default'}`);
  const profile = config.profile ?? 'game';
  const lod = config.lod ?? 0;
  const stemColor = srgbHexToLinear(config.stemColorHex ?? '#3e6d2c');
  const rachisLen = Math.max(0.06, config.rachisLengthMeters ?? 0.34);
  const spreadRadius = Math.max(0.03, config.spreadRadiusMeters ?? 0.14);
  const basePetalLen = Math.max(0.008, config.petalLengthMeters ?? 0.032);
  const basePetalWid = Math.max(0.004, config.petalWidthMeters ?? basePetalLen * 0.65);

  const requestedCount = config.type === 'solitary' || config.type === 'capitulum'
    ? 1
    : Math.max(2, Math.min(28, Math.round(config.flowerCount ?? 8)));
  const count = lod === 0 ? requestedCount : lod === 1 ? Math.max(2, Math.round(requestedCount * 0.7)) : Math.max(1, Math.round(requestedCount * 0.45));

  // Build central arched rachis stalk
  const rachisPoints: Vector3Tuple[] = [];
  const rachisRadii: number[] = [];
  const steps = 6;
  const archX = config.type === 'raceme' ? rachisLen * 0.24 : rachisLen * 0.08;
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    rachisPoints.push([
      archX * t * t,
      rachisLen * t,
      Math.sin(t * Math.PI) * rachisLen * 0.04,
    ]);
    rachisRadii.push(lerp(Math.max(0.0025, basePetalLen * 0.12), Math.max(0.0012, basePetalLen * 0.05), t));
  }

  appendParallelTransportTube(stem, {
    points: rachisPoints,
    radii: rachisRadii,
    radialSegments: profile === 'archviz' ? 7 : 5,
    colorStart: stemColor,
    colorEnd: stemColor,
    windStart: 0.05,
    windEnd: 0.75,
    capStart: true,
    capEnd: true,
  });

  const sampleRachis = (t: number): Vector3Tuple => {
    const scaled = clamp(t, 0, 1) * steps;
    const i0 = Math.min(steps - 1, Math.floor(scaled));
    const b = scaled - i0;
    const a = rachisPoints[i0]!;
    const c = rachisPoints[i0 + 1]!;
    return [lerp(a[0], c[0], b), lerp(a[1], c[1], b), lerp(a[2], c[2], b)];
  };

  let builtFlowers = 0;
  const emitBloom = (
    origin: Vector3Tuple,
    axis: Vector3Tuple,
    scale: number,
    pedicelLen: number,
    idx: number,
  ): void => {
    appendParametricFlowerToMeshes(
      { stem, sepals, petals, center },
      {
        symmetry: config.type === 'capitulum' ? 'composite' : config.symmetry,
        petalCount: config.petalCount,
        petalShape: config.petalShape,
        petalLengthMeters: basePetalLen * scale,
        petalWidthMeters: basePetalWid * scale,
        sepalCount: lod >= 1 ? 3 : 5,
        stamenCount: lod >= 1 ? 4 : 8,
        peduncleLengthMeters: pedicelLen,
        petalColorHex: config.petalColorHex,
        centerColorHex: config.centerColorHex,
        stemColorHex: config.stemColorHex,
        profile,
        lod,
        seed: `${config.seed ?? 'inf'}-bloom-${idx}`,
        origin,
        axis,
      },
    );
    builtFlowers += 1;
  };

  if (config.type === 'solitary' || config.type === 'capitulum') {
    emitBloom(sampleRachis(1), [0.12, 1, 0.05], 1.0, 0, 0);
  } else if (config.type === 'umbel') {
    const apex = sampleRachis(1);
    const placements = generatePhyllotaxis({
      pattern: 'fibonacci-spiral',
      layout: 'dome',
      count,
      span: spreadRadius,
      pitchRangeDeg: [18, 66],
      scaleRange: [1.0, 0.78],
      seed: `${config.seed ?? 'inf'}-umbel`,
    });
    for (let i = 0; i < placements.length; i += 1) {
      const p = placements[i]!;
      const tip: Vector3Tuple = [
        apex[0] + p.position[0],
        apex[1] + p.position[1] * 0.55,
        apex[2] + p.position[2],
      ];
      appendParallelTransportTube(stem, {
        points: [apex, tip],
        radii: [basePetalLen * 0.055, basePetalLen * 0.036],
        radialSegments: 4,
        colorStart: stemColor,
        colorEnd: stemColor,
        windStart: 0.7,
        windEnd: 0.88,
      });
      emitBloom(tip, normalizeVector([p.position[0], Math.max(0.08, p.position[1] + 0.08), p.position[2]]), p.scale, 0, i);
    }
  } else if (config.type === 'raceme' || config.type === 'spike') {
    const placements = generatePhyllotaxis({
      pattern: 'helical',
      layout: 'stem',
      count,
      span: rachisLen * 0.62,
      pitchRangeDeg: [65, 32],
      scaleRange: [1.05, 0.62],
      seed: `${config.seed ?? 'inf'}-${config.type}`,
    });
    const pedicel = config.type === 'spike' ? 0.002 : basePetalLen * 0.75;
    for (let i = 0; i < placements.length; i += 1) {
      const p = placements[i]!;
      const t = 0.34 + p.t * 0.64;
      const attach = sampleRachis(t);
      emitBloom(attach, p.forward, p.scale, pedicel, i);
    }
  } else if (config.type === 'panicle') {
    // Compound branched panicle: primary lateral branches each hosting 2–3 sub-blooms
    const branchCount = Math.max(2, Math.min(7, Math.ceil(count / 2)));
    let bloomIdx = 0;
    for (let b = 0; b < branchCount && bloomIdx < count; b += 1) {
      const tb = 0.35 + (b / Math.max(1, branchCount - 1)) * 0.6;
      const attach = sampleRachis(tb);
      const yaw = b * 2.3999632 + (rng() - 0.5) * 0.25;
      const branchLen = spreadRadius * lerp(1.0, 0.38, tb);
      const end: Vector3Tuple = [
        attach[0] + Math.cos(yaw) * branchLen,
        attach[1] + branchLen * 0.45,
        attach[2] + Math.sin(yaw) * branchLen,
      ];
      appendParallelTransportTube(stem, {
        points: [attach, end],
        radii: [basePetalLen * 0.06, basePetalLen * 0.035],
        radialSegments: 4,
        colorStart: stemColor,
        colorEnd: stemColor,
        windStart: 0.6,
        windEnd: 0.85,
      });
      const subBlooms = Math.min(count - bloomIdx, b === branchCount - 1 ? 1 : 2);
      for (let s = 0; s < subBlooms; s += 1) {
        const st = subBlooms === 1 ? 1 : 0.55 + s * 0.45;
        const pos: Vector3Tuple = [
          lerp(attach[0], end[0], st),
          lerp(attach[1], end[1], st),
          lerp(attach[2], end[2], st),
        ];
        const axis = normalizeVector([Math.cos(yaw + s * 0.6) * 0.65, 0.78, Math.sin(yaw + s * 0.6) * 0.65]);
        emitBloom(pos, axis, lerp(0.92, 0.66, tb), basePetalLen * 0.35, bloomIdx++);
      }
    }
  } else {
    // Cluster / corymb irregular bouquet around upper apex
    const apex = sampleRachis(0.9);
    const placements = generatePhyllotaxis({
      pattern: 'fibonacci-spiral',
      layout: 'dome',
      count,
      span: spreadRadius * 0.82,
      angleJitterDeg: 18,
      scaleJitter: 0.18,
      scaleRange: [1.0, 0.75],
      seed: `${config.seed ?? 'inf'}-cluster`,
    });
    for (let i = 0; i < placements.length; i += 1) {
      const p = placements[i]!;
      const tip: Vector3Tuple = [
        apex[0] + p.position[0],
        apex[1] + p.position[1] * 0.45 + (rng() - 0.5) * spreadRadius * 0.18,
        apex[2] + p.position[2],
      ];
      appendParallelTransportTube(stem, {
        points: [apex, tip],
        radii: [basePetalLen * 0.05, basePetalLen * 0.032],
        radialSegments: 4,
        colorStart: stemColor,
        colorEnd: stemColor,
        windStart: 0.65,
        windEnd: 0.88,
      });
      emitBloom(tip, p.forward, p.scale, 0, i);
    }
  }

  recomputeSmoothNormals(stem);
  recomputeSmoothNormals(sepals);
  recomputeSmoothNormals(petals);
  recomputeSmoothNormals(center);
  const petalTangents = computeVertexTangents(petals);

  return {
    stem,
    sepals,
    petals,
    center,
    petalTangents,
    flowerCount: builtFlowers,
  };
}
