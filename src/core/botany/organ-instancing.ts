/**
 * Unified organ instancing planner and adaptive LOD batching over PlantGraph (FG-018 / FG-024 / FG-062).
 * Pure module: zero DOM and zero Three.js dependencies.
 */

import { createStageRandom } from '../random';
import {
  PLANT_ORGAN_KINDS,
  type BotanicalAxis,
  type GraphVectorTuple,
  type OrganAnchor,
  type PlantGraph,
  type PlantOrganKind,
  type QuaternionTuple,
} from './plant-graph';

export type OrganLodLevel = 0 | 1 | 2;
export type OrganBatchMode = 'instanced' | 'merged';

export interface AxisSample {
  readonly position: GraphVectorTuple;
  readonly tangent: GraphVectorTuple;
  readonly radius: number;
}

export interface OrganInstanceTransform {
  readonly id: string;
  readonly axisId: string;
  readonly kind: PlantOrganKind;
  readonly position: GraphVectorTuple;
  readonly orientation: QuaternionTuple;
  readonly scale: number;
  readonly windWeight: number;
  readonly order: number;
  readonly colorJitter: number;
}

export interface OrganBatchPlan {
  readonly kind: PlantOrganKind;
  readonly mode: OrganBatchMode;
  readonly lod: OrganLodLevel;
  readonly sourceCount: number;
  readonly keptCount: number;
  readonly scaleCompensation: number;
  readonly instances: readonly OrganInstanceTransform[];
}

export interface LodOrganPlan {
  readonly speciesId: string;
  readonly seed: string;
  readonly lod: OrganLodLevel;
  readonly batches: readonly OrganBatchPlan[];
  readonly totalSourceOrgans: number;
  readonly totalKeptOrgans: number;
  readonly estimatedDrawCalls: number;
  readonly naiveDrawCalls: number;
  readonly drawCallReductionRatio: number;
}

export interface OrganBatchPlanOptions {
  /** Minimum surviving instances in a kind batch to prefer GPU instancing over static merge. */
  readonly instancingThreshold?: number;
  /** Forces static merged batches (e.g. for legacy static exporters without GPU instancing). */
  readonly forceMerged?: boolean;
}

const LOD_RETENTION_RATIO: Readonly<Record<OrganLodLevel, number>> = {
  0: 1.0,
  1: 0.55,
  2: 0.28,
};

const LOD_SCALE_COMPENSATION: Readonly<Record<OrganLodLevel, number>> = {
  0: 1.0,
  1: 1.18,
  2: 1.36,
};

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function normalizeTuple(x: number, y: number, z: number): GraphVectorTuple {
  const length = Math.hypot(x, y, z);
  if (length < 1e-8) return [0, 1, 0];
  return [x / length, y / length, z / length];
}

/**
 * Evaluates world-space position, normalized tangent, and interpolated radius at arc parameter `t`
 * along a BotanicalAxis centerline.
 */
export function sampleBotanicalAxis(axis: BotanicalAxis, t: number): AxisSample {
  const pointCount = axis.radii.length;
  if (pointCount === 0) {
    return { position: [0, 0, 0], tangent: [0, 1, 0], radius: 0.01 };
  }
  if (pointCount === 1) {
    return {
      position: [axis.points[0] ?? 0, axis.points[1] ?? 0, axis.points[2] ?? 0],
      tangent: [0, 1, 0],
      radius: Math.max(0.001, axis.radii[0] ?? 0.01),
    };
  }

  const clampedT = clampUnit(t);
  const scaled = clampedT * (pointCount - 1);
  const lowerIndex = Math.min(pointCount - 2, Math.max(0, Math.floor(scaled)));
  const upperIndex = lowerIndex + 1;
  const blend = scaled - lowerIndex;

  const lo = lowerIndex * 3;
  const hi = upperIndex * 3;
  const x0 = axis.points[lo] ?? 0;
  const y0 = axis.points[lo + 1] ?? 0;
  const z0 = axis.points[lo + 2] ?? 0;
  const x1 = axis.points[hi] ?? x0;
  const y1 = axis.points[hi + 1] ?? y0;
  const z1 = axis.points[hi + 2] ?? z0;

  const r0 = axis.radii[lowerIndex] ?? 0.01;
  const r1 = axis.radii[upperIndex] ?? r0;

  return {
    position: [
      x0 + (x1 - x0) * blend,
      y0 + (y1 - y0) * blend,
      z0 + (z1 - z0) * blend,
    ],
    tangent: normalizeTuple(x1 - x0, y1 - y0, z1 - z0),
    radius: Math.max(0.001, r0 + (r1 - r0) * blend),
  };
}

