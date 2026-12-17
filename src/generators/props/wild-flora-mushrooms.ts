import {
  appendCappedBezierTube,
  appendClosedPole,
  appendSeamlessLatheSolid,
  recomputeSmoothGridNormals,
  sampleBezierPoint,
} from '../../core/geometry/botanical-primitives';
import type { BezierPoints } from '../../core/geometry/botanical-primitives';
import { createOrthonormalBasis } from '../../core/geometry/curve';
import { alignMeshesToGround, appendMeshVertex, appendQuadGridIndices, createPlantMeshBuffers } from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

export type MushroomSpecies =
  | 'amanita'
  | 'bolete'
  | 'chanterelle'
  | 'morel'
  | 'inkcap'
  | 'bioluminescent'
  | 'indigo-magecap';

export interface CapNeighborConstraint {
  readonly neighborAngle: number;
  readonly maxAllowedRadius: number;
  readonly angularHalfWidth: number;
}

export interface PlacedMushroom {
  baseX: number;
  baseZ: number;
  leanX: number;
  leanZ: number;
  midShiftX: number;
  midShiftZ: number;
  height: number;
  capRadius: number;
  capHeight: number;
  capBottomY: number;
  capTopY: number;
  stemRadius: number;
  seedInt: number;
  capAxis: Vector3Tuple;
  stemCurve: BezierPoints;
  marginConstraints: CapNeighborConstraint[];
}

function getSpeciesProportions(species: MushroomSpecies): {
  capRadiusFactor: number;
  capHeightRatio: number;
  capUnderRatio: number;
  stemRadiusRatio: number;
  heightScale: number;
} {
  switch (species) {
    case 'bolete':
      return { capRadiusFactor: 0.36, capHeightRatio: 0.58, capUnderRatio: 0.16, stemRadiusRatio: 0.44, heightScale: 0.88 };
    case 'chanterelle':
      return { capRadiusFactor: 0.31, capHeightRatio: 0.44, capUnderRatio: 0.32, stemRadiusRatio: 0.23, heightScale: 0.94 };
    case 'morel':
      return { capRadiusFactor: 0.20, capHeightRatio: 1.85, capUnderRatio: 0.12, stemRadiusRatio: 0.56, heightScale: 1.05 };
    case 'inkcap':
      return { capRadiusFactor: 0.21, capHeightRatio: 1.52, capUnderRatio: 0.24, stemRadiusRatio: 0.23, heightScale: 1.32 };
    case 'bioluminescent':
      return { capRadiusFactor: 0.23, capHeightRatio: 0.72, capUnderRatio: 0.14, stemRadiusRatio: 0.13, heightScale: 1.20 };
    case 'indigo-magecap':
      return { capRadiusFactor: 0.25, capHeightRatio: 0.94, capUnderRatio: 0.16, stemRadiusRatio: 0.15, heightScale: 1.28 };
    case 'amanita':
    default:
      return { capRadiusFactor: 0.33, capHeightRatio: 0.62, capUnderRatio: 0.15, stemRadiusRatio: 0.23, heightScale: 1.0 };
  }
}

function buildStemCurve(m: Pick<PlacedMushroom, 'baseX' | 'baseZ' | 'leanX' | 'leanZ' | 'midShiftX' | 'midShiftZ' | 'height'>): BezierPoints {
  const topX = m.baseX + m.leanX;
  const topZ = m.baseZ + m.leanZ;
  return {
    p0: [m.baseX, 0, m.baseZ],
    p1: [m.baseX + m.leanX * 0.26 + m.midShiftX * 0.88, m.height * 0.34, m.baseZ + m.leanZ * 0.26 + m.midShiftZ * 0.88],
    p2: [m.baseX + m.leanX * 0.84 + m.midShiftX * 0.56, m.height * 0.72, m.baseZ + m.leanZ * 0.84 + m.midShiftZ * 0.56],
    p3: [topX, m.height, topZ],
  };
}

function updateMushroomDerived(m: PlacedMushroom, underRatio: number): void {
  m.capBottomY = m.height - m.capHeight * underRatio;
  m.capTopY = m.height + m.capHeight * (1 - underRatio);
  m.stemCurve = buildStemCurve(m);
}

/** Sample any point along a mushroom's solved 3D phototropic Bezier stipe spine. */
export function sampleMushroomStemCenter(m: PlacedMushroom, t: number): Vector3Tuple {
  return sampleBezierPoint(m.stemCurve, clamp(t, 0, 1)).position;
}

/**
 * Evaluates a mushroom's morphologically adapted cap radius at world XZ angle `angle`.
 * Applies biological thigmomorphogenesis (smooth local margin flattening/indentation facing close neighbors).
 */
export function evaluateAdaptedCapRadius(m: PlacedMushroom, angle: number): number {
  let r = m.capRadius;
  for (const c of m.marginConstraints) {
    const d = Math.atan2(Math.sin(angle - c.neighborAngle), Math.cos(angle - c.neighborAngle));
    const absD = Math.abs(d);
    if (absD >= c.angularHalfWidth) continue;
    const w = Math.pow(Math.cos((absD / c.angularHalfWidth) * Math.PI * 0.5), 1.65);
    const targetR = Math.min(r, Math.max(m.capRadius * 0.68, c.maxAllowedRadius));
    r = lerp(r, targetR, w);
  }
  return r;
}

function buildCapFrame(axis: ReadonlyVector3Tuple): {
  up: Vector3Tuple;
  right: Vector3Tuple;
  forward: Vector3Tuple;
} {
  const up = normalizeVector(axis);
  // Right-handed frame: up = +Y => right = +X, forward = +Z so world XZ angle `a = atan2(dz, dx)`
  // maps identically to local (right*cos(a) + forward*sin(a)) AND quad grid winding produces outward +up normals!
  const rightRaw = crossProduct(up, [0, 0, 1]);
  const right = Math.hypot(rightRaw[0], rightRaw[1], rightRaw[2]) > 1e-4 ? normalizeVector(rightRaw) : ([1, 0, 0] as Vector3Tuple);
  const forward = normalizeVector(crossProduct(right, up));
  return { up, right, forward };
}

/**
 * Full 3D collision-aware phototropic & morphologically adaptive mushroom cluster solver.
 * Detects and resolves:
 *  1. Full-curve 3D Bezier stem-vs-stem collisions across all heights (`t = 0..1`)
 *  2. Full-curve 3D cap-vs-stem collisions (never allowing a cap to slice a neighbor's curved stipe)
 *  3. 3D cap-vs-cap collisions via phototropic outward arcing, organic height tiering, and cap tilting
 *  4. Local biological margin adaptation (`marginConstraints`) when caps grow in tight natural proximity
 */
