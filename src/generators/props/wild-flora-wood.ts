import {
  appendCappedBezierTube,
  appendClosedPole,
  appendHighResBotanicalLeaf,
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
  dotProduct,
  lerp,
  mixVectors,
  normalizeVector,
  scaleVector,
  srgbHexToLinear,
} from '../../core/geometry/vector';
import type { ReadonlyVector3Tuple, Vector3Tuple } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';

export type FallenLogSubtype = 'broken-splintered' | 'cut-mossy' | 'hollow-log';
export type StumpSubtype = 'fresh-cut' | 'splintered-storm' | 'mossy-ancient';
export type FallenBranchSubtype = 'oak-gnarled' | 'birch-pale' | 'pine-conifer' | 'driftwood' | 'bamboo-cane';

/** Thick 3D layered semicircular bracket shelf fungus (Trametes / orelha-de-pau) with banded top cap and cream pore underside. */
export function appendBracketFungus(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  outDir: ReadonlyVector3Tuple,
  radius: number,
  innerCol: ReadonlyVector3Tuple,
  rimCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const fwd = normalizeVector([outDir[0], 0.08, outDir[2]]);
  const right = normalizeVector(crossProduct([0, 1, 0], fwd));
  const up = normalizeVector(crossProduct(fwd, right));
  const rings = lod === 0 ? 8 : 4;
  const cols = lod === 0 ? 16 : 8;
  const poreCol = scaleVector(rimCol, 0.88);
  const startV = mesh.positions.length / 3;
  const startI = mesh.indices.length;

  const profileRows = rings * 2;
  for (let row = 0; row <= profileRows; row++) {
    const isBottom = row > rings;
    const rFrac = isBottom ? (profileRows - row) / rings : row / rings;
    const thickness = radius * 0.22 * Math.pow(1 - rFrac * 0.76, 0.85) * Math.sin(clamp(rFrac * 0.85 + 0.15, 0.08, 1) * Math.PI * 0.85);
    const archY = Math.sin(rFrac * Math.PI * 0.85) * radius * 0.10 - rFrac * rFrac * radius * 0.06;
    const yOff = isBottom ? archY - thickness : archY + thickness * 0.55;
    const band = 0.5 + 0.5 * Math.sin(rFrac * Math.PI * 10);
    const deepUmber = scaleVector(innerCol, 0.42);
    const warmCinnamon = mixVectors(innerCol, [0.76, 0.46, 0.20], 0.52);
    const col = isBottom
      ? scaleVector(poreCol, 0.80 + 0.16 * rFrac)
      : rFrac > 0.86
        ? rimCol
        : rFrac < 0.28
          ? mixVectors(deepUmber, warmCinnamon, rFrac / 0.28 * 0.55)
          : mixVectors(deepUmber, warmCinnamon, 0.24 + 0.72 * band);

    for (let c = 0; c <= cols; c++) {
      const a = (c / cols - 0.5) * Math.PI * 1.18;
      const fanR = radius * rFrac * (0.94 + 0.10 * Math.sin(a * 6));
      const ruffle = Math.sin(a * 7) * radius * 0.035 * rFrac;
      const pos = addVectors(
        origin,
        addVectors(
          scaleVector(fwd, Math.cos(a) * fanR),
          addVectors(scaleVector(right, Math.sin(a) * fanR * 1.26), scaleVector(up, yOff + ruffle)),
        ),
      );
      appendMeshVertex(mesh, pos, isBottom ? scaleVector(up, -1) : up, c / cols, rFrac, col, 0);
    }
  }
  appendQuadGridIndices(mesh, startV, profileRows, cols);
  recomputeSmoothGridNormals(mesh, startV, startI, profileRows, cols, { weldPeriodicColumn: false });
}

/** Multi-tiered overlapping cluster of 2-3 bracket shelf fungi for lifelike woodland colonization. */
function appendBracketFungusCluster(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  origin: ReadonlyVector3Tuple,
  outDir: ReadonlyVector3Tuple,
  radius: number,
  innerCol: ReadonlyVector3Tuple,
  rimCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const fwd = normalizeVector([outDir[0], 0.08, outDir[2]]);
  const right = normalizeVector(crossProduct([0, 1, 0], fwd));
  appendBracketFungus(mesh, origin, fwd, radius, innerCol, rimCol, lod);
  if (lod < 2) {
    appendBracketFungus(
      mesh,
      addVectors(origin, addVectors(scaleVector(right, radius * 0.45), [0, radius * 0.24, 0])),
      normalizeVector(addVectors(fwd, scaleVector(right, 0.25))),
      radius * 0.72,
      scaleVector(innerCol, 0.92),
      rimCol,
      lod,
    );
    if (lod === 0) {
      appendBracketFungus(
        mesh,
        addVectors(origin, addVectors(scaleVector(right, -radius * 0.38), [0, -radius * 0.20, 0])),
        normalizeVector(addVectors(fwd, scaleVector(right, -0.22))),
        radius * 0.58,
        scaleVector(innerCol, 1.06),
        rimCol,
        lod,
      );
    }
  }
}

/** Flat chiseled fibrous torn wood splinter shard (natural splintered wood grain ribbon, never a thick pyramid spike). */
function appendTornWoodShard(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  basePos: ReadonlyVector3Tuple,
  dir: ReadonlyVector3Tuple,
  radialOut: ReadonlyVector3Tuple,
  length: number,
  width: number,
  thickness: number,
  baseCol: ReadonlyVector3Tuple,
  tipCol: ReadonlyVector3Tuple,
): void {
  const fwd = normalizeVector(dir);
  const out = normalizeVector(radialOut);
  const tangent = normalizeVector(crossProduct(fwd, out));
  const outOrtho = normalizeVector(crossProduct(tangent, fwd));
  const startV = mesh.positions.length / 3;
  const startI = mesh.indices.length;
  const rows = 4;
  const profile: readonly (readonly [tW: number, oH: number])[] = [
    [-0.5, 0.5],
    [0.5, 0.5],
    [0.5, -0.5],
    [-0.5, -0.5],
  ];
  const sides = profile.length;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    // Jagged step-taper like real split timber fibers
    const wEnv = r === rows ? 0.02 : lerp(1.0, 0.14, Math.pow(v, 0.85)) * (1 - 0.14 * Math.sin(v * Math.PI * 3));
    const tEnv = r === rows ? 0.02 : lerp(1.0, 0.22, v);
    const splay = Math.pow(v, 1.6) * length * 0.09;
    const center = addVectors(basePos, addVectors(scaleVector(fwd, length * v), scaleVector(outOrtho, splay)));
    const col = mixVectors(baseCol, tipCol, v);

    for (let s = 0; s <= sides; s++) {
      const pt = profile[s % sides]!;
      const pos = addVectors(
        center,
        addVectors(scaleVector(tangent, pt[0] * width * wEnv), scaleVector(outOrtho, pt[1] * thickness * tEnv)),
      );
      const n = normalizeVector(addVectors(scaleVector(tangent, pt[0]), scaleVector(outOrtho, pt[1])));
      appendMeshVertex(mesh, pos, n, 0.5 + 0.35 * (v - 0.5), 0.5 + 0.35 * pt[0], col, 0);
    }
  }
  appendQuadGridIndices(mesh, startV, rows, sides);
  recomputeSmoothGridNormals(mesh, startV, startI, rows, sides, { weldPeriodicColumn: true });
}

/** Curling 3D peeling bark flake lifting slightly off the log/branch surface to break smooth silhouettes. */
function appendPeelingBarkFlake(
  barkMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: BezierPoints,
  radiusAt: (t: number, angle: number) => number,
  tStart: number,
  tEnd: number,
  angleCenter: number,
  arcHalf: number,
  curlOut: number,
  barkCol: ReadonlyVector3Tuple,
  innerCol: ReadonlyVector3Tuple,
): void {
  const rows = 5;
  const cols = 4;
  const startV = barkMesh.positions.length / 3;
  const startI = barkMesh.indices.length;

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const t = lerp(tStart, tEnd, v);
    const sample = sampleBezierPoint(curve, t);
    const tangent = normalizeVector(sample.tangent);
    const side = normalizeVector(crossProduct(tangent, [0, 1, 0]));
    const up = normalizeVector(crossProduct(side, tangent));
    const peelLift = Math.pow(v, 1.85) * curlOut;

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const a = angleCenter + (u - 0.5) * 2 * arcHalf * (1 - 0.25 * v);
      const outDir = normalizeVector(addVectors(scaleVector(up, Math.cos(a)), scaleVector(side, Math.sin(a))));
      const rad = radiusAt(t, a) + 0.003 + peelLift * (0.72 + 0.28 * Math.abs(u - 0.5) * 2);
      const pos = addVectors(sample.position, scaleVector(outDir, rad));
      const col = mixVectors(barkCol, innerCol, v * 0.42);
      appendMeshVertex(barkMesh, pos, outDir, u * 0.4, v * 0.8, col, 0);
    }
  }
  appendQuadGridIndices(barkMesh, startV, rows, cols);
  recomputeSmoothGridNormals(barkMesh, startV, startI, rows, cols, { weldPeriodicColumn: false });
}

/**
 * Watertight organic wood end-cap placed into the dedicated `woodMesh` (`soil` -> `wood-endgrain` circular ring PBR!).
 * Matches the outer fluted bark perimeter 1:1 with zero cracks, concentric growth rings, radial drying checks,
 * optional recessed hollow cavity, and asymmetric flat-ribbon torn wood splinters.
 */
