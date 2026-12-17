import { sampleCubicBezier } from '../../core/geometry/curve';
import type { CubicBezierCurve } from '../../core/geometry/curve';
import {
  alignMeshesToGround,
  appendMeshVertex,
  appendQuadGridIndices,
  createPlantMeshBuffers,
} from '../../core/geometry/mesh';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  TAU,
  addVectors,
  clamp,
  crossProduct,
  dotProduct,
  normalizeVector,
  polarPoint,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { vegetationDefaults, woodDefaultsV7 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';

export type BambooTreeMesh = PlantMeshBuffers<'bark' | 'foliage'>;

export interface BambooBuildResult {
  meshes: BambooTreeMesh[];
  flowerStats: { flowerCount: number; clusterCount: number; corollaCount: number; bakedClusters: number };
  flowerAnchors: never[];
  flowerFocus: undefined;
}

/** Smooth segmented bamboo culm with prominent botanical nodal diaphragm rings. */
function appendBambooCulm(
  mesh: BambooTreeMesh,
  curve: CubicBezierCurve,
  baseRadius: number,
  topRadius: number,
  nodeCount: number,
  ringsPerInternode: number,
  sides: number,
  barkScale: number,
  phase: number,
): void {
  const totalRings = nodeCount * ringsPerInternode;
  const startVertex = mesh.positions.length / 3;
  let frame: Vector3Tuple = [1, 0, 0];
  let traveled = 0;
  let prev = curve[0];
  const ringPoints: Vector3Tuple[][] = [];
  const tangents: Vector3Tuple[] = [];
  const tones: number[] = [];
  const vCoords: number[] = [];
  const uRepeats = Math.max(1, Math.round(TAU * baseRadius * barkScale));

  for (let ring = 0; ring <= totalRings; ring++) {
    const t = ring / totalRings;
    const center = sampleCubicBezier(curve, t);
    let tangent = normalizeVector(
      subtractVectors(sampleCubicBezier(curve, Math.min(1, t + 0.002)), sampleCubicBezier(curve, Math.max(0, t - 0.002))),
      1e-10,
    );
    if (ring === 0) tangent = [0, 1, 0];

    traveled += Math.hypot(...subtractVectors(center, prev));
    prev = center;

    frame = subtractVectors(frame, scaleVector(tangent, dotProduct(frame, tangent)));
    if (Math.hypot(...frame) < 0.01) {
      frame = crossProduct(tangent, Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
    }
    frame = normalizeVector(frame, 1e-10);
    const binormal = normalizeVector(crossProduct(tangent, frame), 1e-10);

    // Botanical bamboo internode flare near every diaphragm joint
    const internodePos = ring % ringsPerInternode;
    const isNode = ring > 0 && ring < totalRings && internodePos === 0;
    const isNearNode =
      ring > 0
      && ring < totalRings
      && (internodePos === 1 || internodePos === ringsPerInternode - 1);
    const nodeBulge = isNode ? 0.16 : isNearNode ? 0.055 : 0;
    const taper = topRadius + (baseRadius - topRadius) * Math.pow(1 - t, 0.72);
    const radius = taper * (1 + nodeBulge);

    const row: Vector3Tuple[] = [];
    for (let side = 0; side < sides; side++) {
      const angle = (TAU * side) / sides;
      const radial = addVectors(scaleVector(frame, Math.cos(angle)), scaleVector(binormal, Math.sin(angle)));
      const micro = 1 + 0.014 * Math.cos(angle * 4 + phase);
      row.push(addVectors(center, scaleVector(radial, radius * micro)));
    }
    ringPoints.push(row);
    tangents.push(tangent);
    // Crisp dark/pale nodal crease tint for unmistakable segmented bamboo silhouettes
    tones.push(clamp(isNode ? 0.68 : isNearNode ? 1.05 : 0.88 + 0.12 * t, 0.62, 1.08));
    // Align v coordinate smoothly with internode frequency so bamboo bark texture bands lock cleanly
    vCoords.push(traveled * barkScale * 1.45);
  }

  for (let ring = 0; ring <= totalRings; ring++) {
    const row = ringPoints[ring]!;
    const tone = tones[ring]!;
    for (let side = 0; side <= sides; side++) {
      const ws = side % sides;
      const around = subtractVectors(row[(ws + 1) % sides]!, row[(ws + sides - 1) % sides]!);
      const along = subtractVectors(
        ringPoints[Math.min(totalRings, ring + 1)]![ws]!,
        ringPoints[Math.max(0, ring - 1)]![ws]!,
      );
      const normal = normalizeVector(crossProduct(around, along), 1e-10);
      appendMeshVertex(
        mesh,
        row[ws]!,
        normal,
        (side / sides) * uRepeats,
        vCoords[ring]!,
        [tone, tone, tone],
        clamp(Math.pow(ring / totalRings, 1.6) * 0.48, 0, 0.55),
      );
    }
  }
  appendQuadGridIndices(mesh, startVertex, totalRings, sides);

  for (const endIndex of [0, totalRings]) {
    const center = sampleCubicBezier(curve, endIndex === 0 ? 0 : 1);
    const capNormal = scaleVector(tangents[endIndex]!, endIndex === 0 ? -1 : 1);
    const cIdx = appendMeshVertex(mesh, center, capNormal, 0.5, 0.5, [0.76, 0.78, 0.72], 0);
    for (let side = 0; side < sides; side++) {
      const angle = (TAU * side) / sides;
      appendMeshVertex(
        mesh,
        ringPoints[endIndex]![side]!,
        capNormal,
        0.5 + 0.48 * Math.cos(angle),
        0.5 + 0.48 * Math.sin(angle),
        [0.80, 0.82, 0.76],
        0,
      );
    }
    for (let side = 0; side < sides; side++) {
      const a = cIdx + 1 + side;
      const b = cIdx + 1 + ((side + 1) % sides);
      if (endIndex === 0) mesh.indices.push(cIdx, b, a);
      else mesh.indices.push(cIdx, a, b);
    }
  }
}

/** Slender arching bamboo leaf blade mapped cleanly onto the 2x2 ProcThreeTree lance leaf atlas. */
function appendBambooLeafBlade(
  mesh: BambooTreeMesh,
  base: Vector3Tuple,
  direction: Vector3Tuple,
  width: number,
  length: number,
  roll: number,
  tile: number,
  shade: number,
  windWeight: number,
): void {
  const forward = normalizeVector(direction, 1e-10);
  const side = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]), 1e-10);
  const up = normalizeVector(crossProduct(side, forward), 1e-10);
  const axis = addVectors(scaleVector(side, Math.cos(roll)), scaleVector(up, Math.sin(roll)));
  const normal = normalizeVector(crossProduct(axis, forward), 1e-10);
  const start = mesh.positions.length / 3;
  const col = tile % 2;
  const row = Math.floor(tile / 2);

  for (let i = 0; i <= 2; i++) {
    for (let j = 0; j <= 2; j++) {
      const u = j / 2;
      const v = i / 2;
      const arch = length * (0.14 * Math.sin(Math.PI * v) - 0.12 * v * v);
      const cup = width * 0.14 * (1 - Math.abs(2 * u - 1));
      const point = addVectors(
        addVectors(base, scaleVector(forward, length * v)),
        addVectors(scaleVector(axis, width * (u - 0.5)), scaleVector(normal, arch + cup)),
      );
      const vertShade = clamp(shade * (0.86 + 0.22 * v), 0.58, 1.06);
      appendMeshVertex(
        mesh,
        point,
        normal,
        (col + 0.025 + u * 0.95) / 2,
        1 - (row + 0.975 - v * 0.95) / 2,
        [vertShade, vertShade, vertShade],
        clamp(windWeight + v * v * 0.24, 0, 1),
      );
    }
  }
  appendQuadGridIndices(mesh, start, 2, 2);
}