export function resolveMushroomCluster(
  species: MushroomSpecies,
  width: number,
  height: number,
  depth: number,
  irregularity: number,
  detailCount: number,
  rng: () => number,
): PlacedMushroom[] {
  const count = clamp(Math.round(detailCount), 1, 12);
  const spec = getSpeciesProportions(species);
  const placed: PlacedMushroom[] = [];

  const scales: number[] = [];
  for (let i = 0; i < count; i++) {
    scales.push(i === 0 ? 1.0 : lerp(0.45, 0.87, rng()));
  }
  scales.sort((a, b) => b - a);

  const spreadSpan = Math.max(width, depth) * 0.44;
  const maxCapByHeight = species === 'morel' || species === 'inkcap' ? height * 0.40 : height * 0.60;

  for (let i = 0; i < count; i++) {
    const scale = scales[i]!;
    const isHero = i === 0;
    const mh = Math.max(0.085, height * spec.heightScale * scale * (0.88 + rng() * 0.22));
    const rawCapR = depth * spec.capRadiusFactor * scale * (0.88 + rng() * 0.20);
    const capR = Math.min(rawCapR, Math.max(0.032, Math.min(mh * 0.84, maxCapByHeight * scale)));
    const capH = Math.min(capR * spec.capHeightRatio, mh * (species === 'morel' || species === 'inkcap' ? 0.64 : 0.46));
    const stemR = Math.max(0.008, capR * spec.stemRadiusRatio);

    const angle = i * GOLDEN_ANGLE + (rng() - 0.5) * 0.34;
    const dist = isHero ? 0 : spreadSpan * (0.30 + 0.58 * Math.sqrt(i / Math.max(1, count - 1)));
    const leanFactor = isHero ? 0.04 * irregularity : 0.16 + irregularity * 0.20;
    const bowFactor = isHero ? 0.03 : 0.07 + irregularity * 0.08;

    const item: PlacedMushroom = {
      baseX: Math.cos(angle) * dist,
      baseZ: Math.sin(angle) * dist,
      leanX: Math.cos(angle) * mh * leanFactor,
      leanZ: Math.sin(angle) * mh * leanFactor,
      midShiftX: Math.cos(angle) * mh * bowFactor,
      midShiftZ: Math.sin(angle) * mh * bowFactor,
      height: mh,
      capRadius: capR,
      capHeight: capH,
      capBottomY: 0,
      capTopY: 0,
      stemRadius: stemR,
      seedInt: i * 31 + 7,
      capAxis: [0, 1, 0],
      stemCurve: { p0: [0, 0, 0], p1: [0, 0, 0], p2: [0, 0, 0], p3: [0, 0, 0] },
      marginConstraints: [],
    };
    updateMushroomDerived(item, spec.capUnderRatio);
    placed.push(item);
  }

  // Stage 1: Multi-pass 3D relaxation across full Bezier stems + cap volumes
  const stemSamples = [0, 0.17, 0.34, 0.5, 0.67, 0.84, 1.0] as const;
  const maxIterations = 48;

  for (let iter = 0; iter < maxIterations; iter++) {
    let anyCollision = false;

    for (let i = 0; i < placed.length; i++) {
      const a = placed[i]!;
      for (let j = i + 1; j < placed.length; j++) {
        const b = placed[j]!;

        // 1. Full-curve 3D Stem-vs-Stem collision detection & avoidance
        for (const tA of stemSamples) {
          const pA = sampleBezierPoint(a.stemCurve, tA).position;
          const rA = a.stemRadius * lerp(1.22, 0.78, tA);
          for (const tB of stemSamples) {
            const pB = sampleBezierPoint(b.stemCurve, tB).position;
            const rB = b.stemRadius * lerp(1.22, 0.78, tB);
            const dy = Math.abs(pB[1] - pA[1]);
            if (dy > (rA + rB) * 1.55 + 0.012) continue;

            let dx = pB[0] - pA[0];
            let dz = pB[2] - pA[2];
            let dist = Math.hypot(dx, dz);
            const minStemSep = (rA + rB) * 1.48 + 0.008;
            if (dist < minStemSep) {
              anyCollision = true;
              if (dist < 1e-5) {
                const fa = ((i * 7 + j * 13) * GOLDEN_ANGLE) % TAU;
                dx = Math.cos(fa);
                dz = Math.sin(fa);
                dist = 1;
              }
              const nx = dx / dist;
              const nz = dz / dist;
              const push = (minStemSep - dist) * 0.62;
              const wBaseB = 1 - tB * 0.65;
              const wMidB = Math.sin(tB * Math.PI) * 0.55;
              const wLeanB = tB * 0.55;

              if (i === 0) {
                b.baseX += nx * push * 1.35 * wBaseB;
                b.baseZ += nz * push * 1.35 * wBaseB;
                b.midShiftX += nx * push * 0.85 * wMidB;
                b.midShiftZ += nz * push * 0.85 * wMidB;
                b.leanX += nx * push * 0.75 * wLeanB;
                b.leanZ += nz * push * 0.75 * wLeanB;
              } else {
                const wBaseA = 1 - tA * 0.65;
                const wMidA = Math.sin(tA * Math.PI) * 0.45;
                a.baseX -= nx * push * 0.55 * wBaseA;
                a.baseZ -= nz * push * 0.55 * wBaseA;
                a.midShiftX -= nx * push * 0.45 * wMidA;
                a.midShiftZ -= nz * push * 0.45 * wMidA;
                b.baseX += nx * push * 0.72 * wBaseB;
                b.baseZ += nz * push * 0.72 * wBaseB;
                b.midShiftX += nx * push * 0.55 * wMidB;
                b.midShiftZ += nz * push * 0.55 * wMidB;
              }
            }
          }
        }

        // Clamp natural mid-curve bow so stems curve gracefully without kinking
        for (const m of [a, b]) {
          const maxBow = m.height * 0.24;
          const bowLen = Math.hypot(m.midShiftX, m.midShiftZ);
          if (bowLen > maxBow && bowLen > 1e-5) {
            m.midShiftX = (m.midShiftX / bowLen) * maxBow;
            m.midShiftZ = (m.midShiftZ / bowLen) * maxBow;
          }
          updateMushroomDerived(m, spec.capUnderRatio);
        }

        // 2. Full-curve 3D Cap-vs-Cap clearance (phototropic lean + radial migration)
        const acx = a.baseX + a.leanX;
        const acz = a.baseZ + a.leanZ;
        const bcx = b.baseX + b.leanX;
        const bcz = b.baseZ + b.leanZ;
        let cdx = bcx - acx;
        let cdz = bcz - acz;
        let cDist = Math.hypot(cdx, cdz);
        if (cDist < 1e-5) {
          const fa = (j * GOLDEN_ANGLE + 0.5) % TAU;
          cdx = Math.cos(fa);
          cdz = Math.sin(fa);
          cDist = 1;
        }

        const vClearance = 0.016;
        const verticalOverlap = a.capBottomY - vClearance < b.capTopY && b.capBottomY - vClearance < a.capTopY;
        const minCapDist = (a.capRadius + b.capRadius) * 1.07;

        if (verticalOverlap && cDist < minCapDist) {
          anyCollision = true;
          const overlap = minCapDist - cDist;
          const nx = cdx / cDist;
          const nz = cdz / cDist;

          const maxLeanB = b.height * 0.44;
          b.leanX += nx * overlap * 0.52;
          b.leanZ += nz * overlap * 0.52;
          const leanLenB = Math.hypot(b.leanX, b.leanZ);
          if (leanLenB > maxLeanB && leanLenB > 1e-5) {
            const excess = leanLenB - maxLeanB;
            b.leanX = (b.leanX / leanLenB) * maxLeanB;
            b.leanZ = (b.leanZ / leanLenB) * maxLeanB;
            b.baseX += (b.leanX / maxLeanB) * excess * 1.15;
            b.baseZ += (b.leanZ / maxLeanB) * excess * 1.15;
          } else {
            b.baseX += nx * overlap * 0.56;
            b.baseZ += nz * overlap * 0.56;
          }
          // Arch the stipe gracefully in the direction of phototropic escape
          b.midShiftX += nx * overlap * 0.16;
          b.midShiftZ += nz * overlap * 0.16;

          if (i > 0) {
            a.baseX -= nx * overlap * 0.24;
            a.baseZ -= nz * overlap * 0.24;
          }
          updateMushroomDerived(a, spec.capUnderRatio);
          updateMushroomDerived(b, spec.capUnderRatio);
        }

        // 3. Full-curve 3D Cap-vs-Other-Stem collision detection across ALL Bezier stem samples!
        for (const [capOwner, stemOwner] of [
          [a, b],
          [b, a],
        ] as const) {
          const capX = capOwner.baseX + capOwner.leanX;
          const capZ = capOwner.baseZ + capOwner.leanZ;
          const capMinY = capOwner.capBottomY - stemOwner.stemRadius * 1.1 - 0.014;
          const capMaxY = capOwner.capTopY + stemOwner.stemRadius * 0.8 + 0.014;

          for (const tS of stemSamples) {
            const pS = sampleBezierPoint(stemOwner.stemCurve, tS).position;
            if (pS[1] < capMinY || pS[1] > capMaxY) continue;

            const stemRAtT = stemOwner.stemRadius * lerp(1.20, 0.78, tS);
            let sdx = capX - pS[0];
            let sdz = capZ - pS[2];
            let sDist = Math.hypot(sdx, sdz);
            const minClear = capOwner.capRadius * 1.05 + stemRAtT * 1.48 + 0.010;
            if (sDist < minClear) {
              anyCollision = true;
              if (sDist < 1e-5) {
                sdx = 1;
                sdz = 0;
                sDist = 1;
              }
              const nx = sdx / sDist;
              const nz = sdz / sDist;
              const push = minClear - sDist + 0.008;

              capOwner.baseX += nx * push * 0.62;
              capOwner.baseZ += nz * push * 0.62;
              capOwner.leanX += nx * push * 0.34;
              capOwner.leanZ += nz * push * 0.34;
              // Morphologically curve the neighbor's stipe around the encroaching cap!
              const midWeight = Math.sin(tS * Math.PI);
              stemOwner.midShiftX -= nx * push * 0.28 * midWeight;
              stemOwner.midShiftZ -= nz * push * 0.28 * midWeight;
              updateMushroomDerived(capOwner, spec.capUnderRatio);
              updateMushroomDerived(stemOwner, spec.capUnderRatio);
            }
          }
        }
      }
    }

    if (!anyCollision) break;
  }

  // Re-center cluster around (0, 0) in XZ so camera framing stays perfectly balanced
  let avgX = 0;
  let avgZ = 0;
  for (const m of placed) {
    avgX += m.baseX + m.leanX * 0.4;
    avgZ += m.baseZ + m.leanZ * 0.4;
  }
  avgX /= Math.max(1, placed.length);
  avgZ /= Math.max(1, placed.length);
  for (const m of placed) {
    m.baseX -= avgX;
    m.baseZ -= avgZ;
    updateMushroomDerived(m, spec.capUnderRatio);
  }

  // Stage 2: Biological Morphological Adaptation (Phototropic Cap Tilt + Facing Margin Flattening)
  for (let i = 0; i < placed.length; i++) {
    const a = placed[i]!;
    const acx = a.baseX + a.leanX;
    const acz = a.baseZ + a.leanZ;
    let tiltX = (a.leanX / Math.max(0.08, a.height)) * 0.22;
    let tiltZ = (a.leanZ / Math.max(0.08, a.height)) * 0.22;
    const constraints: CapNeighborConstraint[] = [];

    for (let j = 0; j < placed.length; j++) {
      if (i === j) continue;
      const b = placed[j]!;
      const bcx = b.baseX + b.leanX;
      const bcz = b.baseZ + b.leanZ;
      const dx = bcx - acx;
      const dz = bcz - acz;
      const cDist = Math.hypot(dx, dz);
      if (cDist < 1e-5) continue;

      const sameBand = a.capBottomY - 0.04 < b.capTopY && b.capBottomY - 0.04 < a.capTopY;
      const proxThreshold = (a.capRadius + b.capRadius) * 1.32;

      if (sameBand && cDist < proxThreshold) {
        // Tilt cap gently away from close neighbor toward open sky
        const prox = 1 - cDist / proxThreshold;
        const heightBias = b.capTopY >= a.capTopY ? 1.25 : 0.70;
        tiltX -= (dx / cDist) * prox * 0.18 * heightBias;
        tiltZ -= (dz / cDist) * prox * 0.18 * heightBias;

        // Subtle biological margin indentation on the facing arc (thigmomorphogenesis)
        const neighborAngle = Math.atan2(dz, dx);
        const safeFacingRadius = Math.min(a.capRadius * (1 - 0.10 * prox), cDist - b.capRadius - 0.012);
        constraints.push({
          neighborAngle,
          maxAllowedRadius: Math.max(a.capRadius * 0.72, safeFacingRadius),
          angularHalfWidth: 0.92,
        });
      }
    }

    const tiltMag = Math.hypot(tiltX, tiltZ);
    const maxTilt = 0.28; // ~16 deg natural phototropic tilt
    if (tiltMag > maxTilt) {
      tiltX = (tiltX / tiltMag) * maxTilt;
      tiltZ = (tiltZ / tiltMag) * maxTilt;
    }
    a.capAxis = normalizeVector([tiltX, 1, tiltZ]);
    a.marginConstraints = constraints;
  }

  return placed;
}