function appendOrganicWoodEndCap(
  woodMesh: PlantMeshBuffers<PropMeshSlot>,
  options: {
    center: ReadonlyVector3Tuple;
    outwardNormal: ReadonlyVector3Tuple;
    right: ReadonlyVector3Tuple;
    bitangent: ReadonlyVector3Tuple;
    sides: number;
    rimRadiusAt: (angle: number) => number;
    barkColor: ReadonlyVector3Tuple;
    sapwoodColor: ReadonlyVector3Tuple;
    mode: 'cut' | 'splintered' | 'hollow';
    seed: number;
    splinterScale?: number;
    lod: 0 | 1 | 2;
  },
): void {
  const {
    center,
    outwardNormal,
    right,
    bitangent,
    sides,
    rimRadiusAt,
    barkColor,
    sapwoodColor,
    mode,
    seed,
    splinterScale = 1,
    lod,
  } = options;
  const normal = normalizeVector(outwardNormal);
  const heartwood = scaleVector(mixVectors(sapwoodColor, barkColor, 0.44), 0.76);
  const crackDark = scaleVector(barkColor, 0.30);
  const hollowDark = scaleVector(barkColor, 0.14);
  const rings = lod === 0 ? 10 : 6;
  const startV = woodMesh.positions.length / 3;
  const startI = woodMesh.indices.length;

  const sample0 = addVectors(center, scaleVector(right, 1));
  const sample1 = addVectors(
    center,
    addVectors(scaleVector(right, Math.cos(TAU / sides)), scaleVector(bitangent, Math.sin(TAU / sides))),
  );
  const radialOut = crossProduct(
    [sample0[0] - center[0], sample0[1] - center[1], sample0[2] - center[2]],
    [sample1[0] - center[0], sample1[1] - center[1], sample1[2] - center[2]],
  );
  const flipWinding = dotProduct(radialOut, normal) < 0;

  for (let r = 0; r <= rings; r++) {
    const rf = r / rings;
    const isBarkRim = rf >= 0.90;

    for (let s = 0; s <= sides; s++) {
      const a = ((s % sides) / sides) * TAU;
      const rimR = rimRadiusAt(a) * 1.015;
      const radial = addVectors(scaleVector(right, Math.cos(a)), scaleVector(bitangent, Math.sin(a)));

      const crackAngleA = Math.abs(Math.sin((a + seed * 0.7) * 1.5));
      const crackAngleB = Math.abs(Math.sin(a * 2.5 - seed * 1.1));
      const isCrack = rf > 0.08 && rf < 0.86 && (crackAngleA < 0.055 || (rf > 0.35 && crackAngleB < 0.045));
      const crackDip = isCrack ? -rimR * 0.062 * Math.sin(rf * Math.PI) : 0;

      let axialOffset = crackDip;
      if (mode === 'hollow') {
        if (rf < 0.68) {
          const depthT = 1 - rf / 0.68;
          axialOffset = -rimR * (0.30 + 1.12 * Math.pow(depthT, 0.72));
        } else if (rf < 0.88) {
          axialOffset = rimR * 0.15 * Math.sin(a * 5 + seed) * Math.sin(((rf - 0.68) / 0.20) * Math.PI);
        } else {
          axialOffset = -rimR * 0.012;
        }
      } else if (mode === 'splintered') {
        const stepBreak = Math.sin(a * 3 + seed) * 0.14 + Math.cos(a * 7 - seed * 1.7) * 0.08;
        const innerTear = Math.sin(rf * Math.PI * 0.9) * (0.16 + 0.13 * Math.sin(a * 5 + seed));
        axialOffset += rimR * (stepBreak + innerTear) * (1 - Math.pow(rf, 4) * 0.7) * splinterScale;
      } else {
        axialOffset += isBarkRim ? -rimR * 0.015 * ((rf - 0.90) / 0.10) : rimR * 0.018 * (1 - rf * rf);
      }

      const pos = addVectors(
        center,
        addVectors(scaleVector(radial, rimR * rf), scaleVector(normal, axialOffset)),
      );

      let col: ReadonlyVector3Tuple;
      if (isBarkRim) {
        col = barkColor;
      } else if (mode === 'hollow' && rf < 0.66) {
        col = mixVectors(hollowDark, crackDark, rf / 0.66);
      } else if (isCrack) {
        col = crackDark;
      } else {
        const ringBand = 0.5 + 0.5 * Math.sin(rf * Math.PI * 16 + Math.sin(a * 3 + seed) * 0.55);
        const coreCol = mixVectors(heartwood, sapwoodColor, clamp((rf - 0.10) / 0.78, 0, 1));
        col = scaleVector(coreCol, 0.80 + 0.22 * ringBand);
      }

      // Polar UVs centered at (0.5, 0.5) align 1:1 with `wood-endgrain` concentric growth-ring PBR!
      const uvU = 0.5 + 0.46 * rf * Math.cos(a);
      const uvV = 0.5 + 0.46 * rf * Math.sin(a);
      appendMeshVertex(woodMesh, pos, normal, uvU, uvV, col, 0);
    }
  }

  for (let row = 0; row < rings; row++) {
    for (let col = 0; col < sides; col++) {
      const aIdx = startV + row * (sides + 1) + col;
      const nextRow = aIdx + sides + 1;
      if (flipWinding) {
        woodMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
      } else {
        woodMesh.indices.push(aIdx, nextRow, aIdx + 1, aIdx + 1, nextRow, nextRow + 1);
      }
    }
  }
  recomputeSmoothGridNormals(woodMesh, startV, startI, rings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: normal,
  });

  // Layered flat-ribbon torn fibrous wood splinters (clustered along the tension snap side!)
  if ((mode === 'splintered' || mode === 'hollow') && lod < 2) {
    const shardCount = mode === 'splintered' ? (lod === 0 ? 11 : 6) : (lod === 0 ? 6 : 3);
    const breakBiasAngle = (seed * 1.37) % TAU;
    for (let i = 0; i < shardCount; i++) {
      const rawAng = (i / shardCount) * TAU + Math.sin(i * 4.3 + seed) * 0.36;
      const bias = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(rawAng - breakBiasAngle));
      if (mode === 'splintered' && bias < 0.44 && i % 2 === 1) continue;
      const rimR = rimRadiusAt(rawAng);
      const rFrac = mode === 'hollow' ? lerp(0.74, 0.90, (i % 3) / 2) : lerp(0.24, 0.84, ((i * 37) % 10) / 10);
      const radial = addVectors(scaleVector(right, Math.cos(rawAng)), scaleVector(bitangent, Math.sin(rawAng)));
      const basePos = addVectors(
        center,
        addVectors(scaleVector(radial, rimR * rFrac), scaleVector(normal, -rimR * 0.14)),
      );
      const shardLen = rimR * lerp(0.24, 0.78, bias * (0.4 + 0.6 * Math.abs(Math.sin(i * 2.9 + seed)))) * splinterScale;
      const shardW = rimR * lerp(0.18, 0.34, Math.abs(Math.cos(i * 2.1 + seed)));
      const shardThick = rimR * lerp(0.055, 0.105, Math.abs(Math.sin(i * 1.7 + seed)));
      const shardCol = rFrac > 0.74 ? mixVectors(barkColor, sapwoodColor, 0.46) : mixVectors(sapwoodColor, heartwood, 0.42);

      appendTornWoodShard(
        woodMesh,
        basePos,
        normal,
        radial,
        shardLen,
        shardW,
        shardThick,
        shardCol,
        scaleVector(sapwoodColor, 0.92),
      );
    }
  }
}

/**
 * Conforming 3D pillowy bryophyte moss blanket that hugs a curved Bezier log/branch surface
 * plus subtle raised micro-cushion hummocks to break the silhouette organically.
 */
function appendCurveConformingMoss(
  mossMesh: PlantMeshBuffers<PropMeshSlot>,
  options: {
    curve: BezierPoints;
    radiusAt: (t: number, angle: number) => number;
    tStart: number;
    tEnd: number;
    centerAngle: number;
    arcHalfSpan: number;
    thickness: number;
    mossColor: ReadonlyVector3Tuple;
    seed: number;
    lod: 0 | 1 | 2;
  },
): void {
  const { curve, radiusAt, tStart, tEnd, centerAngle, arcHalfSpan, thickness, mossColor, seed, lod } = options;
  const rows = lod === 0 ? 14 : 7;
  const cols = lod === 0 ? 14 : 7;
  const startV = mossMesh.positions.length / 3;
  const startI = mossMesh.indices.length;

  const deepMoss = scaleVector(mossColor, 0.56);
  const brightMoss = mixVectors(mossColor, [0.74, 0.92, 0.28], 0.30);

  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    const t = lerp(tStart, tEnd, v);
    const sample = sampleBezierPoint(curve, t);
    const tangent = normalizeVector(sample.tangent);
    const side = normalizeVector(crossProduct(tangent, [0, 1, 0]));
    const up = normalizeVector(crossProduct(side, tangent));

    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const uSigned = (u - 0.5) * 2;
      const vSigned = (v - 0.5) * 2;
      const dripWarp = 0.24 * Math.sin(v * Math.PI * 3 + seed) + 0.15 * Math.cos(v * Math.PI * 5 - seed * 1.4);
      const localAngle = centerAngle + uSigned * arcHalfSpan * (1 + dripWarp * Math.abs(uSigned));

      const outNormal = normalizeVector(
        addVectors(scaleVector(up, Math.cos(localAngle)), scaleVector(side, Math.sin(localAngle))),
      );

      const radialDist = radiusAt(t, localAngle);
      const polarA = Math.atan2(vSigned, uSigned);
      const lobeBound = 0.88 + 0.14 * Math.sin(polarA * 3 + seed) + 0.08 * Math.cos(polarA * 5 - seed);
      const edgeDist = Math.hypot(uSigned, vSigned) / lobeBound;
      const edgeMask = clamp(1 - Math.pow(edgeDist, 2.2), 0, 1);
      const pillowLump =
        0.68
        + 0.34 * Math.sin(v * Math.PI * 7 + u * Math.PI * 5 + seed)
        + 0.18 * Math.cos(v * Math.PI * 13 - u * Math.PI * 9 + seed * 2.1);

      const lift = edgeMask < 0.02 ? -0.006 : Math.pow(edgeMask, 0.56) * thickness * pillowLump;
      const pos = addVectors(sample.position, scaleVector(outNormal, radialDist + lift));

      const tone = clamp(0.20 + Math.pow(edgeMask, 0.5) * 0.56 + (pillowLump - 0.68) * 0.45, 0, 1);
      const col = mixVectors(deepMoss, brightMoss, tone);
      appendMeshVertex(mossMesh, pos, outNormal, u * 1.5, v * 1.5, col, 0);
    }
  }

  const sampleMid = sampleBezierPoint(curve, (tStart + tEnd) * 0.5);
  const midRow = Math.floor(rows / 2);
  const midCol = Math.floor(cols / 2);
  const idxA = startV + midRow * (cols + 1) + midCol;
  const idxB = idxA + 1;
  const idxC = idxA + (cols + 1);
  const pA: Vector3Tuple = [mossMesh.positions[idxA * 3]!, mossMesh.positions[idxA * 3 + 1]!, mossMesh.positions[idxA * 3 + 2]!];
  const pB: Vector3Tuple = [mossMesh.positions[idxB * 3]!, mossMesh.positions[idxB * 3 + 1]!, mossMesh.positions[idxB * 3 + 2]!];
  const pC: Vector3Tuple = [mossMesh.positions[idxC * 3]!, mossMesh.positions[idxC * 3 + 1]!, mossMesh.positions[idxC * 3 + 2]!];
  const triN = crossProduct([pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]], [pC[0] - pA[0], pC[1] - pA[1], pC[2] - pA[2]]);
  const outFromCenter: Vector3Tuple = [
    pA[0] - sampleMid.position[0],
    pA[1] - sampleMid.position[1],
    pA[2] - sampleMid.position[2],
  ];
  const reverse = dotProduct(triN, outFromCenter) < 0;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const aIdx = startV + row * (cols + 1) + col;
      const nextRow = aIdx + cols + 1;
      if (reverse) {
        mossMesh.indices.push(aIdx, nextRow, aIdx + 1, aIdx + 1, nextRow, nextRow + 1);
      } else {
        mossMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
      }
    }
  }
  recomputeSmoothGridNormals(mossMesh, startV, startI, rows, cols, { weldPeriodicColumn: false });
}