interface ScoredOrgan {
  readonly organ: OrganAnchor;
  readonly axis: BotanicalAxis;
  readonly priority: number;
}

/**
 * Deterministically filters, scales, and batches PlantGraph organ anchors for a target LOD level.
 * Higher branch orders and outer-tip organs are prioritized so silhouette volume holds across LOD0→LOD2.
 */
export function planOrganBatchesForLod(
  graph: PlantGraph,
  lod: OrganLodLevel,
  options: OrganBatchPlanOptions = {},
): LodOrganPlan {
  const instancingThreshold = Math.max(1, Math.trunc(options.instancingThreshold ?? 8));
  const forceMerged = options.forceMerged ?? false;
  const retentionRatio = LOD_RETENTION_RATIO[lod];
  const scaleCompensation = LOD_SCALE_COMPENSATION[lod];

  const axisMap = new Map<string, BotanicalAxis>();
  for (const axis of graph.axes) {
    axisMap.set(axis.id, axis);
  }

  const groupedByKind = new Map<PlantOrganKind, ScoredOrgan[]>();
  for (const kind of PLANT_ORGAN_KINDS) {
    groupedByKind.set(kind, []);
  }

  let totalSourceOrgans = 0;
  for (const organ of graph.organs) {
    const axis = axisMap.get(organ.axisId);
    if (!axis) continue;
    totalSourceOrgans += 1;

    // Outer canopy organs (higher order + tip parameter + larger scale) survive coarser LODs first.
    const tieBreakerRng = createStageRandom(graph.seed, 'organs', `${organ.id}:lod`);
    const priority =
      axis.order * 1.15
      + organ.t * 0.9
      + Math.min(1.5, organ.scale) * 0.35
      + tieBreakerRng() * 0.45;

    groupedByKind.get(organ.kind)!.push({ organ, axis, priority });
  }

  const batches: OrganBatchPlan[] = [];
  let totalKeptOrgans = 0;

  for (const kind of PLANT_ORGAN_KINDS) {
    const entries = groupedByKind.get(kind)!;
    if (entries.length === 0) continue;

    const sourceCount = entries.length;
    let selected: readonly ScoredOrgan[];

    if (lod === 0 || sourceCount <= 1) {
      selected = entries;
    } else {
      const targetCount = Math.max(1, Math.min(sourceCount, Math.round(sourceCount * retentionRatio)));
      // Ensure strict monotonic reduction against LOD 0 whenever sourceCount >= 2.
      const boundedTarget =
        lod === 1
          ? Math.min(sourceCount - 1, targetCount)
          : Math.min(Math.max(1, Math.round(sourceCount * LOD_RETENTION_RATIO[1]) - 1), targetCount);
      const finalCount = Math.max(1, boundedTarget);

      selected = [...entries]
        .sort((a, b) => b.priority - a.priority || a.organ.id.localeCompare(b.organ.id))
        .slice(0, finalCount);
    }

    const instances: OrganInstanceTransform[] = selected.map(({ organ, axis }) => {
      const sample = sampleBotanicalAxis(axis, organ.t);
      const paletteRng = createStageRandom(graph.seed, 'palette', organ.id);
      const windWeight = clampUnit((1 - axis.stiffness * 0.65) * (0.25 + 0.75 * organ.t));

      return {
        id: organ.id,
        axisId: organ.axisId,
        kind: organ.kind,
        position: sample.position,
        orientation: organ.orientation,
        scale: organ.scale * scaleCompensation,
        windWeight,
        order: axis.order,
        colorJitter: paletteRng() * 2 - 1,
      };
    });

    totalKeptOrgans += instances.length;
    const mode: OrganBatchMode =
      !forceMerged && instances.length >= instancingThreshold ? 'instanced' : 'merged';

    batches.push({
      kind,
      mode,
      lod,
      sourceCount,
      keptCount: instances.length,
      scaleCompensation,
      instances,
    });
  }

  const estimatedDrawCalls = batches.length;
  const naiveDrawCalls = totalSourceOrgans;
  const drawCallReductionRatio =
    naiveDrawCalls > 0 ? Math.max(0, 1 - estimatedDrawCalls / naiveDrawCalls) : 0;

  return {
    speciesId: graph.speciesId,
    seed: graph.seed,
    lod,
    batches,
    totalSourceOrgans,
    totalKeptOrgans,
    estimatedDrawCalls,
    naiveDrawCalls,
    drawCallReductionRatio,
  };
}