/**
 * Sculpted individual 3D radial gill blades (lamellae + secondary lamellulae) tucked cleanly inside a tilted cap!
 */
function appendRadial3DGills(
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  top: ReadonlyVector3Tuple,
  capAxis: ReadonlyVector3Tuple,
  innerRadius: number,
  underDrop: number,
  gillDepth: number,
  gillCount: number,
  innerCol: ReadonlyVector3Tuple,
  edgeCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  if (lod === 2) return;
  const { up, right, forward } = buildCapFrame(capAxis);
  const count = lod === 0 ? gillCount : Math.max(12, Math.round(gillCount * 0.55));
  const steps = lod === 0 ? 4 : 2;

  for (let g = 0; g < count; g++) {
    const a = (g / count) * TAU;
    const isSecondary = g % 2 === 1;
    const outerR = evaluateAdaptedCapRadius(m, a) * 0.94;
    const rStart = isSecondary ? lerp(innerRadius, outerR, 0.44) : innerRadius;
    if (outerR <= rStart + 0.004) continue;

    const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
    const tanDir = addVectors(scaleVector(right, -Math.sin(a)), scaleVector(forward, Math.cos(a)));
    const startV = capMesh.positions.length / 3;
    const startI = capMesh.indices.length;
    const rows = 1; // top ceiling -> free gill blade edge

    for (let r = 0; r <= rows; r++) {
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const rr = lerp(rStart, outerR, u);
        // Arch gently from stipe attachment out to cap margin
        const arch = Math.sin(u * Math.PI) * gillDepth * (isSecondary ? 0.68 : 1.0);
        const yCeiling = -underDrop + (1 - u) * gillDepth * 0.42;
        const yVal = r === 0 ? yCeiling + gillDepth * 0.32 : yCeiling - arch;
        const pos = addVectors(top, addVectors(scaleVector(radDir, rr), scaleVector(up, yVal)));
        const col = r === 0 ? scaleVector(innerCol, 0.72) : mixVectors(innerCol, edgeCol, u);
        appendMeshVertex(capMesh, pos, tanDir, 0.5 + 0.4 * u * Math.cos(a), 0.5 + 0.4 * u * Math.sin(a), col, 0);
      }
    }
    appendQuadGridIndices(capMesh, startV, rows, steps);
    recomputeSmoothGridNormals(capMesh, startV, startI, rows, steps, { weldPeriodicColumn: false });
  }
}

/** Torn layered bulbous volva cup wrapping the stipe base of Amanita mushrooms. */
function appendVolvaCollar(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: ReadonlyVector3Tuple,
  stemRadius: number,
  stemCream: ReadonlyVector3Tuple,
  spotWhite: ReadonlyVector3Tuple,
  seedInt: number,
  lod: 0 | 1 | 2,
): void {
  if (lod === 2) return;
  const volvaH = stemRadius * 1.95;
  appendSeamlessLatheSolid(stemMesh, {
    center: [basePos[0], volvaH * 0.46, basePos[2]],
    axis: [0, 1, 0],
    height: volvaH,
    rings: lod === 0 ? 7 : 4,
    sides: lod === 0 ? 16 : 10,
    topCavityDepth: volvaH * 0.34,
    radiusFn: (t, a) => {
      const sac = lerp(1.38, 1.46, Math.sin(t * Math.PI * 0.75)) * (1 - Math.pow(t, 2.4) * 0.22);
      const tornRim = t > 0.58 ? 1 + ((t - 0.58) / 0.42) * 0.16 * Math.sin(a * 5 + seedInt) : 1;
      const bump = 1 + 0.06 * Math.cos(a * 8 - t * 6 + seedInt);
      return stemRadius * sac * tornRim * bump;
    },
    colorFn: (t, a) => {
      const dirt = Math.exp(-t * 4.5);
      const base = mixVectors(scaleVector(stemCream, 0.74), spotWhite, 0.25 + 0.65 * t);
      return scaleVector(base, 0.88 + 0.12 * Math.sin(a * 5 + seedInt) - dirt * 0.14);
    },
  });
}

