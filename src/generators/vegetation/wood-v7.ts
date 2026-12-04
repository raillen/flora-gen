import {
  createPerpendicularFrame,
  sampleCubicBezier,
} from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import {
  appendMeshVertex,
  appendQuadGridIndices,
} from '../../core/geometry/mesh';
import type { MeshBuffers } from '../../core/geometry/mesh';
import {
  TAU,
  addVectors,
  crossProduct,
  dotProduct,
  normalizeVector,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';

// Continuous sweep with a radial buttress footprint. Independent of Three.js.
export type WoodVector = Vector3Tuple;
export type WoodCurve = CubicBezierCurve;
export type WoodBuffers = MeshBuffers;

export interface OrganicWoodOptions {
  phase: number;
  twist: number;
  barkScale: number;
  flare: number;
  rootExposure: number;
  rootCount: number;
  bulge?: number;
}

interface RootLobe {
  angle: number;
  length: number;
  width: number;
  height: number;
}

export function woodRadius(baseRadius: number, tipRadius: number, t: number): number {
  return tipRadius + (baseRadius - tipRadius) * Math.pow(Math.max(0, 1 - t), 0.88);
}

function buildRootLobes(options: OrganicWoodOptions): RootLobe[] {
  return Array.from({ length: options.rootCount }, (_, index) => ({
    angle: options.phase + (index * TAU) / options.rootCount + 0.16 * Math.sin(index * 7.7 + options.phase),
    length:
      (1.25 + 0.68 * Math.sin(index * 4.9 + options.phase) + 0.24 * Math.cos(index * 7.1)) * options.rootExposure,
    width: 0.16 + 0.08 * (0.5 + 0.5 * Math.sin(index * 5.2 + options.phase)),
    height: 0.75 + 0.24 * Math.cos(index * 3.1 + options.phase),
  }));
}

function appendWoodCaps(
  mesh: WoodBuffers,
  curve: WoodCurve,
  ringPoints: readonly WoodVector[][],
  tangents: readonly WoodVector[],
  rings: number,
  sides: number,
): void {
  for (const endIndex of [0, rings]) {
    const center = sampleCubicBezier(curve, endIndex === 0 ? 0 : 1);
    const capNormal = scaleVector(tangents[endIndex]!, endIndex === 0 ? -1 : 1);
    const centerVertex = appendMeshVertex(mesh, center, capNormal, 0.5, 0.5, [0.85, 0.85, 0.85], 0);
    for (let side = 0; side < sides; side++) {
      const angle = (TAU * side) / sides;
      appendMeshVertex(
        mesh,
        ringPoints[endIndex]![side]!,
        capNormal,
        0.5 + 0.48 * Math.cos(angle),
        0.5 + 0.48 * Math.sin(angle),
        [0.85, 0.85, 0.85],
        0,
      );
    }
    for (let side = 0; side < sides; side++) {
      const first = centerVertex + 1 + side;
      const second = centerVertex + 1 + ((side + 1) % sides);
      if (endIndex === 0) mesh.indices.push(centerVertex, second, first);
      else mesh.indices.push(centerVertex, first, second);
    }
  }
}

/** A single indexed trunk surface includes the radial roots; branch sweeps remain intersecting shells. */
export function appendOrganicWood(
  mesh: WoodBuffers,
  curve: WoodCurve,
  baseRadius: number,
  tipRadius: number,
  rings: number,
  sides: number,
  options: OrganicWoodOptions,
): void {
  const hasRoots = options.rootExposure > 0 && options.rootCount > 0;
  const startVertex = mesh.positions.length / 3;
  const chord = Math.max(baseRadius, Math.hypot(...subtractVectors(curve[3], curve[0])));
  const rootZone = Math.min(0.28, Math.max(0.035, (baseRadius * 2.1) / chord));
  const baseRings = hasRoots ? Math.max(2, Math.round(rings * 0.35)) : 0;
  const roots = hasRoots ? buildRootLobes(options) : [];

  let frame: WoodVector = [1, 0, 0];
  let previousCenter = curve[0];
  let traveledDistance = 0;

  const ringPoints: WoodVector[][] = [];
  const tangents: WoodVector[] = [];
  const ringTones: number[] = [];
  const uRepeats: number[] = [];
  const vCoordinates: number[] = [];

  for (let ring = 0; ring <= rings; ring++) {
    const t = hasRoots
      ? ring <= baseRings
        ? (rootZone * ring) / baseRings
        : rootZone + ((1 - rootZone) * (ring - baseRings)) / (rings - baseRings)
      : ring / rings;
    const center = sampleCubicBezier(curve, t);
    let tangent = normalizeVector(
      subtractVectors(sampleCubicBezier(curve, Math.min(1, t + 0.0005)), sampleCubicBezier(curve, Math.max(0, t - 0.0005))),
    );
    if (hasRoots && ring === 0) tangent = [0, 1, 0];

    traveledDistance += Math.hypot(...subtractVectors(center, previousCenter));
    previousCenter = center;

    frame = subtractVectors(frame, scaleVector(tangent, dotProduct(frame, tangent)));
    if (Math.hypot(...frame) < 0.01) {
      frame = crossProduct(tangent, Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
    }
    frame = normalizeVector(frame);
    const binormal = normalizeVector(crossProduct(tangent, frame));
    const twistOffset = options.twist * 0.7 * t + 0.12 * Math.sin(t * 7 + options.phase) * Math.sin(Math.PI * t);
    const bulgeT = Math.max(0, Math.min(1, (t - 0.06) / 0.62));
    const bottleBulge = options.bulge ? baseRadius * options.bulge * Math.pow(Math.sin(Math.PI * bulgeT), 1.6) : 0;
    const radius = woodRadius(baseRadius, tipRadius, t) + baseRadius * options.flare * Math.pow(1 - t, 8) + bottleBulge;

    const row: WoodVector[] = [];
    for (let side = 0; side < sides; side++) {
      const baseAngle = (TAU * side) / sides;
      const angle = baseAngle + twistOffset;
      const irregularity =
        1
        + 0.075 * Math.cos(3 * angle + options.phase + t * 2.6)
        + 0.043 * Math.sin(7 * angle - options.phase + t * 4.1)
        + 0.022 * Math.sin(11 * angle + options.phase + t * 12);

      let buttress = 0;
      if (hasRoots) {
        for (const root of roots) {
          const delta = Math.atan2(Math.sin(baseAngle - root.angle), Math.cos(baseAngle - root.angle));
          const falloff = Math.max(0, 1 - t / (rootZone * root.height));
          buttress += baseRadius * root.length * Math.exp(-0.5 * (delta / root.width) ** 2) * falloff * falloff;
        }
      }

      const radialDirection = addVectors(scaleVector(frame, Math.cos(angle)), scaleVector(binormal, Math.sin(angle)));
      row.push(addVectors(center, scaleVector(radialDirection, radius * irregularity + buttress)));
    }

    ringPoints.push(row);
    tangents.push(tangent);
    ringTones.push(0.88 + 0.12 * Math.min(1, t * 2.4));
    vCoordinates.push(traveledDistance * options.barkScale);
    uRepeats.push(Math.max(1, Math.round(TAU * baseRadius * options.barkScale)));
  }

  // Derivatives across adjacent rings and the periodic angular seam provide continuous normals.
  for (let ring = 0; ring <= rings; ring++) {
    const row = ringPoints[ring]!;
    const tone = ringTones[ring]!;
    for (let side = 0; side <= sides; side++) {
      const wrappedSide = side % sides;
      const around = subtractVectors(row[(wrappedSide + 1) % sides]!, row[(wrappedSide + sides - 1) % sides]!);
      const along = subtractVectors(
        ringPoints[Math.min(rings, ring + 1)]![wrappedSide]!,
        ringPoints[Math.max(0, ring - 1)]![wrappedSide]!,
      );
      const normal = normalizeVector(crossProduct(around, along));
      appendMeshVertex(
        mesh,
        row[wrappedSide]!,
        normal,
        (side / sides) * uRepeats[ring]!,
        vCoordinates[ring]!,
        [tone, tone, tone],
        0,
      );
    }
  }

  appendQuadGridIndices(mesh, startVertex, rings, sides);
  appendWoodCaps(mesh, curve, ringPoints, tangents, rings, sides);
}

export { createPerpendicularFrame };
