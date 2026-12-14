/**
 * Procedural cubic-Bézier branch collar / junction flare generator.
 *
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/junction.js`),
 * implemented cleanly on top of Flora Gen's `MeshBuffers` and `CubicBezierCurve` utilities
 * so limbs blend organically into trunks and parent boughs in a single draw call.
 */

import { sampleCubicBezier, sampleCubicBezierTangent } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import { appendMeshVertex, appendQuadGridIndices } from '../../core/geometry/mesh';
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

export interface BranchCollarOptions {
  /** Number of flared axial rings bridging parent surface to branch shaft. Defaults to 4. */
  readonly rings?: number;
  /** Radial segments around the collar circumference. Defaults to 10. */
  readonly sides?: number;
  /** Outward radial flare multiplier at the branch root (0 = none, 0.45 = strong collar). Defaults to 0.34. */
  readonly flareRatio?: number;
  /** Normalized curve parameter span along the branch over which the collar blends. Defaults to 0.18. */
  readonly collarSpan?: number;
  /** Bark UV tiling factor matching the host wood tube. Defaults to 1.4. */
  readonly barkScale?: number;
  /** Subtle darker occlusion shade at the inner bark crease [0.65..1]. Defaults to 0.80. */
  readonly creaseShade?: number;
}

/**
 * Evaluates a cubic ease-out collar flare profile in [0, 1] from branch attachment (`u = 0`)
 * to smooth shaft hand-off (`u = 1`).
 */
function collarFlareFactor(u: number): number {
  const inv = Math.max(0, Math.min(1, 1 - u));
  // Cubic Hermite-like shoulder: steep swell at trunk interface, tangent-zero merge into branch.
  return inv * inv * (3 - 2 * inv) * inv;
}

/**
 * Appends a smooth flared branch-collar skirt around the base of a child branch curve
 * where it emerges from a trunk or parent limb.
 */
export function appendBranchCollar(
  mesh: MeshBuffers,
  branchCurve: CubicBezierCurve,
  branchBaseRadius: number,
  parentRadiusAtJunction: number,
  parentTangent: Vector3Tuple,
  options: BranchCollarOptions = {},
): void {
  if (branchBaseRadius <= 0.008 || parentRadiusAtJunction <= 0.01) return;

  const rings = Math.max(2, Math.min(8, Math.round(options.rings ?? 4)));
  const sides = Math.max(6, Math.min(20, Math.round(options.sides ?? 10)));
  const flareRatio = Math.max(0.08, Math.min(0.65, options.flareRatio ?? 0.34));
  const collarSpan = Math.max(0.06, Math.min(0.32, options.collarSpan ?? 0.18));
  const barkScale = options.barkScale ?? 1.4;
  const creaseShade = Math.max(0.6, Math.min(1, options.creaseShade ?? 0.80));

  const startVertex = mesh.positions.length / 3;
  const baseOrigin = sampleCubicBezier(branchCurve, 0);
  const baseTangent = normalizeVector(sampleCubicBezierTangent(branchCurve, 0.01));
  const safeParentAxis = normalizeVector(parentTangent);

  // Build stable orthonormal basis perpendicular to the emerging branch tangent.
  let frame = subtractVectors(safeParentAxis, scaleVector(baseTangent, dotProduct(safeParentAxis, baseTangent)));
  if (Math.hypot(frame[0], frame[1], frame[2]) < 0.05) {
    frame = crossProduct(baseTangent, Math.abs(baseTangent[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
  }
  frame = normalizeVector(frame);

  // Seat the collar root slightly inside the parent trunk surface so there is never an air gap.
  const seatInset = Math.min(parentRadiusAtJunction * 0.35, branchBaseRadius * 0.55);
  const uRepeat = Math.max(1, Math.round(TAU * branchBaseRadius * barkScale));

  const ringPoints: Vector3Tuple[][] = [];
  const ringTones: number[] = [];
  const vCoords: number[] = [];

  for (let ring = 0; ring <= rings; ring++) {
    const u = ring / rings;
    const t = u * collarSpan;
    const center = sampleCubicBezier(branchCurve, t);
    const tangent = normalizeVector(sampleCubicBezierTangent(branchCurve, Math.max(0.005, t)));

    // Re-orthogonalize frame cleanly along the short collar span.
    let localFrame = subtractVectors(frame, scaleVector(tangent, dotProduct(frame, tangent)));
    if (Math.hypot(localFrame[0], localFrame[1], localFrame[2]) < 0.05) {
      localFrame = frame;
    } else {
      localFrame = normalizeVector(localFrame);
    }
    const localBinormal = normalizeVector(crossProduct(tangent, localFrame));

    const flare = collarFlareFactor(u);
    const baseR = branchBaseRadius * (1 - t * 0.25);
    const collarR = baseR * (1 + flareRatio * flare);
    const axialShift = -seatInset * Math.pow(1 - u, 1.8);

    const row: Vector3Tuple[] = [];
    for (let side = 0; side < sides; side++) {
      const angle = (TAU * side) / sides;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      // Natural botanical branch collar swells more strongly on the underside (compression wood)
      // and hugs slightly along the parent axis on top/bottom.
      const axisElongation = 1 + 0.16 * flare * (cosA * cosA);
      const undersideSwell = cosA < 0 ? 1 + 0.18 * flare * (-cosA) : 1;
      const r = collarR * axisElongation * undersideSwell;

      const radial = addVectors(scaleVector(localFrame, cosA), scaleVector(localBinormal, sinA));
      const pos = addVectors(
        addVectors(center, scaleVector(tangent, axialShift)),
        scaleVector(radial, r),
      );
      row.push(pos);
    }

    ringPoints.push(row);
    ringTones.push(creaseShade + (0.94 - creaseShade) * u);
    const chord = Math.hypot(
      center[0] - baseOrigin[0],
      center[1] - baseOrigin[1],
      center[2] - baseOrigin[2],
    );
    vCoords.push(chord * barkScale);
  }

  for (let ring = 0; ring <= rings; ring++) {
    const row = ringPoints[ring]!;
    const tone = ringTones[ring]!;
    const vCoord = vCoords[ring]!;
    for (let side = 0; side <= sides; side++) {
      const wrapped = side % sides;
      const around = subtractVectors(row[(wrapped + 1) % sides]!, row[(wrapped + sides - 1) % sides]!);
      const along = subtractVectors(
        ringPoints[Math.min(rings, ring + 1)]![wrapped]!,
        ringPoints[Math.max(0, ring - 1)]![wrapped]!,
      );
      const normal = normalizeVector(crossProduct(around, along));
      appendMeshVertex(
        mesh,
        row[wrapped]!,
        normal,
        (side / sides) * uRepeat,
        vCoord,
        [tone, tone, tone],
        0,
      );
    }
  }

  appendQuadGridIndices(mesh, startVertex, rings, sides);
}