function appendAmanitaMushroom(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  capPrimary: Vector3Tuple,
  stemCream: Vector3Tuple,
  spotWhite: Vector3Tuple,
  spotIntensity: number,
  lod: 0 | 1 | 2,
): void {
  const basePos: Vector3Tuple = [m.baseX, 0, m.baseZ];
  const top: Vector3Tuple = [m.baseX + m.leanX, m.height, m.baseZ + m.leanZ];
  const { up, right, forward } = buildCapFrame(m.capAxis);

  // Silky longitudinally striated curved stipe following solved phototropic Bezier
  appendCappedBezierTube(stemMesh, {
    curve: m.stemCurve,
    segments: lod === 0 ? 12 : 7,
    sides: lod === 0 ? 14 : 9,
    radiusStart: m.stemRadius * 1.16,
    radiusEnd: m.stemRadius * 0.70,
    colorStart: scaleVector(stemCream, 0.82),
    colorEnd: stemCream,
    radiusProfile: (t, a) => {
      const bulb = 1 + 0.36 * Math.exp(-Math.pow((t - 0.07) / 0.13, 2));
      const stria = 1 + 0.025 * Math.cos(a * 12 + m.seedInt);
      return bulb * stria * (1 + 0.03 * Math.sin(t * Math.PI * 5));
    },
    capStart: true,
    capEnd: true,
  });

  // Layered torn bulbous volva cup at base
  appendVolvaCollar(stemMesh, basePos, m.stemRadius, stemCream, spotWhite, m.seedInt, lod);

  // Pleated hanging annulus skirt safely below the gills
  if (lod < 2 && m.height > m.capHeight * 1.28) {
    const ringT = clamp(0.65, 0.46, (m.capBottomY - m.capHeight * 0.16) / Math.max(0.05, m.height));
    const ringSample = sampleBezierPoint(m.stemCurve, ringT);
    const ringAxis = normalizeVector(ringSample.tangent);
    const ringH = Math.min(m.capRadius * 0.24, m.height * 0.20);
    appendSeamlessLatheSolid(stemMesh, {
      center: ringSample.position,
      axis: ringAxis,
      height: ringH,
      rings: lod === 0 ? 7 : 4,
      sides: lod === 0 ? 20 : 12,
      radiusFn: (t, a) => {
        const skirt = lerp(m.stemRadius * 1.62, m.stemRadius * 0.74, Math.pow(t, 0.68));
        const pleat = 1 + (1 - t) * (0.14 * Math.sin(a * 9 + m.seedInt) + 0.08 * Math.cos(a * 17));
        return skirt * pleat;
      },
      colorFn: (t, a) => {
        const fold = 0.5 + 0.5 * Math.sin(a * 9 + m.seedInt);
        const col = mixVectors(scaleVector(stemCream, 0.88), spotWhite, 0.32 + 0.52 * (1 - t));
        return scaleVector(col, 0.90 + 0.10 * fold);
      },
    });
  }

  // High-res morphologically adapted domed cap in tilted phototropic frame + subtle margin striations
  const rings = lod === 0 ? 16 : lod === 1 ? 10 : 6;
  const sides = lod === 0 ? 30 : lod === 1 ? 18 : 10;
  const startVertex = capMesh.positions.length / 3;
  const startIndex = capMesh.indices.length;
  const capDeep = scaleVector(capPrimary, 0.62);
  const capCrown = mixVectors(capPrimary, [0.95, 0.32, 0.08], 0.14);
  const capMarginWarm = mixVectors(capPrimary, [1.0, 0.72, 0.26], 0.22);
  const gillColor = scaleVector(stemCream, 0.92);
  const gillShadow = scaleVector(stemCream, 0.66);

  const sampleCapSurface = (domeFrac: number, a: number): { pos: Vector3Tuple; normal: Vector3Tuple } => {
    const adaptedR = evaluateAdaptedCapRadius(m, a);
    const wobble = 1 + 0.028 * Math.sin(a * 3 + m.seedInt) + 0.016 * Math.cos(a * 5 - m.seedInt);
    const striaMargin = domeFrac > 0.68 ? 1 + 0.012 * ((domeFrac - 0.68) / 0.32) * Math.cos(a * 36) : 1;
    const r = adaptedR * Math.sin(domeFrac * Math.PI * 0.52) * wobble * striaMargin;
    const yOff = m.capHeight * Math.cos(domeFrac * Math.PI * 0.5) - m.capHeight * 0.15;
    const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
    const pos = addVectors(top, addVectors(scaleVector(radDir, r), scaleVector(up, yOff)));
    const normal = normalizeVector(
      addVectors(scaleVector(radDir, Math.sin(domeFrac * Math.PI * 0.5)), scaleVector(up, Math.cos(domeFrac * Math.PI * 0.5))),
    );
    return { pos, normal };
  };

  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const isUnder = t > 0.70;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU;
      const adaptedR = evaluateAdaptedCapRadius(m, a);
      const wobble = 1 + 0.028 * Math.sin(a * 3 + m.seedInt) + 0.016 * Math.cos(a * 5 - m.seedInt);
      let r: number;
      let yOff: number;
      let col: Vector3Tuple;

      if (!isUnder) {
        const k = t / 0.70;
        const striaMargin = k > 0.68 ? 1 + 0.012 * ((k - 0.68) / 0.32) * Math.cos(a * 36) : 1;
        r = adaptedR * Math.sin(k * Math.PI * 0.52) * wobble * striaMargin;
        yOff = m.capHeight * Math.cos(k * Math.PI * 0.5) - m.capHeight * 0.15;
        const baseMix = k < 0.32 ? mixVectors(capCrown, capPrimary, k / 0.32) : mixVectors(capPrimary, capDeep, (k - 0.32) / 0.68);
        col = k > 0.78 ? mixVectors(baseMix, capMarginWarm, ((k - 0.78) / 0.22) * 0.55) : baseMix;
      } else {
        const k = (t - 0.70) / 0.30;
        r = adaptedR * (1.0 - k * 0.80) * wobble;
        // Concave vaulted underside ceiling housing our true 3D gill lamellae
        yOff = -m.capHeight * 0.15 + Math.sin(k * Math.PI * 0.5) * m.capHeight * 0.24;
        const gillTone = 0.5 + 0.5 * Math.cos(a * 30);
        col = mixVectors(gillShadow, gillColor, 0.32 + 0.58 * gillTone);
      }

      const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
      const pos = addVectors(top, addVectors(scaleVector(radDir, r), scaleVector(up, yOff)));
      const radNorm = clamp(r / Math.max(1e-4, m.capRadius), 0, 1);
      const uvU = 0.5 + 0.45 * radNorm * Math.cos(a);
      const uvV = 0.5 + 0.45 * radNorm * Math.sin(a);
      appendMeshVertex(capMesh, pos, isUnder ? scaleVector(up, -1) : up, uvU, uvV, col, 0);
    }
  }
  appendQuadGridIndices(capMesh, startVertex, rings, sides);
  recomputeSmoothGridNormals(capMesh, startVertex, startIndex, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: up,
  });

  // Real 3D individual radial gill lamellae underneath the Amanita cap!
  appendRadial3DGills(
    capMesh,
    m,
    top,
    m.capAxis,
    m.stemRadius * 0.82,
    m.capHeight * 0.14,
    m.capHeight * 0.18,
    30,
    gillShadow,
    gillColor,
    lod,
  );

  // Organic pillowy-craggy velar warts (remnants of the universal veil — denser near crown, cream-ochre base to ivory peak)
  if (spotIntensity > 0.15 && lod < 2) {
    const spotCount = Math.max(10, Math.round((lod === 0 ? 26 : 12) * clamp(spotIntensity, 0.25, 1)));
    for (let sp = 0; sp < spotCount; sp++) {
      const frac = (sp + 0.28) / spotCount;
      // Concentrate fuller warts near the upper/mid dome like real Amanita muscaria
      const domeK = 0.06 + Math.pow(frac, 0.56) * 0.78;
      const ang = sp * GOLDEN_ANGLE + m.seedInt * 0.7;
      const { pos: spotPos, normal: spotNormal } = sampleCapSurface(domeK, ang);
      const sizeNoise = 0.72 + 0.52 * Math.abs(Math.sin(sp * 4.3 + m.seedInt));
      const spotR = m.capRadius * lerp(0.092, 0.036, domeK) * sizeNoise;
      const crustH = spotR * lerp(0.68, 0.44, domeK);
      appendSeamlessLatheSolid(stemMesh, {
        center: addVectors(spotPos, scaleVector(spotNormal, crustH * 0.24)),
        axis: spotNormal,
        height: crustH,
        rings: 5,
        sides: 8,
        radiusFn: (t, a) => {
          const profile = Math.pow(Math.sin(Math.pow(t, 0.64) * Math.PI), 0.52) * lerp(1.16, 0.56, t);
          const angularity = 1 + 0.16 * Math.sin(a * 3 + sp * 2.1) + 0.10 * Math.cos(a * 5 - sp);
          return spotR * profile * angularity;
        },
        colorFn: t => mixVectors(mixVectors(stemCream, [0.84, 0.72, 0.44], 0.28), spotWhite, 0.25 + 0.75 * t),
      });
    }
  }
}