/**
 * Generates an authentic Giant Bamboo (Dendrocalamus giganteus) clump:
 * gracefully arching segmented green culms with raised nodal rings and feathery upper lanceolate leaf sprays.
 */
export function generateGiantBambooTree(recipe: TreeRecipe): BambooBuildResult {
  const parameters = recipe.parameters;
  const options = { ...vegetationDefaults, ...parameters };
  const wood = { ...woodDefaultsV7, ...parameters };
  const lod = recipe.lod;
  const ageScale = parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const culmBaseR = clamp(parameters.trunkRadius * (parameters.age === 'young' ? 0.72 : 1.02) * 0.56, 0.032, 0.12);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('bamboo-phase')() * TAU;

  const bark = createPlantMeshBuffers<'bark' | 'foliage'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage'>('foliage');

  const stage = parameters.bloomStage ?? 'foliage';
  const hasLeaves = parameters.health !== 'dead' && stage !== 'bare' && options.leafDensity > 0.01;
  const spreadScale = clamp(parameters.crownWidth * options.branchSpread * 0.92, 0.55, 1.38);

  // Strict LOD decrease across culms, rings/sides, twigs, and leaf cards
  const culmCount = Math.max(
    3,
    Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 4) * clamp(0.75 + 0.35 * parameters.density, 0.7, 1.15)),
  );
  const nodeCount = lod === 0 ? 11 : lod === 1 ? 8 : 5;
  const ringsPerInternode = lod === 0 ? 3 : lod === 1 ? 2 : 1;
  const culmSides = lod === 0 ? 10 : lod === 1 ? 7 : 5;

  for (let c = 0; c < culmCount; c++) {
    const cRng = random(`bamboo-culm-${c}`);
    const isCenter = c === 0;
    const azimuth = phase + c * GOLDEN_ANGLE + (cRng() - 0.5) * 0.32;
    const clumpDist = isCenter ? 0 : culmBaseR * (1.8 + 1.4 * Math.sqrt(c / Math.max(1, culmCount - 1))) * (0.85 + cRng() * 0.30);
    const startPos: Vector3Tuple = [Math.cos(azimuth) * clumpDist, 0, Math.sin(azimuth) * clumpDist];

    const culmH = height * (isCenter ? 1.0 : 0.80 + cRng() * 0.22);
    const leanAmt = (isCenter ? 0.10 : 0.22 + cRng() * 0.24) * culmH * (0.55 + parameters.curvature * 1.1) * spreadScale;
    const endPos: Vector3Tuple = [
      startPos[0] + Math.cos(azimuth) * leanAmt,
      culmH,
      startPos[2] + Math.sin(azimuth) * leanAmt,
    ];
    const culmCurve: CubicBezierCurve = [
      startPos,
      [
        startPos[0] + Math.cos(azimuth) * leanAmt * 0.12,
        culmH * 0.36,
        startPos[2] + Math.sin(azimuth) * leanAmt * 0.12,
      ],
      [
        startPos[0] + Math.cos(azimuth) * leanAmt * 0.52,
        culmH * 0.74,
        startPos[2] + Math.sin(azimuth) * leanAmt * 0.52,
      ],
      endPos,
    ];

    const r0 = culmBaseR * (isCenter ? 1.04 : 0.78 + cRng() * 0.26);
    const r1 = r0 * 0.26;
    appendBambooCulm(bark, culmCurve, r0, r1, nodeCount, ringsPerInternode, culmSides, wood.barkScale, azimuth);

    // Nodal branch twigs + feathery bamboo foliage sprays on upper 60% of culm nodes
    const firstLeafNode = Math.max(2, Math.floor(nodeCount * 0.38));
    for (let n = firstLeafNode; n <= nodeCount; n++) {
      const nodeT = clamp(n / nodeCount, 0.38, 0.99);
      const nodeCenter = sampleCubicBezier(culmCurve, nodeT);
      const nodeR = r1 + (r0 - r1) * Math.pow(1 - nodeT, 0.72);
      const twigCount = n === nodeCount ? (lod === 2 ? 2 : 3) : lod === 0 ? 3 : lod === 1 ? 2 : 1;

      for (let tw = 0; tw < twigCount; tw++) {
        const twigAngle = azimuth + (tw - (twigCount - 1) * 0.5) * 1.15 + (n * 1.37) + (cRng() - 0.5) * 0.38;
        const twigLen = culmH * (0.09 + 0.06 * (1 - nodeT * 0.45)) * spreadScale * (0.82 + cRng() * 0.34);
        const twigTip: Vector3Tuple = [
          nodeCenter[0] + Math.cos(twigAngle) * twigLen,
          nodeCenter[1] + twigLen * (0.34 - nodeT * 0.16),
          nodeCenter[2] + Math.sin(twigAngle) * twigLen,
        ];
        const twigMid: Vector3Tuple = [
          (nodeCenter[0] + twigTip[0]) * 0.5,
          nodeCenter[1] + twigLen * 0.24,
          (nodeCenter[2] + twigTip[2]) * 0.5,
        ];
        const twigCurve: CubicBezierCurve = [nodeCenter, twigMid, twigMid, twigTip];

        appendBambooCulm(
          bark,
          twigCurve,
          Math.max(0.004, nodeR * 0.28),
          Math.max(0.002, nodeR * 0.09),
          1,
          lod === 0 ? 3 : 2,
          lod === 0 ? 5 : 3,
          wood.barkScale * 1.4,
          twigAngle,
        );

        if (!hasLeaves) continue;
        if (parameters.health === 'dry' && cRng() < 0.24) continue;

        const leavesOnTwig = Math.max(1, Math.round((lod === 0 ? 5 : lod === 1 ? 3 : 2) * clamp(options.leafDensity, 0.3, 1.2)));
        const leafLenBase = culmH * 0.072 * options.leafScale * (lod === 2 ? 1.24 : 1.0);
        for (let lf = 0; lf < leavesOnTwig; lf++) {
          const lfT = 0.28 + (0.72 * lf) / Math.max(1, leavesOnTwig - 1);
          const lfBase = sampleCubicBezier(twigCurve, lfT);
          const lfYaw = twigAngle + (lf % 2 === 0 ? 0.52 : -0.52) + (cRng() - 0.5) * 0.44;
          const lfDir = polarPoint(lfYaw, 1, -0.22 + (cRng() - 0.5) * 0.38);
          const lLen = leafLenBase * (0.85 + cRng() * 0.30);
          appendBambooLeafBlade(
            foliage,
            lfBase,
            lfDir,
            lLen * 0.72,
            lLen,
            (lf % 2 === 0 ? 0.16 : -0.16) + (cRng() - 0.5) * 0.28,
            Math.floor(cRng() * 4),
            clamp(0.78 + 0.26 * nodeT, 0.65, 1.06),
            clamp(0.28 + nodeT * 0.56, 0.15, 0.90),
          );
        }
      }
    }
  }

  const meshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes, [bark]);
  return {
    meshes,
    flowerStats: { flowerCount: 0, clusterCount: 0, corollaCount: 0, bakedClusters: 0 },
    flowerAnchors: [],
    flowerFocus: undefined,
  };
}