function buildMatchedLogTube(
  barkMesh: PlantMeshBuffers<PropMeshSlot>,
  curve: BezierPoints,
  segments: number,
  sides: number,
  radiusStart: number,
  radiusEnd: number,
  irregularity: number,
  colorStart: ReadonlyVector3Tuple,
  colorEnd: ReadonlyVector3Tuple,
  seed: number,
): {
  radiusAt: (t: number, angle: number) => number;
  startFrame: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };
  endFrame: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };
} {
  const radiusAt = (t: number, angle: number): number => {
    const base = lerp(radiusStart, radiusEnd, t);
    const flutes = 1 + 0.075 * irregularity * Math.cos(angle * 7 + seed) + 0.036 * irregularity * Math.sin(angle * 11 - t * 4);
    const knotSwell = 1 + 0.048 * Math.sin(t * Math.PI * 3 + seed) * Math.sin(angle * 2);
    return base * flutes * knotSwell;
  };

  const startV = barkMesh.positions.length / 3;
  const startI = barkMesh.indices.length;
  let startFrame!: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };
  let endFrame!: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };

  for (let row = 0; row <= segments; row++) {
    const t = row / segments;
    const sample = sampleBezierPoint(curve, t);
    const tangent = normalizeVector(sample.tangent);
    const side = normalizeVector(crossProduct(tangent, [0, 1, 0]));
    const up = normalizeVector(crossProduct(side, tangent));
    if (row === 0) startFrame = { pos: sample.position, tangent, up, side };
    if (row === segments) endFrame = { pos: sample.position, tangent, up, side };

    const ringCol = mixVectors(colorStart, colorEnd, t);
    for (let s = 0; s <= sides; s++) {
      const a = ((s % sides) / sides) * TAU;
      const outDir = normalizeVector(addVectors(scaleVector(up, Math.cos(a)), scaleVector(side, Math.sin(a))));
      const rad = radiusAt(t, a);
      const pos = addVectors(sample.position, scaleVector(outDir, rad));
      const shade = 0.84 + 0.18 * (0.5 + 0.5 * Math.cos(a * 7 + seed));
      appendMeshVertex(barkMesh, pos, outDir, s / sides, t * 2.4, scaleVector(ringCol, shade), 0);
    }
  }

  const p0: Vector3Tuple = [barkMesh.positions[startV * 3]!, barkMesh.positions[startV * 3 + 1]!, barkMesh.positions[startV * 3 + 2]!];
  const p1: Vector3Tuple = [barkMesh.positions[(startV + 1) * 3]!, barkMesh.positions[(startV + 1) * 3 + 1]!, barkMesh.positions[(startV + 1) * 3 + 2]!];
  const pR: Vector3Tuple = [barkMesh.positions[(startV + sides + 1) * 3]!, barkMesh.positions[(startV + sides + 1) * 3 + 1]!, barkMesh.positions[(startV + sides + 1) * 3 + 2]!];
  const triN = crossProduct([pR[0] - p0[0], pR[1] - p0[1], pR[2] - p0[2]], [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
  const outwardOk = dotProduct(triN, startFrame.up) >= 0;

  for (let row = 0; row < segments; row++) {
    for (let col = 0; col < sides; col++) {
      const aIdx = startV + row * (sides + 1) + col;
      const nextRow = aIdx + sides + 1;
      if (outwardOk) {
        barkMesh.indices.push(aIdx, nextRow, aIdx + 1, aIdx + 1, nextRow, nextRow + 1);
      } else {
        barkMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
      }
    }
  }
  recomputeSmoothGridNormals(barkMesh, startV, startI, segments, sides, { weldPeriodicColumn: true });

  return { radiusAt, startFrame, endFrame };
}

export function generateFallenLogBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const subType = (params.subType as FallenLogSubtype | undefined) ?? 'broken-splintered';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-log-${subType}`));

  const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const woodMesh = createPlantMeshBuffers<PropMeshSlot>('soil'); // Dedicated wood-endgrain PBR slot!
  const mossMesh = createPlantMeshBuffers<PropMeshSlot>('foliage'); // Dedicated moss-velvet PBR slot!
  const fungusMesh = createPlantMeshBuffers<PropMeshSlot>('petals'); // Dedicated bracket-fungus PBR slot!

  const len = params.width;
  const rad = Math.min(0.45, params.height * 0.50);
  const logCurve: BezierPoints = {
    p0: [-len * 0.5, rad * 0.90, -0.09 * params.irregularity],
    p1: [-len * 0.16, rad * 0.95, 0.15 * params.irregularity],
    p2: [len * 0.20, rad * 0.88, -0.11 * params.irregularity],
    p3: [len * 0.5, rad * 0.76, 0.08 * params.irregularity],
  };

  const segments = recipe.lod === 0 ? 22 : 11;
  const sides = recipe.lod === 0 ? 26 : 14;
  const seedVal = Math.round(rng() * 100);
  const { radiusAt, startFrame, endFrame } = buildMatchedLogTube(
    barkMesh,
    logCurve,
    segments,
    sides,
    rad * 1.08,
    rad * 0.80,
    params.irregularity,
    primary,
    scaleVector(primary, 0.88),
    seedVal,
  );

  // Peeling weathered bark slabs lifting organically off the fallen trunk
  if (recipe.lod === 0) {
    for (let fl = 0; fl < 4; fl++) {
      const ft = lerp(0.14, 0.78, fl / 3);
      const ang = (fl % 2 === 0 ? 1 : -1) * lerp(0.55, 1.35, (fl * 37 % 10) / 10);
      appendPeelingBarkFlake(barkMesh, logCurve, radiusAt, ft, ft + 0.11, ang, 0.22, rad * 0.11, primary, secondary);
    }
  }

  // Seamlessly matched concentric-ring wood end-caps in dedicated `woodMesh` (`wood-endgrain` PBR!)
  const startCapMode = subType === 'hollow-log' ? 'hollow' : subType === 'cut-mossy' ? 'cut' : 'splintered';
  const endCapMode = subType === 'cut-mossy' ? 'cut' : 'splintered';
  appendOrganicWoodEndCap(woodMesh, {
    center: startFrame.pos,
    outwardNormal: scaleVector(startFrame.tangent, -1),
    right: startFrame.up,
    bitangent: startFrame.side,
    sides,
    rimRadiusAt: a => radiusAt(0, a),
    barkColor: primary,
    sapwoodColor: secondary,
    mode: startCapMode,
    seed: seedVal + 11,
    splinterScale: 0.95 + params.irregularity * 0.45,
    lod: recipe.lod,
  });
  appendOrganicWoodEndCap(woodMesh, {
    center: endFrame.pos,
    outwardNormal: endFrame.tangent,
    right: endFrame.up,
    bitangent: endFrame.side,
    sides,
    rimRadiusAt: a => radiusAt(1, a),
    barkColor: scaleVector(primary, 0.88),
    sapwoodColor: secondary,
    mode: endCapMode,
    seed: seedVal + 37,
    splinterScale: 0.85 + params.irregularity * 0.40,
    lod: recipe.lod,
  });

  // Crooked snapped branch stubs with splintered heartwood tips in `woodMesh`
  const stubCount = clamp(Math.round(params.detailCount), 1, 6);
  for (let i = 0; i < stubCount; i++) {
    const t = 0.18 + (i / Math.max(1, stubCount)) * 0.64;
    const sample = sampleBezierPoint(logCurve, t);
    const sideSign = i % 2 === 0 ? 1 : -1;
    const stubDir = normalizeVector([
      (rng() - 0.45) * 0.48,
      0.72 + rng() * 0.28,
      sideSign * (0.45 + rng() * 0.45),
    ]);
    const stubLen = rad * (0.95 + rng() * 0.65);
    const stubR = rad * (0.24 + rng() * 0.08);
    const p0 = addVectors(sample.position, scaleVector(stubDir, rad * 0.52));
    const pMid = addVectors(p0, addVectors(scaleVector(stubDir, stubLen * 0.55), [0, 0.02, sideSign * 0.03]));
    const pEnd = addVectors(p0, scaleVector(stubDir, stubLen));

    appendCappedBezierTube(barkMesh, {
      curve: { p0, p1: mixVectors(p0, pMid, 0.6), p2: mixVectors(pMid, pEnd, 0.6), p3: pEnd },
      segments: 6,
      sides: 10,
      radiusStart: stubR * 1.15,
      radiusEnd: stubR * 0.56,
      colorStart: primary,
      colorEnd: scaleVector(primary, 0.9),
      radiusProfile: ft => 1 + 0.16 * Math.exp(-ft * 6),
      capStart: false,
      capEnd: false,
    });
    const stubBasis = createOrthonormalBasis(stubDir);
    appendOrganicWoodEndCap(woodMesh, {
      center: pEnd,
      outwardNormal: stubDir,
      right: stubBasis.right,
      bitangent: stubBasis.up,
      sides: 10,
      rimRadiusAt: () => stubR * 0.56,
      barkColor: primary,
      sapwoodColor: secondary,
      mode: 'splintered',
      seed: i * 19 + seedVal,
      splinterScale: 1.25,
      lod: recipe.lod,
    });
  }

  // Lush velvety bryophyte moss blankets + overlapping turkey-tail bracket shelf clusters
  if (params.accentFactor > 0.12) {
    const patchCount = subType === 'cut-mossy' ? Math.max(3, Math.round(5 * params.accentFactor)) : Math.max(2, Math.round(4 * params.accentFactor));
    for (let m = 0; m < patchCount; m++) {
      const centerT = lerp(0.16, 0.84, (m + 0.5) / patchCount) + (rng() - 0.5) * 0.08;
      const halfT = clamp(0.12 + rng() * 0.11 * params.accentFactor, 0.09, 0.25);
      const tStart = clamp(centerT - halfT, 0.05, 0.88);
      const tEnd = clamp(centerT + halfT, tStart + 0.07, 0.95);
      const sideBias = (m % 2 === 0 ? 1 : -1) * (0.14 + rng() * 0.24);
      appendCurveConformingMoss(mossMesh, {
        curve: logCurve,
        radiusAt,
        tStart,
        tEnd,
        centerAngle: sideBias,
        arcHalfSpan: lerp(0.72, 1.24, params.accentFactor) * (0.85 + rng() * 0.28),
        thickness: rad * lerp(0.12, 0.22, params.accentFactor),
        mossColor: accent,
        seed: seedVal + m * 7.3,
        lod: recipe.lod,
      });
    }

    const shelfGroups = recipe.lod === 0 ? 4 : 2;
    const shelfInner = mixVectors(secondary, [0.68, 0.42, 0.18], 0.58);
    const shelfRim: Vector3Tuple = [0.95, 0.90, 0.76];
    for (let sh = 0; sh < shelfGroups; sh++) {
      const t = 0.20 + (sh / Math.max(1, shelfGroups - 1)) * 0.60;
      const sample = sampleBezierPoint(logCurve, t);
      const sideSign = sh % 2 === 0 ? 1 : -1;
      const localR = radiusAt(t, sideSign * Math.PI * 0.48);
      const origin: Vector3Tuple = [
        sample.position[0],
        sample.position[1] + (rng() - 0.35) * rad * 0.28,
        sample.position[2] + sideSign * localR * 0.90,
      ];
      appendBracketFungusCluster(
        fungusMesh,
        origin,
        [(rng() - 0.5) * 0.3, 0.1, sideSign],
        rad * (0.36 + rng() * 0.20),
        shelfInner,
        shelfRim,
        recipe.lod,
      );
    }
  }

  const out: PlantMeshBuffers<PropMeshSlot>[] = [barkMesh];
  if (woodMesh.positions.length > 0) out.push(woodMesh);
  if (mossMesh.positions.length > 0) out.push(mossMesh);
  if (fungusMesh.positions.length > 0) out.push(fungusMesh);
  alignMeshesToGround(out, [barkMesh]);
  return out;
}

export function generateStumpBuffers(
  recipe: NaturePropRecipe,
  appendFernFrondFn: (
    mesh: PlantMeshBuffers<PropMeshSlot>,
    yaw: number,
    length: number,
    archHeight: number,
    droop: number,
    baseCol: Vector3Tuple,
    midCol: Vector3Tuple,
    tipCol: Vector3Tuple,
    lod: 0 | 1 | 2,
    origin: Vector3Tuple,
    seedPhase: number,
  ) => void,
): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const subType = (params.subType as StumpSubtype | undefined) ?? 'fresh-cut';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-stump-${subType}`));

  const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const woodMesh = createPlantMeshBuffers<PropMeshSlot>('soil'); // Dedicated wood-endgrain circular ring PBR!
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage'); // Dedicated moss-velvet PBR!
  const fungusMesh = createPlantMeshBuffers<PropMeshSlot>('petals'); // Dedicated bracket-fungus PBR!

  const h = params.height;
  const baseR = params.width * 0.36;
  const sides = recipe.lod === 0 ? 44 : 18;
  const rings = recipe.lod === 0 ? 16 : 7;
  const rootCount = clamp(Math.round(params.detailCount), 4, 9);
  const seedVal = Math.round(rng() * 100);

  const stumpRadiusAt = (t: number, angle: number): number => {
    const flare = Math.pow(1 - t, 2.2) * 0.58 * params.formFactor;
    const base = baseR * (1 - t * 0.30) * (1 + flare);
    const rootWave = 1 + Math.pow(1 - t, 1.45) * 0.36 * Math.max(0, Math.cos(angle * rootCount));
    const barkFlute = 1 + 0.052 * params.irregularity * Math.cos(angle * 11 + seedVal);
    return base * rootWave * barkFlute;
  };

  const topHeightAt = (angle: number): number => {
    if (subType === 'splintered-storm') {
      const tallSide = Math.max(0, Math.cos(angle - 0.6)) * h * 0.44;
      const jagged = Math.sin(angle * 5 + seedVal) * h * 0.09 + Math.cos(angle * 9 - seedVal) * h * 0.05;
      return h * 0.84 + tallSide + jagged;
    }
    if (subType === 'mossy-ancient') {
      return h * (0.94 + 0.08 * Math.sin(angle * 3 + seedVal));
    }
    const wedgeDrop = Math.cos(angle + 0.4) > 0.62 ? -h * 0.07 * (Math.cos(angle + 0.4) - 0.62) : 0;
    return h + wedgeDrop;
  };

  // Buttressed outer bark cylinder
  const startV = barkMesh.positions.length / 3;
  const startI = barkMesh.indices.length;
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s <= sides; s++) {
      const a = ((s % sides) / sides) * TAU;
      const rad = stumpRadiusAt(t, a);
      const y = t * topHeightAt(a);
      const px = Math.cos(a) * rad;
      const pz = Math.sin(a) * rad;
      const shade = 0.78 + 0.24 * t + 0.08 * Math.cos(a * 11 + seedVal);
      appendMeshVertex(
        barkMesh,
        [px, y, pz],
        normalizeVector([Math.cos(a), 0.15, Math.sin(a)]),
        s / sides,
        t * 1.5,
        scaleVector(primary, shade),
        0,
      );
    }
  }
  const p0: Vector3Tuple = [barkMesh.positions[startV * 3]!, barkMesh.positions[startV * 3 + 1]!, barkMesh.positions[startV * 3 + 2]!];
  const p1: Vector3Tuple = [barkMesh.positions[(startV + 1) * 3]!, barkMesh.positions[(startV + 1) * 3 + 1]!, barkMesh.positions[(startV + 1) * 3 + 2]!];
  const pR: Vector3Tuple = [barkMesh.positions[(startV + sides + 1) * 3]!, barkMesh.positions[(startV + sides + 1) * 3 + 1]!, barkMesh.positions[(startV + sides + 1) * 3 + 2]!];
  const triN = crossProduct([pR[0] - p0[0], pR[1] - p0[1], pR[2] - p0[2]], [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]);
  const outwardOk = dotProduct(triN, [1, 0, 0]) >= 0;

  for (let row = 0; row < rings; row++) {
    for (let col = 0; col < sides; col++) {
      const aIdx = startV + row * (sides + 1) + col;
      const nextRow = aIdx + sides + 1;
      if (outwardOk) {
        barkMesh.indices.push(aIdx, nextRow, aIdx + 1, aIdx + 1, nextRow, nextRow + 1);
      } else {
        barkMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
      }
    }
  }
  recomputeSmoothGridNormals(barkMesh, startV, startI, rings, sides, { weldPeriodicColumn: true });

  // Exact-matched concentric growth-ring top cap in `woodMesh` (`wood-endgrain` PBR!)
  const capRings = recipe.lod === 0 ? 11 : 6;
  const capStartV = woodMesh.positions.length / 3;
  const capStartI = woodMesh.indices.length;
  const heartwood = scaleVector(mixVectors(secondary, primary, 0.44), 0.76);
  const crackDark = scaleVector(primary, 0.30);

  for (let r = 0; r <= capRings; r++) {
    const rf = r / capRings;
    const isBarkRim = rf >= 0.90;
    for (let s = 0; s <= sides; s++) {
      const a = ((s % sides) / sides) * TAU;
      const rimR = stumpRadiusAt(1, a) * 1.012;
      const rimY = topHeightAt(a);
      const crackHit = rf > 0.08 && rf < 0.85 && (Math.abs(Math.sin((a + seedVal) * 1.5)) < 0.05 || Math.abs(Math.sin(a * 2.5 - seedVal)) < 0.038);

      let yVal = lerp(h * (subType === 'mossy-ancient' ? 0.76 : subType === 'splintered-storm' ? 0.94 : 1.01), rimY, Math.pow(rf, 0.85));
      if (crackHit) yVal -= baseR * 0.05 * Math.sin(rf * Math.PI);
      if (subType === 'splintered-storm' && !isBarkRim) {
        yVal += baseR * 0.16 * Math.sin(a * 6 + seedVal) * Math.sin(rf * Math.PI);
      }

      const px = Math.cos(a) * rimR * rf;
      const pz = Math.sin(a) * rimR * rf;
      let col: Vector3Tuple;
      if (isBarkRim) {
        col = primary;
      } else if (crackHit) {
        col = crackDark;
      } else {
        const ringTone = 0.5 + 0.5 * Math.sin(rf * Math.PI * 18 + Math.sin(a * 3 + seedVal) * 0.5);
        const woodMix = mixVectors(heartwood, secondary, clamp((rf - 0.10) / 0.78, 0, 1));
        col = scaleVector(woodMix, 0.80 + 0.22 * ringTone);
      }

      appendMeshVertex(
        woodMesh,
        [px, yVal, pz],
        [0, 1, 0],
        0.5 + 0.46 * rf * Math.cos(a),
        0.5 + 0.46 * rf * Math.sin(a),
        col,
        0,
      );
    }
  }
  for (let row = 0; row < capRings; row++) {
    for (let col = 0; col < sides; col++) {
      const aIdx = capStartV + row * (sides + 1) + col;
      const nextRow = aIdx + sides + 1;
      woodMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
    }
  }
  recomputeSmoothGridNormals(woodMesh, capStartV, capStartI, capRings, sides, {
    weldPeriodicColumn: true,
    southPoleNormal: [0, 1, 0],
  });

  // Flat-ribbon torn jagged storm splinters erupting from broken storm stump (and minor chipped bark splinters on ancient/fresh stump)
  if (recipe.lod < 2) {
    const count = subType === 'splintered-storm' ? (recipe.lod === 0 ? 15 : 8) : subType === 'mossy-ancient' ? 6 : 2;
    for (let i = 0; i < count; i++) {
      const ang = subType === 'fresh-cut' ? -0.4 + (i - 0.5) * 0.28 : (i / count) * TAU + (rng() - 0.5) * 0.24;
      const rimR = stumpRadiusAt(1, ang);
      const rFrac = subType === 'splintered-storm' ? lerp(0.24, 0.90, rng()) : lerp(0.76, 0.92, rng());
      const rimY = topHeightAt(ang);
      const basePos: Vector3Tuple = [Math.cos(ang) * rimR * rFrac, rimY - h * 0.06, Math.sin(ang) * rimR * rFrac];
      const shardH = h * (
        subType === 'splintered-storm'
          ? lerp(0.24, 0.68, Math.max(0.18, Math.cos(ang - 0.6) * 0.5 + 0.5))
          : subType === 'mossy-ancient'
            ? lerp(0.08, 0.20, rng())
            : lerp(0.06, 0.12, rng())
      );
      appendTornWoodShard(
        woodMesh,
        basePos,
        [Math.cos(ang) * 0.12, 1, Math.sin(ang) * 0.12],
        [Math.cos(ang), 0, Math.sin(ang)],
        shardH,
        rimR * lerp(0.14, 0.26, rng()),
        rimR * lerp(0.045, 0.085, rng()),
        rFrac > 0.78 ? primary : secondary,
        scaleVector(secondary, 0.92),
      );
    }
  }

  // Radiating twisting buttressed surface roots with secondary fork tendrils gripping y = 0 + conforming root moss
  for (let i = 0; i < rootCount; i++) {
    const a = (TAU * i) / rootCount + (rng() - 0.5) * 0.18;
    const reach = params.width * (0.50 + rng() * 0.20);
    const twist = (i % 2 === 0 ? 1 : -1) * 0.16;
    const rootCurve: BezierPoints = {
      p0: [Math.cos(a) * baseR * 0.48, h * 0.46, Math.sin(a) * baseR * 0.48],
      p1: [Math.cos(a + twist * 0.5) * reach * 0.48, h * 0.24, Math.sin(a + twist * 0.5) * reach * 0.48],
      p2: [Math.cos(a + twist) * reach * 0.80, 0.08, Math.sin(a + twist) * reach * 0.80],
      p3: [Math.cos(a + twist * 0.7) * reach, 0.018, Math.sin(a + twist * 0.7) * reach],
    };
    const rootR0 = baseR * 0.26;
    const rootR1 = baseR * 0.05;
    appendCappedBezierTube(barkMesh, {
      curve: rootCurve,
      segments: 8,
      sides: 9,
      radiusStart: rootR0,
      radiusEnd: rootR1,
      colorStart: primary,
      colorEnd: scaleVector(primary, 0.76),
      capStart: false,
      capEnd: true,
    });

    // Secondary forked surface root spur gripping the ground
    if (recipe.lod === 0 && i % 2 === 0) {
      const fStart = sampleBezierPoint(rootCurve, 0.52).position;
      const fa = a + (i % 4 === 0 ? 0.42 : -0.42);
      const fEnd: Vector3Tuple = [fStart[0] + Math.cos(fa) * reach * 0.36, 0.012, fStart[2] + Math.sin(fa) * reach * 0.36];
      appendCappedBezierTube(barkMesh, {
        curve: {
          p0: fStart,
          p1: [lerp(fStart[0], fEnd[0], 0.45), fStart[1] * 0.55, lerp(fStart[2], fEnd[2], 0.45)],
          p2: [lerp(fStart[0], fEnd[0], 0.80), 0.03, lerp(fStart[2], fEnd[2], 0.80)],
          p3: fEnd,
        },
        segments: 5,
        sides: 6,
        radiusStart: rootR0 * 0.42,
        radiusEnd: rootR1 * 0.65,
        colorStart: scaleVector(primary, 0.9),
        colorEnd: scaleVector(primary, 0.72),
        capStart: false,
        capEnd: true,
      });
    }

    if (params.accentFactor > 0.22 && (subType === 'mossy-ancient' || i % 2 === 0)) {
      appendCurveConformingMoss(foliageMesh, {
        curve: rootCurve,
        radiusAt: t => lerp(rootR0, rootR1, t),
        tStart: 0.12,
        tEnd: 0.78,
        centerAngle: 0,
        arcHalfSpan: 0.92,
        thickness: rootR0 * 0.28,
        mossColor: accent,
        seed: seedVal + i * 5.1,
        lod: recipe.lod,
      });
    }
  }

  // Organic multi-lobed creeping moss blankets hugging the stump bark shoulder & rim crevices
  if (params.accentFactor > 0.20 && subType !== 'splintered-storm') {
    const mossArcs = subType === 'mossy-ancient' ? 4 : 3;
    const deepMoss = scaleVector(accent, 0.44);
    const brightMoss = mixVectors(accent, [0.64, 0.88, 0.26], 0.36);
    for (let m = 0; m < mossArcs; m++) {
      const a0 = m * GOLDEN_ANGLE + 0.45;
      const span = subType === 'mossy-ancient' ? 1.56 : 1.04;
      const mRows = recipe.lod === 0 ? 14 : 6;
      const mCols = recipe.lod === 0 ? 18 : 8;
      const mStartV = foliageMesh.positions.length / 3;
      const mStartI = foliageMesh.indices.length;
      for (let r = 0; r <= mRows; r++) {
        const v = r / mRows;
        for (let c = 0; c <= mCols; c++) {
          const u = c / mCols;
          const ang = a0 + (u - 0.5) * span;
          const du = (u - 0.5) * 2;
          const dv = (v - 0.5) * 2;
          const polarA = Math.atan2(dv, du);
          const lobeBoundary = 0.68 + 0.22 * Math.sin(polarA * 3 + m * 2.1) + 0.12 * Math.cos(polarA * 5 - m * 1.4);
          const radialNorm = Math.hypot(du, dv) / lobeBoundary;
          const mask = clamp(1 - Math.pow(radialNorm, 2.2), 0, 1);
          const lift = mask < 0.04 ? -0.008 : Math.pow(mask, 0.60) * baseR * 0.105 * (0.70 + 0.30 * Math.sin(u * 16 + v * 13 + m));

          let px: number;
          let py: number;
          let pz: number;
          if (v <= 0.66) {
            const ht = lerp(0.28, 1.0, v / 0.66);
            const rr = stumpRadiusAt(ht, ang) + lift;
            px = Math.cos(ang) * rr;
            pz = Math.sin(ang) * rr;
            py = ht * topHeightAt(ang) + lift * 0.25;
          } else {
            const innerT = (v - 0.66) / 0.34;
            const rr = stumpRadiusAt(1, ang) * lerp(1.0, 0.62, innerT);
            px = Math.cos(ang) * rr;
            pz = Math.sin(ang) * rr;
            py = topHeightAt(ang) + lift;
          }
          const speckle = 0.5 + 0.5 * Math.sin(u * 20 + v * 17 + m * 3.1);
          const col = mixVectors(deepMoss, brightMoss, clamp(0.14 + mask * 0.56 + speckle * 0.24, 0, 1));
          appendMeshVertex(foliageMesh, [px, py, pz], normalizeVector([Math.cos(ang), 0.7, Math.sin(ang)]), u * 1.4, v * 1.4, col, 0);
        }
      }
      for (let row = 0; row < mRows; row++) {
        for (let col = 0; col < mCols; col++) {
          const aIdx = mStartV + row * (mCols + 1) + col;
          const nextRow = aIdx + mCols + 1;
          foliageMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
        }
      }
      recomputeSmoothGridNormals(foliageMesh, mStartV, mStartI, mRows, mCols, { weldPeriodicColumn: false });
    }
  }

  // Lush fern sprouts + multi-tiered turkey-tail bracket fungi hugging the stump
  if (params.accentFactor > 0.20) {
    const sprouts = Math.max(2, Math.round(5 * params.accentFactor));
    for (let s = 0; s < sprouts; s++) {
      const a = s * GOLDEN_ANGLE + 0.2;
      appendFernFrondFn(
        foliageMesh,
        a,
        baseR * 1.18,
        h * 0.70,
        0.42,
        scaleVector(accent, 0.72),
        accent,
        mixVectors(accent, [0.9, 1, 0.6], 0.25),
        recipe.lod,
        [Math.cos(a) * baseR * 0.88, 0.02, Math.sin(a) * baseR * 0.88],
        s * 2.1,
      );
    }
    const shelfInner = mixVectors(secondary, [0.68, 0.42, 0.18], 0.58);
    for (let sh = 0; sh < 2; sh++) {
      const sa = sh * 1.65 + 1.1;
      const shY = h * (0.34 + sh * 0.18);
      const rAt = stumpRadiusAt(clamp(shY / Math.max(0.1, h), 0, 1), sa);
      appendBracketFungusCluster(
        fungusMesh,
        [Math.cos(sa) * rAt * 0.90, shY, Math.sin(sa) * rAt * 0.90],
        [Math.cos(sa), 0.1, Math.sin(sa)],
        baseR * (0.40 - sh * 0.05),
        shelfInner,
        [0.95, 0.90, 0.76],
        recipe.lod,
      );
    }
  }

  const out: PlantMeshBuffers<PropMeshSlot>[] = [barkMesh];
  if (woodMesh.positions.length > 0) out.push(woodMesh);
  if (foliageMesh.positions.length > 0) out.push(foliageMesh);
  if (fungusMesh.positions.length > 0) out.push(fungusMesh);
  alignMeshesToGround(out, [barkMesh]);
  return out;
}