function appendBoleteMushroom(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  capPrimary: Vector3Tuple,
  stemCream: Vector3Tuple,
  poreAccent: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const top: Vector3Tuple = [m.baseX + m.leanX, m.height, m.baseZ + m.leanZ];
  const { up, right, forward } = buildCapFrame(m.capAxis);

  // Plump bulbous barrel-shaped porcini stipe with reticulated upper netting relief
  appendCappedBezierTube(stemMesh, {
    curve: m.stemCurve,
    segments: lod === 0 ? 14 : 8,
    sides: lod === 0 ? 16 : 10,
    radiusStart: m.stemRadius * 0.94,
    radiusEnd: m.stemRadius * 0.72,
    colorStart: scaleVector(stemCream, 0.82),
    colorEnd: mixVectors(stemCream, capPrimary, 0.22),
    radiusProfile: (t, a) => {
      const belly = 1 + 0.44 * Math.sin(Math.pow(t, 0.70) * Math.PI);
      const reticNet = t > 0.42 ? 1 + 0.036 * Math.abs(Math.sin(a * 10 + t * 22) * Math.cos(a * 10 - t * 22)) : 1;
      return belly * reticNet;
    },
    capStart: true,
    capEnd: true,
  });

  // Thick velvety chestnut bun cap + convex spongy dimpled olive-yellow pore cushion underneath
  const rings = lod === 0 ? 16 : 9;
  const sides = lod === 0 ? 28 : 16;
  const startV = capMesh.positions.length / 3;
  const startI = capMesh.indices.length;
  const capMargin = mixVectors(capPrimary, stemCream, 0.32);
  const poreDeep = scaleVector(poreAccent, 0.72);

  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const isUnder = t > 0.62;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU;
      const adaptedR = evaluateAdaptedCapRadius(m, a);
      const wobble = 1 + 0.042 * Math.sin(a * 3 + m.seedInt) + 0.022 * Math.cos(a * 5);
      let r: number;
      let yOff: number;
      let col: Vector3Tuple;

      if (!isUnder) {
        const k = t / 0.62;
        r = adaptedR * Math.pow(Math.sin(k * Math.PI * 0.5), 0.76) * wobble;
        const bump = 0.018 * m.capHeight * Math.sin(a * 6 + k * 9 + m.seedInt);
        yOff = m.capHeight * Math.cos(k * Math.PI * 0.52) - m.capHeight * 0.12 + bump;
        col = mixVectors(scaleVector(capPrimary, 0.82), capMargin, Math.pow(k, 1.9));
      } else {
        const k = (t - 0.62) / 0.38;
        r = adaptedR * (1 - k * 0.74) * wobble;
        // Spongy micro-dimpled pore cushion bowing gently downward
        const spongeDimple = 0.010 * m.capRadius * Math.sin(a * 22) * Math.sin(k * Math.PI * 8);
        yOff = -m.capHeight * 0.12 - Math.sin(k * Math.PI) * m.capHeight * 0.20 + spongeDimple;
        const poreTone = 0.5 + 0.5 * Math.sin(a * 22 + k * 16);
        col = mixVectors(poreDeep, poreAccent, 0.32 + 0.52 * Math.sin(k * Math.PI) + 0.16 * poreTone);
      }

      const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
      const pos = addVectors(top, addVectors(scaleVector(radDir, r), scaleVector(up, yOff)));
      const radNorm = clamp(r / Math.max(1e-4, m.capRadius), 0, 1);
      appendMeshVertex(capMesh, pos, isUnder ? scaleVector(up, -1) : up, 0.5 + 0.45 * radNorm * Math.cos(a), 0.5 + 0.45 * radNorm * Math.sin(a), col, 0);
    }
  }
  appendQuadGridIndices(capMesh, startV, rings, sides);
  recomputeSmoothGridNormals(capMesh, startV, startI, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: up,
  });
}

function appendChanterelleMushroom(
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  primary: Vector3Tuple,
  secondary: Vector3Tuple,
  accent: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  // Curved Bezier-extruded funnel body with deeply wavy lobed trumpet rim & forked decurrent false-gill ridges!
  const rings = lod === 0 ? 22 : 12;
  const sides = lod === 0 ? 34 : 18;
  const startV = capMesh.positions.length / 3;
  const startI = capMesh.indices.length;

  // Sweep from base (t=0) up curved stem -> flaring wavy trumpet rim (t=0.80) -> recessed funnel interior bowl (t=1.0)
  for (let row = 0; row <= rings; row++) {
    const rawT = row / rings;
    const isInterior = rawT > 0.78;
    const spineT = isInterior ? lerp(1.0, 0.74, (rawT - 0.78) / 0.22) : rawT / 0.78;
    const sample = sampleBezierPoint(m.stemCurve, clamp(spineT, 0, 1));
    const tangent = normalizeVector(sample.tangent);
    const { right, up: bitangent } = createOrthonormalBasis(tangent);

    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU;
      const adaptedR = evaluateAdaptedCapRadius(m, a);
      const radialDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(bitangent, Math.sin(a)));
      const lobeRuffle = 1 + 0.18 * Math.sin(a * 5 + m.seedInt) + 0.11 * Math.cos(a * 8 - m.seedInt * 1.3);

      let rad: number;
      let yLift = 0;
      let col: Vector3Tuple;

      if (!isInterior) {
        const k = rawT / 0.78;
        const flare =
          k < 0.55
            ? lerp(m.stemRadius * 0.85, m.stemRadius * 1.48, Math.pow(k / 0.55, 1.35))
            : lerp(m.stemRadius * 1.48, adaptedR * 1.06, Math.pow((k - 0.55) / 0.45, 0.68));
        const ruffleWeight = clamp((k - 0.56) / 0.44, 0, 1);
        // Forking decurrent false gill ridges running down the exterior funnel!
        const forkFreq = k > 0.66 ? 28 : 14;
        const falseGill = k > 0.28 ? 1 + 0.065 * Math.sin(k * Math.PI) * Math.cos(a * forkFreq + Math.sin(a * 7) * 0.4) : 1;
        rad = flare * lerp(1, lobeRuffle, ruffleWeight) * falseGill;
        yLift = ruffleWeight * m.capHeight * 0.34 * Math.sin(a * 5 + m.seedInt);
        const gillTone = 0.5 + 0.5 * Math.cos(a * forkFreq);
        const base = mixVectors(secondary, primary, clamp(k * 1.15, 0, 1));
        col = scaleVector(mixVectors(base, accent, ruffleWeight * 0.55), 0.84 + 0.18 * gillTone);
      } else {
        const ik = (rawT - 0.78) / 0.22; // 0 = outer rim -> 1 = deep funnel center
        rad = adaptedR * 1.06 * lobeRuffle * (1 - ik * 0.96);
        yLift = (1 - ik) * m.capHeight * 0.34 * Math.sin(a * 5 + m.seedInt) - ik * m.capHeight * 0.26;
        col = mixVectors(accent, scaleVector(primary, 0.78), ik * 0.85);
      }

      const pos: Vector3Tuple = [
        sample.position[0] + radialDir[0] * rad,
        sample.position[1] + radialDir[1] * rad + yLift,
        sample.position[2] + radialDir[2] * rad,
      ];
      const radNorm = clamp(rad / Math.max(1e-4, m.capRadius), 0, 1);
      appendMeshVertex(
        capMesh,
        pos,
        radialDir,
        0.5 + 0.45 * radNorm * Math.cos(a),
        0.5 + 0.45 * radNorm * Math.sin(a),
        col,
        0,
      );
    }
  }
  appendQuadGridIndices(capMesh, startV, rings, sides);
  recomputeSmoothGridNormals(capMesh, startV, startI, rings, sides, { weldPeriodicColumn: true });
}

function appendMorelMushroom(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  primary: Vector3Tuple,
  stemCream: Vector3Tuple,
  pitDark: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  // Deeply grooved pale cream hollow-look stipe along lower 54% of solved curve
  const stemCurveLower: BezierPoints = {
    p0: m.stemCurve.p0,
    p1: sampleBezierPoint(m.stemCurve, 0.18).position,
    p2: sampleBezierPoint(m.stemCurve, 0.36).position,
    p3: sampleBezierPoint(m.stemCurve, 0.54).position,
  };
  const stemTop = stemCurveLower.p3;

  appendCappedBezierTube(stemMesh, {
    curve: stemCurveLower,
    segments: lod === 0 ? 10 : 6,
    sides: lod === 0 ? 14 : 9,
    radiusStart: m.stemRadius * 1.10,
    radiusEnd: m.stemRadius * 0.80,
    colorStart: scaleVector(stemCream, 0.84),
    colorEnd: stemCream,
    radiusProfile: (t, a) => {
      const baseGrooves = 1 + 0.14 * (1 - t * 0.65) * Math.sin(a * 6 + m.seedInt);
      return baseGrooves * (1 + 0.04 * Math.cos(a * 11 - t * 8));
    },
    capStart: true,
    capEnd: true,
  });

  // Sculpted organic irregular Voronoi-like honeycomb cap (anastomosing sharp pale ridges + deep shadowed polygonal pits!)
  const headH = Math.max(m.capHeight, m.height * 0.68);
  const headAxis = m.capAxis;
  const headCenter: Vector3Tuple = [
    stemTop[0] + headAxis[0] * headH * 0.42,
    stemTop[1] + headAxis[1] * headH * 0.42,
    stemTop[2] + headAxis[2] * headH * 0.42,
  ];
  const ridgeHighlight = mixVectors(primary, stemCream, 0.42);

  // Deterministic cellular pit centers on (a, t) cylinder for deep irregular Morchella honeycomb geometry
  const pitCenters: [number, number][] = [];
  for (let p = 0; p < 34; p++) {
    const pa = ((p * GOLDEN_ANGLE * 1.7 + m.seedInt * 0.37) % TAU + TAU) % TAU;
    const pt = 0.06 + ((p + 0.5) / 34) * 0.88;
    pitCenters.push([pa, pt]);
  }
  const evaluateMorelCell = (t: number, a: number): number => {
    let d1 = 99;
    let d2 = 99;
    for (const [pa, pt] of pitCenters) {
      let da = Math.abs(a - pa);
      if (da > Math.PI) da = TAU - da;
      const dt = (t - pt) * 4.0;
      const d = Math.hypot(da * 0.92, dt);
      if (d < d1) {
        d2 = d1;
        d1 = d;
      } else if (d < d2) {
        d2 = d;
      }
    }
    // Sharp narrow pale honeycomb ridges framing deep shadowed polygonal alveolar pits
    return clamp(1 - (d2 - d1) * 3.1, 0, 1);
  };

  const deepCavityCol = scaleVector(pitDark, 0.44);
  appendSeamlessLatheSolid(capMesh, {
    center: headCenter,
    axis: headAxis,
    height: headH,
    rings: lod === 0 ? 30 : 14,
    sides: lod === 0 ? 34 : 16,
    radiusFn: (t, a) => {
      const adaptedR = evaluateAdaptedCapRadius(m, a);
      // True blunt rounded-ovoid Morchella silhouette (vertical tangent at apex — never a pointy beak!)
      const sphere = Math.sqrt(Math.max(0, 1 - Math.pow(2 * t - 1, 2)));
      const ovoid = Math.pow(sphere, 0.76) * lerp(1.06, 0.70, t);
      const ridge = evaluateMorelCell(t, a);
      const pitDepth = (1 - ridge) * Math.pow(Math.sin(t * Math.PI), 0.48);
      return adaptedR * ovoid * (1.12 - 0.30 * pitDepth);
    },
    colorFn: (t, a) => {
      const ridge = evaluateMorelCell(t, a);
      const poleSoft = 1 - 0.45 * Math.pow(Math.max(0, (t - 0.84) / 0.16), 2);
      const effectiveRidge = lerp(1, ridge, poleSoft);
      return mixVectors(deepCavityCol, ridgeHighlight, Math.pow(effectiveRidge, 0.65));
    },
  });
}

