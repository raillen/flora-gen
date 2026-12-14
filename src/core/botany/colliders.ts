/**
 * Automatic capsule collider generator for trees and botanical assets.
 *
 * Pure math module (zero DOM, zero Three.js dependencies).
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/colliders.js`),
 * adapted to Flora Gen's `PlantGraph` axes and `FloraAssetManifest` schema.
 */

import type { BotanicalAxis, PlantGraph } from './plant-graph';

export interface CapsuleCollider {
  readonly id: string;
  readonly role: 'trunk' | 'limb';
  readonly start: readonly [number, number, number];
  readonly end: readonly [number, number, number];
  readonly radius: number;
}

export interface CapsuleColliderOptions {
  /** Maximum number of primary limb capsules in addition to trunk segments. Defaults to 8. */
  readonly maxLimbCapsules?: number;
  /** Number of axial subdivisions along the trunk to follow curved trunks accurately. Defaults to 2. */
  readonly trunkSegments?: number;
  /** Minimum limb radius in meters to qualify for collision. Defaults to 0.035. */
  readonly minLimbRadius?: number;
}

function roundMetric(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function readAxisPoint(axis: BotanicalAxis, index: number): readonly [number, number, number] {
  const clamped = Math.max(0, Math.min(axis.radii.length - 1, index));
  const offset = clamped * 3;
  return [
    roundMetric(axis.points[offset] ?? 0),
    roundMetric(axis.points[offset + 1] ?? 0),
    roundMetric(axis.points[offset + 2] ?? 0),
  ];
}

function segmentLength(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

function meanRadiusRange(radii: Float32Array, startIdx: number, endIdx: number): number {
  const lo = Math.max(0, Math.min(radii.length - 1, startIdx));
  const hi = Math.max(lo, Math.min(radii.length - 1, endIdx));
  let sum = 0;
  let count = 0;
  for (let i = lo; i <= hi; i++) {
    sum += radii[i] ?? 0;
    count++;
  }
  return count > 0 ? sum / count : 0.05;
}

/**
 * Builds game-ready capsule colliders (trunk segments + top thickest primary limbs)
 * directly from a `PlantGraph`. Ideal for Godot `CapsuleShape3D`, Unity `CapsuleCollider`,
 * and Unreal Engine `FKConvexElem`/`FKSphylElem`.
 */
export function generateCapsuleCollidersFromGraph(
  graph: PlantGraph,
  options: CapsuleColliderOptions = {},
): CapsuleCollider[] {
  const maxLimbCapsules = Math.max(0, Math.min(16, Math.round(options.maxLimbCapsules ?? 8)));
  const trunkSegments = Math.max(1, Math.min(4, Math.round(options.trunkSegments ?? 2)));
  const minLimbRadius = Math.max(0.01, options.minLimbRadius ?? 0.035);

  const capsules: CapsuleCollider[] = [];
  const rootSet = new Set(graph.rootIds);
  const trunks = graph.axes.filter(axis => axis.order === 0 || rootSet.has(axis.id));

  for (const trunk of trunks) {
    const pointCount = trunk.radii.length;
    if (pointCount < 2) continue;

    const slices = Math.min(trunkSegments, pointCount - 1);
    for (let s = 0; s < slices; s++) {
      const i0 = Math.floor((s * (pointCount - 1)) / slices);
      const i1 = Math.floor(((s + 1) * (pointCount - 1)) / slices);
      const start = readAxisPoint(trunk, i0);
      const end = readAxisPoint(trunk, i1);
      if (segmentLength(start, end) < 0.02) continue;
      // Use a slightly conservative radius (92% of mean) so players never snag on invisible air.
      const radius = roundMetric(Math.max(0.03, meanRadiusRange(trunk.radii, i0, i1) * 0.92));
      capsules.push({
        id: slices === 1 ? `${trunk.id}-capsule` : `${trunk.id}-seg-${s}`,
        role: 'trunk',
        start,
        end,
        radius,
      });
    }
  }

  // Rank primary structural limbs (order === 1) by structural importance (baseRadius * length).
  const candidateLimbs = graph.axes
    .filter(axis => axis.order === 1 && axis.radii.length >= 2)
    .map(axis => {
      const start = readAxisPoint(axis, 0);
      const endIndex = Math.max(1, Math.floor((axis.radii.length - 1) * 0.78));
      const end = readAxisPoint(axis, endIndex);
      const len = segmentLength(start, end);
      const meanR = meanRadiusRange(axis.radii, 0, endIndex);
      return {
        axis,
        start,
        end,
        len,
        meanR,
        score: meanR * len,
      };
    })
    .filter(item => item.meanR >= minLimbRadius && item.len >= 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxLimbCapsules);

  for (const limb of candidateLimbs) {
    capsules.push({
      id: `${limb.axis.id}-capsule`,
      role: 'limb',
      start: limb.start,
      end: limb.end,
      radius: roundMetric(Math.max(0.025, limb.meanR * 0.88)),
    });
  }

  return capsules;
}

/**
 * Fallback single-trunk capsule derived from bounding dimensions when no `PlantGraph` is present
 * (e.g., standalone props or reconstructed meshes).
 */
export function generateFallbackCapsuleCollider(
  boundsMin: readonly [number, number, number],
  boundsMax: readonly [number, number, number],
): CapsuleCollider {
  const cx = roundMetric((boundsMin[0] + boundsMax[0]) * 0.5);
  const cz = roundMetric((boundsMin[2] + boundsMax[2]) * 0.5);
  const width = Math.max(0.05, boundsMax[0] - boundsMin[0]);
  const height = Math.max(0.1, boundsMax[1] - boundsMin[1]);
  const depth = Math.max(0.05, boundsMax[2] - boundsMin[2]);
  const radius = roundMetric(Math.max(0.04, Math.min(width, depth) * 0.22));
  const yStart = roundMetric(boundsMin[1] + Math.min(radius, height * 0.25));
  const yEnd = roundMetric(Math.max(yStart + 0.02, boundsMin[1] + height * 0.78));

  return {
    id: 'root-capsule',
    role: 'trunk',
    start: [cx, yStart, cz],
    end: [cx, yEnd, cz],
    radius,
  };
}

export interface CapsuleTransform {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  readonly rotationYRadians: number;
  readonly scale: number;
  readonly idPrefix?: string;
}

function transformPointY(
  point: readonly [number, number, number],
  tx: number,
  ty: number,
  tz: number,
  cosY: number,
  sinY: number,
  scale: number,
): readonly [number, number, number] {
  const sx = point[0] * scale;
  const sy = point[1] * scale;
  const sz = point[2] * scale;
  // Matches Three.js right-handed Y-axis rotation: x' = x*cos + z*sin, z' = -x*sin + z*cos.
  return [
    roundMetric(sx * cosY + sz * sinY + tx),
    roundMetric(sy + ty),
    roundMetric(-sx * sinY + sz * cosY + tz),
  ];
}

/**
 * Transforms local-space capsule colliders into world-space coordinates for placed map instances.
 */
export function transformCapsuleColliders(
  capsules: readonly CapsuleCollider[],
  transform: CapsuleTransform,
): CapsuleCollider[] {
  const scale = Math.max(0.01, transform.scale);
  const ty = transform.y ?? 0;
  const cosY = Math.cos(transform.rotationYRadians);
  const sinY = Math.sin(transform.rotationYRadians);
  const prefix = transform.idPrefix ? `${transform.idPrefix}-` : '';

  return capsules.map(capsule => ({
    id: `${prefix}${capsule.id}`,
    role: capsule.role,
    start: transformPointY(capsule.start, transform.x, ty, transform.z, cosY, sinY, scale),
    end: transformPointY(capsule.end, transform.x, ty, transform.z, cosY, sinY, scale),
    radius: roundMetric(Math.max(0.015, capsule.radius * scale)),
  }));
}