/** Sculpted 3D overlapping-scale conifer pinecone with deep flared Fibonacci scale bracts. */
export function appendPinecone(
  mesh: PlantMeshBuffers<PropMeshSlot>,
  center: ReadonlyVector3Tuple,
  axis: ReadonlyVector3Tuple,
  length: number,
  radius: number,
  baseCol: ReadonlyVector3Tuple,
  tipCol: ReadonlyVector3Tuple,
  lod: 0 | 1 | 2,
): void {
  appendSeamlessLatheSolid(mesh, {
    center,
    axis,
    height: length,
    rings: lod === 0 ? 16 : 8,
    sides: lod === 0 ? 18 : 10,
    radiusFn: (t, a) => {
      const egg = Math.pow(Math.sin(t * Math.PI), 0.70) * lerp(0.98, 0.62, t);
      const spiralA = Math.max(0, Math.sin(a * 5 + t * 28));
      const spiralB = Math.max(0, Math.sin(a * 8 - t * 20));
      const scales = 1 + (0.24 * spiralA + 0.10 * spiralB) * Math.sin(t * Math.PI);
      return radius * egg * scales;
    },
    colorFn: (t, a) => {
      const scaleEdge = Math.max(0, Math.sin(a * 5 + t * 28));
      return mixVectors(scaleVector(baseCol, 0.58), tipCol, clamp(scaleEdge * 0.88 + t * 0.18, 0, 1));
    },
  });
}