function appendInkcapMushroom(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  primary: Vector3Tuple,
  stemCream: Vector3Tuple,
  inkRim: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const top: Vector3Tuple = [m.baseX + m.leanX, m.height, m.baseZ + m.leanZ];
  const { up, right, forward } = buildCapFrame(m.capAxis);

  appendCappedBezierTube(stemMesh, {
    curve: m.stemCurve,
    segments: lod === 0 ? 12 : 7,
    sides: lod === 0 ? 12 : 8,
    radiusStart: m.stemRadius * 1.06,
    radiusEnd: m.stemRadius * 0.62,
    colorStart: scaleVector(stemCream, 0.86),
    colorEnd: stemCream,
    capStart: true,
    capEnd: true,
  });

  // Delicate loose sliding veil ring on the slender Coprinus stipe
  if (lod < 2 && m.height > m.capHeight * 1.15) {
    const ringPt = sampleBezierPoint(m.stemCurve, 0.44);
    appendSeamlessLatheSolid(stemMesh, {
      center: ringPt.position,
      axis: normalizeVector(ringPt.tangent),
      height: m.stemRadius * 0.85,
      rings: 4,
      sides: 12,
      radiusFn: t => lerp(m.stemRadius * 1.32, m.stemRadius * 0.86, t),
      colorFn: () => stemCream,
    });
  }

  // Tall slender bullet-bell Shaggy Mane (Coprinus comatus) cap built cleanly apex-down-to-lip-to-underside
  const bellH = m.capHeight * 1.28;
  const capWarmCrown = mixVectors(primary, [0.74, 0.56, 0.38], 0.52);
  const inkBlack = scaleVector(inkRim, 0.42);
  const rings = lod === 0 ? 22 : 11;
  const sides = lod === 0 ? 32 : 16;
  const startV = capMesh.positions.length / 3;
  const startI = capMesh.indices.length;

  const sampleBellRadius = (k: number, a: number): number => {
    const adaptedR = evaluateAdaptedCapRadius(m, a) * 0.84;
    // Smooth rounded egg-bullet silhouette: rounded dome at k=0 widening gently to tall pleated cylinder at k=1
    const bullet = Math.pow(Math.sin(k * Math.PI * 0.54), 0.64) * lerp(0.84, 1.04, k);
    const pleats = 1 + 0.042 * k * Math.cos(a * 28);
    const shaggyTier = 1 + 0.035 * Math.max(0, Math.sin(k * Math.PI * 5 + Math.sin(a * 5))) * k * (1 - k * 0.25);
    return adaptedR * bullet * pleats * shaggyTier;
  };
  const sampleBellY = (k: number): number => bellH * (0.76 - k * 1.06);

  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const isUnder = t > 0.78;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU;
      let r: number;
      let yOff: number;
      let col: Vector3Tuple;

      if (!isUnder) {
        const k = t / 0.78; // 0 = rounded apex, 1 = bottom deliquescing ink lip
        r = sampleBellRadius(k, a);
        const raggedWave = k > 0.82 ? ((k - 0.82) / 0.18) * bellH * 0.045 * Math.sin(a * 9 + m.seedInt) : 0;
        yOff = sampleBellY(k) + raggedWave;
        const pleat = 0.5 + 0.5 * Math.cos(a * 28);
        const inkThreshold = 0.82 - 0.07 * Math.sin(a * 7 + m.seedInt);
        if (k > inkThreshold) {
          const inkFrac = clamp((k - inkThreshold) / Math.max(0.05, 1 - inkThreshold), 0, 1);
          col = mixVectors(mixVectors(primary, inkRim, 0.35), inkBlack, Math.pow(inkFrac, 0.85));
        } else if (k < 0.26) {
          col = mixVectors(capWarmCrown, primary, k / 0.26);
        } else {
          col = scaleVector(primary, 0.90 + 0.10 * pleat);
        }
      } else {
        const k = (t - 0.78) / 0.22;
        const lipR = sampleBellRadius(1, a);
        r = lerp(lipR, m.stemRadius * 0.68, k);
        yOff = sampleBellY(1) + Math.sin(k * Math.PI * 0.5) * bellH * 0.42;
        col = mixVectors(inkBlack, scaleVector(stemCream, 0.65), k);
      }

      const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
      const pos = addVectors(top, addVectors(scaleVector(radDir, r), scaleVector(up, yOff)));
      const radNorm = clamp(r / Math.max(1e-4, m.capRadius), 0, 1);
      appendMeshVertex(
        capMesh,
        pos,
        isUnder ? scaleVector(up, -1) : up,
        0.5 + 0.45 * radNorm * Math.cos(a),
        0.5 + 0.45 * radNorm * Math.sin(a),
        col,
        0,
      );
    }
  }
  appendQuadGridIndices(capMesh, startV, rings, sides);
  recomputeSmoothGridNormals(capMesh, startV, startI, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: up,
  });

  // Shaggy downward-overlapping flat fibrous scale shingles hugging the mid-bell (Coprinus comatus curls)
  if (lod === 0) {
    const scaleRows = 3;
    for (let sr = 0; sr < scaleRows; sr++) {
      const kRow = lerp(0.32, 0.68, sr / (scaleRows - 1));
      const scalesInRow = 9;
      for (let sc = 0; sc < scalesInRow; sc++) {
        const a = (sc / scalesInRow) * TAU + sr * 0.36 + m.seedInt * 0.2;
        const rSurf = sampleBellRadius(kRow, a) * 0.985;
        const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
        const tanDir = addVectors(scaleVector(right, -Math.sin(a)), scaleVector(forward, Math.cos(a)));
        const baseS = addVectors(top, addVectors(scaleVector(radDir, rSurf), scaleVector(up, sampleBellY(kRow))));
        const flapLen = bellH * 0.14;
        const flapW = m.capRadius * 0.18;
        const sStartV = stemMesh.positions.length / 3;
        const sStartI = stemMesh.indices.length;
        for (let r = 0; r <= 2; r++) {
          const rf = r / 2;
          const outLift = m.capRadius * (0.008 + 0.055 * rf * rf);
          const downDrop = -flapLen * rf;
          const hw = flapW * 0.5 * (1 - rf * 0.52);
          for (let c = 0; c <= 2; c++) {
            const cf = c - 1;
            const pos = addVectors(
              baseS,
              addVectors(
                scaleVector(radDir, outLift),
                addVectors(scaleVector(up, downDrop), scaleVector(tanDir, cf * hw)),
              ),
            );
            const col = mixVectors(primary, capWarmCrown, 0.25 + rf * 0.65);
            appendMeshVertex(stemMesh, pos, radDir, c / 2, rf, col, 0);
          }
        }
        appendQuadGridIndices(stemMesh, sStartV, 2, 2);
        recomputeSmoothGridNormals(stemMesh, sStartV, sStartI, 2, 2, { weldPeriodicColumn: false });
      }
    }
  }

  // Dark inky-edged 3D radial gills tucked cleanly inside the bell underside
  appendRadial3DGills(
    capMesh,
    m,
    addVectors(top, scaleVector(up, sampleBellY(0.95))),
    m.capAxis,
    m.stemRadius * 0.72,
    0,
    bellH * 0.16,
    24,
    scaleVector(stemCream, 0.72),
    inkBlack,
    lod,
  );
}

function appendBioluminescentMushroom(
  stemMesh: PlantMeshBuffers<PropMeshSlot>,
  capMesh: PlantMeshBuffers<PropMeshSlot>,
  m: PlacedMushroom,
  primary: Vector3Tuple,
  stemGlow: Vector3Tuple,
  apexGlow: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const top: Vector3Tuple = [m.baseX + m.leanX, m.height, m.baseZ + m.leanZ];
  const { up, right, forward } = buildCapFrame(m.capAxis);

  // Graceful slender arching translucent-look glowing stipe
  appendCappedBezierTube(stemMesh, {
    curve: m.stemCurve,
    segments: lod === 0 ? 12 : 7,
    sides: lod === 0 ? 10 : 6,
    radiusStart: m.stemRadius * 1.18,
    radiusEnd: m.stemRadius * 0.62,
    colorStart: scaleVector(stemGlow, 0.62),
    colorEnd: apexGlow,
    capStart: true,
    capEnd: true,
  });

  // Delicate luminous mycelial rootlet filaments radiating at base
  if (lod === 0) {
    for (let r = 0; r < 5; r++) {
      const ra = (r / 5) * TAU + m.seedInt;
      const rLen = m.stemRadius * 2.8;
      appendClosedPole(stemMesh, {
        start: [m.baseX, 0.004, m.baseZ],
        end: [m.baseX + Math.cos(ra) * rLen, 0.002, m.baseZ + Math.sin(ra) * rLen],
        radiusStart: m.stemRadius * 0.22,
        radiusEnd: 0.001,
        sides: 3,
        segments: 1,
        colorStart: stemGlow,
        colorEnd: scaleVector(stemGlow, 0.45),
        capStart: false,
        capEnd: true,
      });
    }
  }

  // Delicate fluted translucent umbonate bell cap in tilted phototropic frame
  const rings = lod === 0 ? 15 : 8;
  const sides = lod === 0 ? 28 : 14;
  const startV = capMesh.positions.length / 3;
  const startI = capMesh.indices.length;

  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const isUnder = t > 0.70;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * TAU;
      const adaptedR = evaluateAdaptedCapRadius(m, a);
      let r: number;
      let yOff: number;
      let col: Vector3Tuple;

      if (!isUnder) {
        const k = t / 0.70;
        const flute = 1 + 0.048 * Math.cos(a * 20) * clamp(k, 0, 1);
        r = adaptedR * Math.pow(Math.sin(k * Math.PI * 0.54), 0.84) * flute;
        const umbo = Math.exp(-Math.pow(k / 0.26, 2)) * m.capHeight * 0.32;
        yOff = m.capHeight * 0.78 * Math.cos(k * Math.PI * 0.5) + umbo - m.capHeight * 0.14;
        col = mixVectors(scaleVector(primary, 0.76), apexGlow, Math.pow(k, 1.3) * 0.76 + Math.exp(-Math.pow(k / 0.24, 2)) * 0.28);
      } else {
        const k = (t - 0.70) / 0.30;
        r = adaptedR * (1 - k * 0.82);
        yOff = -m.capHeight * 0.14 + Math.sin(k * Math.PI * 0.5) * m.capHeight * 0.24;
        const gillGlow = 0.5 + 0.5 * Math.cos(a * 24);
        col = mixVectors(primary, apexGlow, 0.45 + 0.55 * gillGlow);
      }

      const radDir = addVectors(scaleVector(right, Math.cos(a)), scaleVector(forward, Math.sin(a)));
      const pos = addVectors(top, addVectors(scaleVector(radDir, r), scaleVector(up, yOff)));
      const radNorm = clamp(r / Math.max(1e-4, m.capRadius), 0, 1);
      appendMeshVertex(capMesh, pos, isUnder ? scaleVector(up, -1) : up, 0.5 + 0.45 * radNorm * Math.cos(a), 0.5 + 0.45 * radNorm * Math.sin(a), col, 0.14 * radNorm);
    }
  }
  appendQuadGridIndices(capMesh, startV, rings, sides);
  recomputeSmoothGridNormals(capMesh, startV, startI, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: up,
  });

  // Glowing 3D radial gills underneath the Mycena bell!
  appendRadial3DGills(
    capMesh,
    m,
    top,
    m.capAxis,
    m.stemRadius * 0.75,
    m.capHeight * 0.12,
    m.capHeight * 0.18,
    24,
    primary,
    apexGlow,
    lod,
  );
}