/** Multi-order crooked organic fallen branches across 5 distinct botanical tree/plant types! */
export function generateFallenBranchBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  const params = recipe.parameters;
  const subType = (params.subType as FallenBranchSubtype | undefined) ?? 'oak-gnarled';
  const primary = srgbHexToLinear(params.primaryColor);
  const secondary = srgbHexToLinear(params.secondaryColor);
  const accent = srgbHexToLinear(params.accentColor);
  const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `wild-branch-${subType}`));

  const barkMesh = createPlantMeshBuffers<PropMeshSlot>('surface');
  const woodMesh = createPlantMeshBuffers<PropMeshSlot>('soil'); // Dedicated wood-endgrain PBR slot!
  const foliageMesh = createPlantMeshBuffers<PropMeshSlot>('foliage');
  const detailMesh = createPlantMeshBuffers<PropMeshSlot>('petals');

  const len = params.width;
  const baseR = clamp(params.height * (subType === 'bamboo-cane' ? 0.18 : 0.20), 0.024, 0.11);
  const irr = params.irregularity;

  // 1. Bamboo Cane: waxy segmented culm (`wood-bamboo` PBR) with double nodal ridges, hollow split ends & bamboo fans
  if (subType === 'bamboo-cane') {
    const culmCurve: BezierPoints = {
      p0: [-len * 0.5, baseR, -0.04 * irr],
      p1: [-len * 0.16, baseR * 1.15 + params.formFactor * 0.05, 0.06 * irr],
      p2: [len * 0.18, baseR * 1.05, -0.05 * irr],
      p3: [len * 0.5, baseR * 0.82, 0.04 * irr],
    };
    const internodes = clamp(Math.round(params.detailCount) + 2, 4, 8);
    const sides = recipe.lod === 0 ? 18 : 10;
    const segs = internodes * (recipe.lod === 0 ? 6 : 3);
    const startV = barkMesh.positions.length / 3;
    const startI = barkMesh.indices.length;

    const nodeRadiusAt = (t: number): number => {
      const rBase = lerp(baseR, baseR * 0.74, t);
      const localPhase = (t * internodes) % 1;
      const distToNode = Math.min(localPhase, 1 - localPhase);
      // Crisp realistic double-sheath bamboo nodal ridge!
      const ringA = Math.exp(-Math.pow((distToNode - 0.025) / 0.022, 2)) * 0.16;
      const ringB = Math.exp(-Math.pow((distToNode - 0.075) / 0.020, 2)) * 0.09;
      return rBase * (1 + ringA + ringB);
    };

    let startFrame!: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };
    let endFrame!: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };
    for (let row = 0; row <= segs; row++) {
      const t = row / segs;
      const sample = sampleBezierPoint(culmCurve, t);
      const tangent = normalizeVector(sample.tangent);
      const side = normalizeVector(crossProduct(tangent, [0, 1, 0]));
      const up = normalizeVector(crossProduct(side, tangent));
      if (row === 0) startFrame = { pos: sample.position, tangent, up, side };
      if (row === segs) endFrame = { pos: sample.position, tangent, up, side };

      const rad = nodeRadiusAt(t);
      const localPhase = (t * internodes) % 1;
      const distToNode = Math.min(localPhase, 1 - localPhase);
      const nearNode = Math.exp(-Math.pow(distToNode / 0.055, 2));
      const col = mixVectors(primary, secondary, nearNode * 0.85);
      for (let s = 0; s <= sides; s++) {
        const a = ((s % sides) / sides) * TAU;
        const outDir = normalizeVector(addVectors(scaleVector(up, Math.cos(a)), scaleVector(side, Math.sin(a))));
        const pos = addVectors(sample.position, scaleVector(outDir, rad));
        appendMeshVertex(barkMesh, pos, outDir, s / sides, t * internodes, col, 0);
      }
    }
    const p0: Vector3Tuple = [barkMesh.positions[startV * 3]!, barkMesh.positions[startV * 3 + 1]!, barkMesh.positions[startV * 3 + 2]!];
    const p1: Vector3Tuple = [barkMesh.positions[(startV + 1) * 3]!, barkMesh.positions[(startV + 1) * 3 + 1]!, barkMesh.positions[(startV + 1) * 3 + 2]!];
    const pR: Vector3Tuple = [barkMesh.positions[(startV + sides + 1) * 3]!, barkMesh.positions[(startV + sides + 1) * 3 + 1]!, barkMesh.positions[(startV + sides + 1) * 3 + 2]!];
    const outwardOk = dotProduct(crossProduct([pR[0] - p0[0], pR[1] - p0[1], pR[2] - p0[2]], [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]), startFrame.up) >= 0;
    for (let row = 0; row < segs; row++) {
      for (let col = 0; col < sides; col++) {
        const aIdx = startV + row * (sides + 1) + col;
        const nextRow = aIdx + sides + 1;
        if (outwardOk) barkMesh.indices.push(aIdx, nextRow, aIdx + 1, aIdx + 1, nextRow, nextRow + 1);
        else barkMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
      }
    }
    recomputeSmoothGridNormals(barkMesh, startV, startI, segs, sides, { weldPeriodicColumn: true });

    appendOrganicWoodEndCap(woodMesh, {
      center: startFrame.pos,
      outwardNormal: scaleVector(startFrame.tangent, -1),
      right: startFrame.up,
      bitangent: startFrame.side,
      sides,
      rimRadiusAt: () => nodeRadiusAt(0),
      barkColor: primary,
      sapwoodColor: secondary,
      mode: 'hollow',
      seed: 13,
      lod: recipe.lod,
    });
    appendOrganicWoodEndCap(woodMesh, {
      center: endFrame.pos,
      outwardNormal: endFrame.tangent,
      right: endFrame.up,
      bitangent: endFrame.side,
      sides,
      rimRadiusAt: () => nodeRadiusAt(1),
      barkColor: primary,
      sapwoodColor: secondary,
      mode: 'splintered',
      seed: 29,
      splinterScale: 1.4,
      lod: recipe.lod,
    });

    if (params.accentFactor > 0.15) {
      for (let n = 1; n < internodes; n++) {
        if (n % 2 === 0 && internodes > 5) continue;
        const t = n / internodes;
        const nodePos = sampleBezierPoint(culmCurve, t).position;
        const sideSign = n % 2 === 0 ? 1 : -1;
        const twigLen = len * (0.20 + rng() * 0.14);
        const twigDir = normalizeVector([0.42 + rng() * 0.25, 0.36 + rng() * 0.28, sideSign * (0.65 + rng() * 0.25)]);
        const twigEnd = addVectors(nodePos, scaleVector(twigDir, twigLen));
        const twigCurve: BezierPoints = {
          p0: nodePos,
          p1: addVectors(nodePos, scaleVector(twigDir, twigLen * 0.45)),
          p2: addVectors(twigEnd, [0, 0.04, 0]),
          p3: twigEnd,
        };
        appendCappedBezierTube(barkMesh, {
          curve: twigCurve,
          segments: 5,
          sides: 5,
          radiusStart: baseR * 0.16,
          radiusEnd: baseR * 0.05,
          colorStart: primary,
          colorEnd: accent,
        });
        const leafCount = recipe.lod === 0 ? 7 : 4;
        for (let l = 0; l < leafCount; l++) {
          const lt = lerp(0.38, 1.0, l / Math.max(1, leafCount - 1));
          const lPos = sampleBezierPoint(twigCurve, lt).position;
          const lYaw = sideSign * (0.35 + l * 0.32) + (rng() - 0.5) * 0.35;
          appendHighResBotanicalLeaf(foliageMesh, {
            origin: lPos,
            direction: normalizeVector([Math.cos(lYaw) * 0.72, 0.16, Math.sin(lYaw) * 0.72]),
            length: len * 0.13 * (0.82 + rng() * 0.35),
            width: len * 0.024,
            shape: 'lanceolate',
            rows: recipe.lod === 0 ? 6 : 3,
            cols: 2,
            arch: 0.16,
            droop: 0.26,
            cup: 0.04,
            vFold: 0.05,
            colorBase: accent,
            colorTip: mixVectors(accent, [0.85, 0.96, 0.42], 0.30),
            windBase: 0.2,
            windTip: 0.75,
          });
        }
      }
    }

    const out: PlantMeshBuffers<PropMeshSlot>[] = [barkMesh];
    if (woodMesh.positions.length > 0) out.push(woodMesh);
    if (foliageMesh.positions.length > 0) out.push(foliageMesh);
    alignMeshesToGround(out, [barkMesh]);
    return out;
  }

  // Organic multi-order curved limb for oak-gnarled, birch-pale, pine-conifer, driftwood
  const sweepZ = subType === 'driftwood' ? 0.36 : 0.20;
  const archY = subType === 'driftwood' ? 0.24 : 0.15;
  const mainCurve: BezierPoints = {
    p0: [-len * 0.5, baseR * 1.05, -sweepZ * irr],
    p1: [-len * 0.14, baseR * 1.48 + params.formFactor * archY, sweepZ * (0.85 + irr * 0.45)],
    p2: [len * 0.18, baseR * 1.10 + params.formFactor * archY * 0.4, -sweepZ * (0.72 + irr * 0.4)],
    p3: [len * 0.5, baseR * 0.40, sweepZ * 0.45],
  };

  const mainSegs = recipe.lod === 0 ? 22 : 12;
  const mainSides = recipe.lod === 0 ? 16 : 9;
  const seedVal = Math.round(rng() * 100);
  const isBirch = subType === 'birch-pale';

  const startV = barkMesh.positions.length / 3;
  const startI = barkMesh.indices.length;
  const radiusAt = (t: number, a: number): number => {
    const taper = lerp(baseR, baseR * (subType === 'driftwood' ? 0.18 : 0.22), Math.pow(t, 0.85));
    const gnarl = 1 + (subType === 'oak-gnarled' || subType === 'driftwood' ? 0.12 : 0.055) * Math.sin(t * Math.PI * 5 + seedVal) * Math.cos(a * 3 + t * 8);
    const flutes = 1 + 0.068 * irr * Math.cos(a * 6 + seedVal);
    return taper * gnarl * flutes;
  };

  let startFrame!: { pos: Vector3Tuple; tangent: Vector3Tuple; up: Vector3Tuple; side: Vector3Tuple };
  for (let row = 0; row <= mainSegs; row++) {
    const t = row / mainSegs;
    const sample = sampleBezierPoint(mainCurve, t);
    const tangent = normalizeVector(sample.tangent);
    const side = normalizeVector(crossProduct(tangent, [0, 1, 0]));
    const up = normalizeVector(crossProduct(side, tangent));
    if (row === 0) startFrame = { pos: sample.position, tangent, up, side };

    for (let s = 0; s <= mainSides; s++) {
      const a = ((s % mainSides) / mainSides) * TAU;
      const outDir = normalizeVector(addVectors(scaleVector(up, Math.cos(a)), scaleVector(side, Math.sin(a))));
      const rad = radiusAt(t, a);
      const pos = addVectors(sample.position, scaleVector(outDir, rad));
      let col: Vector3Tuple;
      if (isBirch) {
        const lenticel = Math.sin(t * 44 + Math.sin(a * 2) * 0.8) > 0.84 && Math.sin(a * 3 + t * 19) > 0.1;
        col = lenticel ? secondary : scaleVector(primary, 0.92 + 0.08 * Math.cos(a * 4));
      } else if (subType === 'driftwood') {
        const bleach = 0.84 + 0.18 * (0.5 + 0.5 * Math.cos(a * 6 + t * 9));
        col = scaleVector(mixVectors(primary, secondary, 0.25 * (1 - Math.cos(a))), bleach);
      } else {
        col = scaleVector(mixVectors(primary, scaleVector(primary, 0.78), t * 0.45), 0.86 + 0.16 * Math.cos(a * 5 + t * 7));
      }
      appendMeshVertex(barkMesh, pos, outDir, s / mainSides, t * 2.6, col, 0);
    }
  }
  const p0: Vector3Tuple = [barkMesh.positions[startV * 3]!, barkMesh.positions[startV * 3 + 1]!, barkMesh.positions[startV * 3 + 2]!];
  const p1: Vector3Tuple = [barkMesh.positions[(startV + 1) * 3]!, barkMesh.positions[(startV + 1) * 3 + 1]!, barkMesh.positions[(startV + 1) * 3 + 2]!];
  const pR: Vector3Tuple = [barkMesh.positions[(startV + mainSides + 1) * 3]!, barkMesh.positions[(startV + mainSides + 1) * 3 + 1]!, barkMesh.positions[(startV + mainSides + 1) * 3 + 2]!];
  const outwardOk = dotProduct(crossProduct([pR[0] - p0[0], pR[1] - p0[1], pR[2] - p0[2]], [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]), startFrame.up) >= 0;
  for (let row = 0; row < mainSegs; row++) {
    for (let col = 0; col < mainSides; col++) {
      const aIdx = startV + row * (mainSides + 1) + col;
      const nextRow = aIdx + mainSides + 1;
      if (outwardOk) barkMesh.indices.push(aIdx, nextRow, aIdx + 1, aIdx + 1, nextRow, nextRow + 1);
      else barkMesh.indices.push(aIdx, aIdx + 1, nextRow, aIdx + 1, nextRow + 1, nextRow);
    }
  }
  recomputeSmoothGridNormals(barkMesh, startV, startI, mainSegs, mainSides, { weldPeriodicColumn: true });

  // Curling papery white bark peels on birch-pale, or rugged bark flakes on oak-gnarled!
  if (recipe.lod === 0 && (isBirch || subType === 'oak-gnarled')) {
    const peelCount = isBirch ? 5 : 3;
    for (let p = 0; p < peelCount; p++) {
      const pt = lerp(0.14, 0.76, p / Math.max(1, peelCount - 1));
      const pAng = (p % 2 === 0 ? 1 : -1) * (0.45 + (p % 3) * 0.32);
      appendPeelingBarkFlake(
        barkMesh,
        mainCurve,
        radiusAt,
        pt,
        pt + 0.08,
        pAng,
        isBirch ? 0.32 : 0.20,
        baseR * (isBirch ? 0.42 : 0.22),
        primary,
        isBirch ? srgbHexToLinear('#c68c52') : secondary,
      );
    }
  }

  // Jagged snapped wood butt end in `woodMesh` (`wood-endgrain` PBR!)
  appendOrganicWoodEndCap(woodMesh, {
    center: startFrame.pos,
    outwardNormal: scaleVector(startFrame.tangent, -1),
    right: startFrame.up,
    bitangent: startFrame.side,
    sides: mainSides,
    rimRadiusAt: a => radiusAt(0, a),
    barkColor: primary,
    sapwoodColor: isBirch ? srgbHexToLinear('#d6be96') : secondary,
    mode: subType === 'driftwood' ? 'cut' : 'splintered',
    seed: seedVal + 7,
    splinterScale: 1.35,
    lod: recipe.lod,
  });
  const tipSample = sampleBezierPoint(mainCurve, 1);
  const tipBasis = createOrthonormalBasis(normalizeVector(tipSample.tangent));
  appendOrganicWoodEndCap(woodMesh, {
    center: tipSample.position,
    outwardNormal: normalizeVector(tipSample.tangent),
    right: tipBasis.right,
    bitangent: tipBasis.up,
    sides: mainSides,
    rimRadiusAt: a => radiusAt(1, a),
    barkColor: primary,
    sapwoodColor: secondary,
    mode: 'splintered',
    seed: seedVal + 23,
    splinterScale: 0.9,
    lod: recipe.lod,
  });

  // Order-1 crooked curved sub-branches -> Order-2 fine terminal twigs!
  const forkCount = clamp(Math.round(params.detailCount), 2, 7);
  for (let i = 0; i < forkCount; i++) {
    const t = lerp(0.16, 0.84, (i + 0.3) / forkCount);
    const parentSample = sampleBezierPoint(mainCurve, t);
    const parentTan = normalizeVector(parentSample.tangent);
    const sideSign = i % 2 === 0 ? 1 : -1;
    const fLen = len * lerp(0.40, 0.24, t) * (0.85 + rng() * 0.35);
    const yawLift = (rng() - 0.15) * 0.42;
    const forkDir = normalizeVector([
      parentTan[0] * 0.65 + (rng() - 0.2) * 0.25,
      Math.max(0.06, 0.24 + yawLift * 0.65),
      sideSign * (0.58 + rng() * 0.38),
    ]);
    const bendSide: Vector3Tuple = [
      (rng() - 0.5) * fLen * 0.24,
      (0.12 + rng() * 0.16) * fLen,
      sideSign * fLen * (0.14 + rng() * 0.18),
    ];
    const fp0 = parentSample.position;
    const fp3 = addVectors(fp0, scaleVector(forkDir, fLen));
    const forkCurve: BezierPoints = {
      p0: fp0,
      p1: addVectors(mixVectors(fp0, fp3, 0.36), scaleVector(bendSide, 0.7)),
      p2: addVectors(mixVectors(fp0, fp3, 0.72), scaleVector(bendSide, -0.35)),
      p3: fp3,
    };
    const fR0 = radiusAt(t, 0) * 0.64;
    const fR1 = Math.max(0.004, fR0 * 0.22);

    appendCappedBezierTube(barkMesh, {
      curve: forkCurve,
      segments: recipe.lod === 0 ? 9 : 5,
      sides: recipe.lod === 0 ? 8 : 5,
      radiusStart: fR0,
      radiusEnd: fR1,
      colorStart: primary,
      colorEnd: isBirch ? secondary : scaleVector(primary, 0.84),
      radiusProfile: ft => 1 + 0.18 * Math.exp(-ft * 7),
      capStart: false,
      capEnd: true,
    });

    const subTwigs = recipe.lod === 0 ? 3 : 2;
    for (let st = 0; st < subTwigs; st++) {
      const stT = lerp(0.30, 0.85, st / Math.max(1, subTwigs - 1));
      const stSample = sampleBezierPoint(forkCurve, stT);
      const stTan = normalizeVector(stSample.tangent);
      const stSign = (st + i) % 2 === 0 ? 1 : -1;
      const stLen = fLen * (0.36 + rng() * 0.24);
      const stDir = normalizeVector([
        stTan[0] * 0.62 + (rng() - 0.3) * 0.35,
        Math.max(-0.08, stTan[1] + 0.18 + (rng() - 0.3) * 0.3),
        stTan[2] * 0.55 + stSign * 0.65,
      ]);
      const stEnd = addVectors(stSample.position, scaleVector(stDir, stLen));
      const stCurve: BezierPoints = {
        p0: stSample.position,
        p1: addVectors(mixVectors(stSample.position, stEnd, 0.4), [0, stLen * 0.14, stSign * stLen * 0.10]),
        p2: mixVectors(stSample.position, stEnd, 0.76),
        p3: stEnd,
      };
      appendCappedBezierTube(barkMesh, {
        curve: stCurve,
        segments: 5,
        sides: 5,
        radiusStart: lerp(fR0, fR1, stT) * 0.64,
        radiusEnd: Math.max(0.0025, fR1 * 0.42),
        colorStart: isBirch ? secondary : scaleVector(primary, 0.86),
        colorEnd: isBirch ? secondary : scaleVector(primary, 0.72),
        capStart: false,
        capEnd: true,
      });

      if (subType === 'pine-conifer' && params.accentFactor > 0.15) {
        // Dense lush 3D bottlebrush pine needle rosettes along every conifer shoot!
        const needles = recipe.lod === 0 ? 30 : 14;
        const nTip = sampleBezierPoint(stCurve, 0.94).position;
        const pineDark = scaleVector(accent, 0.58);
        const pineBright = mixVectors(accent, [0.46, 0.78, 0.24], 0.34);
        for (let nd = 0; nd < needles; nd++) {
          const na = nd * GOLDEN_ANGLE + st * 2.1;
          const frac = (nd + 0.5) / needles;
          const nDir = normalizeVector([
            stDir[0] * 0.48 + Math.cos(na) * 0.78,
            0.22 + Math.sin(na * 1.4) * 0.50,
            stDir[2] * 0.48 + Math.sin(na) * 0.78,
          ]);
          appendHighResBotanicalLeaf(foliageMesh, {
            origin: mixVectors(stSample.position, nTip, frac * 0.90 + 0.06),
            direction: nDir,
            length: len * 0.088 * (0.82 + rng() * 0.34),
            width: len * 0.0082,
            shape: 'sword',
            rows: 3,
            cols: 2,
            arch: 0.06,
            droop: 0.08,
            cup: 0,
            vFold: 0,
            colorBase: pineDark,
            colorTip: pineBright,
          });
        }
      } else if (subType === 'birch-pale' && params.accentFactor > 0.20) {
        // Serrated golden birch leaves + drooping catkin tassels on fine birch twigs
        const bLeafCount = recipe.lod === 0 ? 3 : 2;
        for (let bl = 0; bl < bLeafCount; bl++) {
          const lp = sampleBezierPoint(stCurve, 0.48 + bl * 0.24).position;
          appendHighResBotanicalLeaf(foliageMesh, {
            origin: lp,
            direction: normalizeVector([stDir[0], -0.25, stDir[2] + (bl % 2 === 0 ? 0.52 : -0.52)]),
            length: len * 0.066,
            width: len * 0.044,
            shape: 'serrated',
            rows: 5,
            cols: 3,
            arch: 0.10,
            droop: 0.22,
            cup: 0.10,
            vFold: 0.06,
            colorBase: accent,
            colorTip: scaleVector(accent, 0.80),
          });
        }
        if (recipe.lod === 0 && st === subTwigs - 1) {
          appendClosedPole(barkMesh, {
            start: stEnd,
            end: [stEnd[0], stEnd[1] - len * 0.055, stEnd[2]],
            radiusStart: 0.005,
            radiusEnd: 0.003,
            sides: 5,
            segments: 2,
            colorStart: scaleVector(accent, 0.72),
            colorEnd: scaleVector(accent, 0.52),
            capStart: true,
            capEnd: true,
          });
        }
      } else if (subType === 'oak-gnarled' && params.accentFactor > 0.20 && recipe.lod === 0 && i % 2 === 0 && st === 0) {
        // Dried russet curling autumn oak leaves clinging to fine gnarled branch tips
        const dryBase = mixVectors(secondary, [0.58, 0.34, 0.14], 0.62);
        const dryTip = mixVectors(dryBase, [0.76, 0.48, 0.18], 0.48);
        for (let ol = 0; ol < 2; ol++) {
          const lp = sampleBezierPoint(stCurve, 0.58 + ol * 0.34).position;
          appendHighResBotanicalLeaf(foliageMesh, {
            origin: lp,
            direction: normalizeVector([stDir[0], -0.32 + ol * 0.14, stDir[2] + (ol === 0 ? 0.55 : -0.55)]),
            length: len * 0.072,
            width: len * 0.044,
            shape: 'serrated',
            rows: 5,
            cols: 3,
            arch: 0.12,
            droop: 0.28,
            cup: 0.14,
            vFold: 0.08,
            twist: ol === 0 ? 0.22 : -0.22,
            colorBase: dryBase,
            colorTip: dryTip,
          });
        }
      }
    }

    // Sculpted woody dark-chestnut 3D pinecones in barkMesh (surface wood PBR)
    if (subType === 'pine-conifer' && params.accentFactor > 0.20 && i < 4) {
      const conePos = sampleBezierPoint(forkCurve, 0.34).position;
      const coneDark = scaleVector(primary, 0.44);
      const coneCinnamon = scaleVector(mixVectors(primary, secondary, 0.55), 0.78);
      appendPinecone(
        barkMesh,
        [conePos[0], conePos[1] + baseR * 0.42, conePos[2]],
        normalizeVector([sideSign * 0.38, 0.52, 0.55]),
        len * 0.084,
        len * 0.035,
        coneDark,
        coneCinnamon,
        recipe.lod,
      );
    }
  }

  // Conforming draped velvety moss blankets on oak-gnarled & driftwood + bracket shelf cluster
  if ((subType === 'oak-gnarled' || subType === 'driftwood') && params.accentFactor > 0.15) {
    const patches = Math.max(2, Math.round(3 * params.accentFactor));
    for (let m = 0; m < patches; m++) {
      const centerT = lerp(0.18, 0.74, (m + 0.5) / patches);
      appendCurveConformingMoss(foliageMesh, {
        curve: mainCurve,
        radiusAt,
        tStart: clamp(centerT - 0.12, 0.05, 0.82),
        tEnd: clamp(centerT + 0.12, 0.14, 0.92),
        centerAngle: (m % 2 === 0 ? 1 : -1) * 0.18,
        arcHalfSpan: 0.96,
        thickness: baseR * (subType === 'driftwood' ? 0.18 : 0.28),
        mossColor: accent,
        seed: seedVal + m * 4.7,
        lod: recipe.lod,
      });
    }
    if (subType === 'oak-gnarled' && recipe.lod < 2) {
      const shPt = sampleBezierPoint(mainCurve, 0.36).position;
      appendBracketFungusCluster(
        detailMesh,
        [shPt[0], shPt[1], shPt[2] + baseR * 0.72],
        [0.1, 0.12, 1],
        baseR * 0.88,
        mixVectors(secondary, [0.68, 0.42, 0.18], 0.55),
        [0.95, 0.90, 0.78],
        recipe.lod,
      );
    }
  }

  const out: PlantMeshBuffers<PropMeshSlot>[] = [barkMesh];
  if (woodMesh.positions.length > 0) out.push(woodMesh);
  if (foliageMesh.positions.length > 0) out.push(foliageMesh);
  if (detailMesh.positions.length > 0) out.push(detailMesh);
  alignMeshesToGround(out, [barkMesh]);
  return out;
}