export function generateMushroomBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const species = (params.subType as MushroomSpecies | undefined) ?? 'amanita';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-mushroom-${species}`));

  const stemMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const capMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const cluster = resolveMushroomCluster(
    species,
    params.width,
    params.height,
    params.depth,
    params.irregularity,
    params.detailCount,
    rng,
  );

  for (const m of cluster) {
    if (species === 'bolete') {
      appendBoleteMushroom(stemMesh, capMesh, m, primary, secondary, accent, recipe.lod);
    } else if (species === 'chanterelle') {
      appendChanterelleMushroom(capMesh, m, primary, secondary, accent, recipe.lod);
    } else if (species === 'morel') {
      appendMorelMushroom(stemMesh, capMesh, m, primary, secondary, accent, recipe.lod);
    } else if (species === 'inkcap') {
      appendInkcapMushroom(stemMesh, capMesh, m, primary, secondary, accent, recipe.lod);
    } else if (species === 'bioluminescent' || species === 'indigo-magecap') {
      appendBioluminescentMushroom(stemMesh, capMesh, m, primary, secondary, accent, recipe.lod);
    } else {
      appendAmanitaMushroom(stemMesh, capMesh, m, primary, secondary, accent, params.accentFactor, recipe.lod);
    }
  }

  const out: PlantMeshBuffers<PropMeshSlot>[] = [];
  if (capMesh.positions.length > 0) out.push(capMesh);
  if (stemMesh.positions.length > 0) out.push(stemMesh);
  alignMeshesToGround(out);
  return out;
}

/**
 * Terraced survival foraging polypores & culinary Shiitake mushrooms on a decaying mossy log grounded at y=0.
 */
export function generateShiitakePolyporeBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const subType = params.subType ?? 'shiitake-log';
  const lod = recipe.lod;
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `shiitake-polypore-${subType}`));

  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);

  const barkMesh = createPlantMeshBuffers<PropMeshSlot>('soil');
  const shelfMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const logLen = Math.max(0.55, params.width * 0.92);
  const logR = clamp(params.depth * 0.22, 0.10, 0.22);
  const barkDark = scaleVector(secondary, 0.68);
  const logCurve: BezierPoints = {
    p0: [-logLen * 0.5, logR * 0.88, -0.04],
    p1: [-logLen * 0.18, logR * 0.98, 0.04],
    p2: [logLen * 0.20, logR * 0.94, -0.03],
    p3: [logLen * 0.5, logR * 0.86, 0.03],
  };

  appendCappedBezierTube(barkMesh, {
    curve: logCurve,
    segments: lod === 0 ? 12 : 7,
    sides: lod === 0 ? 12 : 8,
    radiusStart: logR * 1.06,
    radiusEnd: logR * 0.90,
    colorStart: barkDark,
    colorEnd: secondary,
    radiusProfile: (t, a) => 1 + 0.05 * Math.sin(a * 9 + t * 8),
    capStart: true,
    capEnd: true,
  });

  // Moss cushions on log spine
  const mossSpots = lod === 0 ? 6 : 3;
  for (let m = 0; m < mossSpots; m++) {
    const pt = sampleBezierPoint(logCurve, lerp(0.14, 0.86, m / Math.max(1, mossSpots - 1))).position;
    appendSeamlessLatheSolid(mossMesh, {
      center: [pt[0], pt[1] + logR * 0.82, pt[2]],
      axis: [0, 1, 0],
      height: logR * 0.34,
      rings: 4,
      sides: 7,
      radiusFn: u => logR * 0.55 * Math.sin(u * Math.PI),
      colorFn: u => mixVectors(scaleVector(accent, 0.65), accent, u),
    });
  }

  const isReishi = subType === 'reishi-varnished';
  const isTurkey = subType === 'turkey-tail-shelves';
  const shelfCount = clamp(
    Math.round(params.detailCount * (isTurkey ? 1.8 : isReishi ? 0.9 : 1.2) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.48)),
    5,
    24,
  );

  for (let i = 0; i < shelfCount; i++) {
    const lt = lerp(0.10, 0.90, (i + 0.3 * rng()) / Math.max(1, shelfCount));
    const anchor = sampleBezierPoint(logCurve, clamp(lt, 0.08, 0.92)).position;
    const sideAng = (i % 2 === 0 ? 1 : -1) * lerp(0.45, 1.35, rng());
    const offY = Math.cos(sideAng) * logR * 0.88;
    const offZ = Math.sin(sideAng) * logR * 0.88;
    const attach: Vector3Tuple = [anchor[0], anchor[1] + offY, anchor[2] + offZ];

    if (isTurkey) {
      const fanR = lerp(0.06, 0.11, rng());
      const outDir = normalizeVector([(rng() - 0.5) * 0.25, 0.32, Math.sin(sideAng)]);
      appendSeamlessLatheSolid(shelfMesh, {
        center: addVectors(attach, scaleVector(outDir, fanR * 0.35)),
        axis: [0, 1, 0],
        height: fanR * 0.28,
        rings: lod === 0 ? 6 : 4,
        sides: lod === 0 ? 10 : 7,
        radiusFn: (u, a) => fanR * Math.sin(Math.pow(clamp(u, 0.04, 0.96), 0.7) * Math.PI) * (0.85 + 0.18 * Math.sin(a * 5 + i)),
        colorFn: u => {
          const band = 0.5 + 0.5 * Math.sin(u * Math.PI * 5);
          return mixVectors(scaleVector(primary, 0.7), accent, band * 0.65);
        },
      });
    } else if (isReishi) {
      const stipeEnd: Vector3Tuple = [attach[0], attach[1] + lerp(0.07, 0.14, rng()), attach[2] + Math.sin(sideAng) * 0.05];
      appendClosedPole(barkMesh, {
        start: attach,
        end: stipeEnd,
        radiusStart: 0.018,
        radiusEnd: 0.012,
        sides: 6,
        segments: 2,
        colorStart: scaleVector(primary, 0.55),
        colorEnd: primary,
        capStart: true,
        capEnd: true,
      });
      const capR = lerp(0.075, 0.125, rng());
      appendSeamlessLatheSolid(shelfMesh, {
        center: [stipeEnd[0], stipeEnd[1] + capR * 0.18, stipeEnd[2]],
        axis: normalizeVector([0.1, 1, Math.sin(sideAng) * 0.22]),
        height: capR * 0.36,
        rings: lod === 0 ? 6 : 4,
        sides: lod === 0 ? 12 : 8,
        radiusFn: (u, a) => capR * Math.sin(u * Math.PI) * (0.9 + 0.15 * Math.cos(a * 2 + i)),
        colorFn: u => mixVectors(primary, accent, Math.pow(u, 1.4)),
      });
    } else {
      // Culinary Shiitake log: plump stipes + cracked umber caps + cream gills
      const stipeEnd: Vector3Tuple = [
        attach[0],
        attach[1] + lerp(0.055, 0.11, rng()),
        attach[2] + Math.sin(sideAng) * 0.035,
      ];
      const capR = lerp(0.048, 0.088, rng());
      appendClosedPole(barkMesh, {
        start: attach,
        end: stipeEnd,
        radiusStart: capR * 0.24,
        radiusEnd: capR * 0.18,
        sides: 6,
        segments: 2,
        colorStart: scaleVector(accent, 0.78),
        colorEnd: accent,
        capStart: true,
        capEnd: true,
      });
      appendSeamlessLatheSolid(shelfMesh, {
        center: [stipeEnd[0], stipeEnd[1] + capR * 0.22, stipeEnd[2]],
        axis: normalizeVector([0.08, 1, Math.sin(sideAng) * 0.26]),
        height: capR * 0.52,
        rings: lod === 0 ? 7 : 4,
        sides: lod === 0 ? 12 : 8,
        radiusFn: u => capR * Math.sin(Math.pow(clamp(u, 0.02, 0.98), 0.72) * Math.PI),
        colorFn: (u, a) => {
          const crack = Math.sin(a * 7 + u * 10) > 0.7 ? 0.35 : 0;
          return mixVectors(primary, accent, crack + u * 0.15);
        },
      });
    }
  }

  const out = [barkMesh, shelfMesh, mossMesh].filter(m => m.positions.length > 0 && m.indices.length > 0);
  alignMeshesToGround(out);
  return out;
}

/**
 * Survival & foraging puffballs / Devilstrand mushroom cluster grounded at y=0.
 */
export function generatePuffballDevilstrandBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const subType = params.subType ?? 'devilstrand-fiber';
  const lod = recipe.lod;
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `puffball-devilstrand-${subType}`));

  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);

  const soil = createPlantMeshBuffers<PropMeshSlot>('soil');
  const capMesh = createPlantMeshBuffers<PropMeshSlot>('petals');
  const foliage = createPlantMeshBuffers<PropMeshSlot>('foliage');

  const isDevilstrand = subType === 'devilstrand-fiber';
  const isGiant = subType === 'giant-meadow-puffball';
  const count = clamp(
    Math.round(params.detailCount * (isGiant ? 0.45 : isDevilstrand ? 1.1 : 0.85) * (lod === 0 ? 1.0 : lod === 1 ? 0.72 : 0.5)),
    2,
    14,
  );
  const spread = Math.max(params.width, params.depth) * 0.36;

  // Low moss collar grounding the foraging cluster
  appendSeamlessLatheSolid(foliage, {
    center: [0, 0.012, 0],
    axis: [0, 1, 0],
    height: 0.024,
    rings: 4,
    sides: 10,
    radiusFn: u => spread * 0.85 * Math.sin(u * Math.PI),
    colorFn: () => scaleVector(secondary, 0.78),
  });

  for (let i = 0; i < count; i++) {
    const ang = i * GOLDEN_ANGLE + rng() * 0.3;
    const dist = i === 0 ? 0 : spread * Math.sqrt(i / Math.max(1, count));
    const bx = Math.cos(ang) * dist;
    const bz = Math.sin(ang) * dist;
    const scale = i === 0 ? 1.0 : lerp(0.54, 0.88, rng());

    if (isDevilstrand) {
      // Tall crimson/magenta fibrous survival stalks & ribbed bell caps
      const mh = params.height * scale * lerp(0.85, 1.12, rng());
      const capR = Math.max(0.036, params.width * 0.14 * scale);
      const top: Vector3Tuple = [bx + (rng() - 0.5) * 0.06, mh * 0.86, bz + (rng() - 0.5) * 0.06];
      appendCappedBezierTube(soil, {
        curve: {
          p0: [bx, 0, bz],
          p1: [bx + 0.02, mh * 0.32, bz - 0.015],
          p2: [top[0] - 0.015, mh * 0.65, top[2] + 0.015],
          p3: top,
        },
        segments: lod === 0 ? 8 : 5,
        sides: lod === 0 ? 8 : 6,
        radiusStart: capR * 0.32,
        radiusEnd: capR * 0.22,
        colorStart: secondary,
        colorEnd: mixVectors(secondary, primary, 0.45),
        capStart: true,
        capEnd: true,
      });
      appendSeamlessLatheSolid(capMesh, {
        center: [top[0], top[1] + capR * 0.28, top[2]],
        axis: normalizeVector([top[0] * 0.3, 1, top[2] * 0.3]),
        height: capR * 1.15,
        rings: lod === 0 ? 9 : 6,
        sides: lod === 0 ? 14 : 9,
        radiusFn: (u, a) => {
          const dome = Math.pow(Math.sin(Math.pow(clamp(u, 0.02, 0.98), 0.72) * Math.PI), 0.74);
          const fiberRib = 1 + 0.06 * Math.cos(a * 12);
          return capR * dome * fiberRib;
        },
        colorFn: u => mixVectors(primary, accent, Math.pow(u, 1.35)),
      });
    } else {
      // Sculpted pear/globose Puffball (Lycoperdon / Calvatia) with apical spore ostiole
      const pR = (isGiant ? params.width * 0.24 : params.width * 0.14) * scale;
      const pH = pR * (isGiant ? 1.55 : 2.15);
      appendSeamlessLatheSolid(capMesh, {
        center: [bx, pH * 0.5, bz],
        axis: [0, 1, 0],
        height: pH,
        rings: lod === 0 ? 12 : 7,
        sides: lod === 0 ? 16 : 10,
        topCavityDepth: isGiant ? pR * 0.05 : pR * 0.22,
        radiusFn: (u, a) => {
          const profile = isGiant
            ? Math.pow(Math.sin(clamp(u, 0.02, 0.98) * Math.PI), 0.65)
            : lerp(0.42, 1.0, Math.pow(clamp(u, 0.04, 0.72) / 0.72, 0.7)) * Math.sin(clamp(u, 0.02, 0.98) * Math.PI);
          const bump = 1 + (isGiant ? 0.04 : 0.06) * Math.sin(a * 7 + u * 14 + i);
          return pR * profile * bump;
        },
        colorFn: u => mixVectors(scaleVector(secondary, 0.85), mixVectors(primary, accent, u * 0.3), u),
      });
    }
  }

  const out = [capMesh, soil, foliage].filter(m => m.positions.length > 0 && m.indices.length > 0);
  alignMeshesToGround(out);
  return out;
}
