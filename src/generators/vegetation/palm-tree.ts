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
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { vegetationDefaults, woodDefaultsV7 } from '../../model/assets/tree';
import type { PalmSpecies, TreeRecipe } from '../../model/assets/tree';

export type PalmMesh = PlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>;

interface PalmBuildResult {
  meshes: PalmMesh[];
  flowerStats: { flowerCount: number; clusterCount: number; corollaCount: number; bakedClusters: number };
  flowerAnchors: never[];
  flowerFocus: undefined;
}

/** Ringed tropical palm trunk with horizontal leaf-scar undulations and swollen fibrous root bole. */
function appendRingedPalmTrunk(
  mesh: PalmMesh,
  curve: CubicBezierCurve,
  baseRadius: number,
  topRadius: number,
  rings: number,
  sides: number,
  barkScale: number,
  rootExposure: number,
  phase: number,
  isCoconut: boolean,
): void {
  const startVertex = mesh.positions.length / 3;
  let frame: Vector3Tuple = [1, 0, 0];
  let traveled = 0;
  let prev = curve[0];
  const ringPoints: Vector3Tuple[][] = [];
  const tangents: Vector3Tuple[] = [];
  const tones: number[] = [];
  const vCoords: number[] = [];
  const uRepeats = Math.max(1, Math.round(TAU * baseRadius * barkScale));
  const scarRings = isCoconut ? 28 : 22;

  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const center = sampleCubicBezier(curve, t);
    let tangent = normalizeVector(
      subtractVectors(sampleCubicBezier(curve, Math.min(1, t + 0.001)), sampleCubicBezier(curve, Math.max(0, t - 0.001))),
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

    // Fibrous swollen root bole at base + subtle taper + real horizontal leaf-scar rings
    const boleFlare = Math.pow(Math.max(0, 1 - t / 0.14), 2.4) * (0.48 + rootExposure * 0.45);
    const scarWave = Math.sin(t * scarRings * TAU);
    const scarRidge = (isCoconut ? 0.042 : 0.026) * scarWave * smoothstep01(0.06, 0.16, t);
    const radius = (topRadius + (baseRadius - topRadius) * Math.pow(1 - t, 0.82)) * (1 + boleFlare + scarRidge);

    const row: Vector3Tuple[] = [];
    for (let side = 0; side < sides; side++) {
      const angle = (TAU * side) / sides;
      const rootFlute =
        t < 0.16
          ? 1 + (0.06 + rootExposure * 0.08) * Math.cos(angle * 7 + phase) * Math.pow(1 - t / 0.16, 2)
          : 1 + 0.015 * Math.cos(angle * 3 + t * 5 + phase);
      const radial = addVectors(scaleVector(frame, Math.cos(angle)), scaleVector(binormal, Math.sin(angle)));
      row.push(addVectors(center, scaleVector(radial, radius * rootFlute)));
    }
    ringPoints.push(row);
    tangents.push(tangent);
    // Subtle dark crease in every horizontal leaf-scar furrow
    tones.push(clamp(0.84 + 0.12 * Math.min(1, t * 2) + 0.05 * scarWave, 0.68, 1.0));
    vCoords.push(traveled * barkScale * 1.15);
  }

  for (let ring = 0; ring <= rings; ring++) {
    const row = ringPoints[ring]!;
    const tone = tones[ring]!;
    for (let side = 0; side <= sides; side++) {
      const ws = side % sides;
      const around = subtractVectors(row[(ws + 1) % sides]!, row[(ws + sides - 1) % sides]!);
      const along = subtractVectors(
        ringPoints[Math.min(rings, ring + 1)]![ws]!,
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
        0,
      );
    }
  }
  appendQuadGridIndices(mesh, startVertex, rings, sides);

  // Close bottom and top trunk caps
  for (const endIndex of [0, rings]) {
    const center = sampleCubicBezier(curve, endIndex === 0 ? 0 : 1);
    const capNormal = scaleVector(tangents[endIndex]!, endIndex === 0 ? -1 : 1);
    const cIdx = appendMeshVertex(mesh, center, capNormal, 0.5, 0.5, [0.82, 0.82, 0.82], 0);
    for (let side = 0; side < sides; side++) {
      const angle = (TAU * side) / sides;
      appendMeshVertex(
        mesh,
        ringPoints[endIndex]![side]!,
        capNormal,
        0.5 + 0.48 * Math.cos(angle),
        0.5 + 0.48 * Math.sin(angle),
        [0.82, 0.82, 0.82],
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

function smoothstep01(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Smooth cylindrical green crownshaft (Royal/Tropical Palm) in the solid vertex-colored pedicels mesh. */
function appendCrownshaft(
  mesh: PalmMesh,
  base: Vector3Tuple,
  axisDir: Vector3Tuple,
  length: number,
  baseRadius: number,
  topRadius: number,
  color: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const rings = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  const sides = lod === 0 ? 12 : lod === 1 ? 8 : 6;
  const up = normalizeVector(axisDir, 1e-10);
  const right = normalizeVector(crossProduct(up, Math.abs(up[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]), 1e-10);
  const fwd = normalizeVector(crossProduct(right, up), 1e-10);
  const start = mesh.positions.length / 3;

  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const bulge = 1 + 0.14 * Math.sin(Math.PI * t);
    const rad = (baseRadius + (topRadius - baseRadius) * t) * bulge;
    const center = addVectors(base, scaleVector(up, length * t));
    const shade = 0.84 + 0.20 * t;
    for (let s = 0; s <= sides; s++) {
      const a = (TAU * (s % sides)) / sides;
      const normal = addVectors(scaleVector(right, Math.cos(a)), scaleVector(fwd, Math.sin(a)));
      appendMeshVertex(
        mesh,
        addVectors(center, scaleVector(normal, rad)),
        normal,
        s / sides,
        t,
        scaleVector(color, shade),
        0,
      );
    }
  }
  appendQuadGridIndices(mesh, start, rings, sides);
}

/** Smooth 3D ovoid coconut hanging beneath the crown of a coconut palm. */
function appendCoconutFruit(
  mesh: PalmMesh,
  center: Vector3Tuple,
  rx: number,
  ry: number,
  color: Vector3Tuple,
  lod: 0 | 1 | 2,
): void {
  const rings = lod === 0 ? 6 : 4;
  const segs = lod === 0 ? 8 : 6;
  const start = mesh.positions.length / 3;

  for (let r = 0; r <= rings; r++) {
    const theta = (Math.PI * r) / rings;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const shade = 0.72 + 0.32 * (0.5 + 0.5 * cosT);
    for (let s = 0; s <= segs; s++) {
      const phi = (TAU * (s % segs)) / segs;
      const nx = sinT * Math.cos(phi);
      const ny = cosT;
      const nz = sinT * Math.sin(phi);
      // Slight 3-lobed botanical coconut contour
      const husk = 1 + 0.045 * Math.cos(3 * phi) * sinT;
      const pos: Vector3Tuple = [
        center[0] + rx * nx * husk,
        center[1] + ry * ny,
        center[2] + rx * nz * husk,
      ];
      appendMeshVertex(mesh, pos, normalizeVector([nx / rx, ny / ry, nz / rx], 1e-10), s / segs, r / rings, scaleVector(color, shade), 0.08);
    }
  }
  appendQuadGridIndices(mesh, start, rings, segs);
}

/**
 * 3D Arching Pinnate Palm Frond:
 * Built as a smooth V-folded curved mesh along a parabolic arch, mapped onto the full-resolution
 * pinnate palm frond PBR atlas (u in [0, 1] across both leaflet wings, v in [0, 1] base to arched tip).
 */
function appendPalmFrond(
  mesh: PalmMesh,
  anchor: Vector3Tuple,
  azimuth: number,
  length: number,
  width: number,
  liftAngle: number,
  droopStrength: number,
  roll: number,
  shade: number,
  lod: 0 | 1 | 2,
): void {
  const lengthSteps = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  // 5 cross-section columns (left outer, left mid, central rachis ridge, right mid, right outer)
  const crossU = lod === 2 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  const crossCount = crossU.length - 1;
  const start = mesh.positions.length / 3;

  const dirH: Vector3Tuple = [Math.cos(azimuth), 0, Math.sin(azimuth)];
  const sideBase: Vector3Tuple = [-Math.sin(azimuth), 0, Math.cos(azimuth)];

  const archPoint = (v: number): Vector3Tuple => {
    const reach = length * (0.98 * v - 0.06 * v * v);
    const archY = length * (Math.sin(liftAngle) * v - droopStrength * Math.pow(v, 2.05));
    return addVectors(anchor, [dirH[0] * reach, archY, dirH[2] * reach]);
  };

  for (let i = 0; i <= lengthSteps; i++) {
    const v = i / lengthSteps;
    const center = archPoint(v);
    const next = archPoint(Math.min(1, v + 0.02));
    const prev = archPoint(Math.max(0, v - 0.02));
    const tangent = normalizeVector(subtractVectors(next, prev), 1e-10);
    const localUp0 = normalizeVector(crossProduct(sideBase, tangent), 1e-10);
    const localSide = addVectors(scaleVector(sideBase, Math.cos(roll)), scaleVector(localUp0, Math.sin(roll)));
    const localUp = normalizeVector(crossProduct(localSide, tangent), 1e-10);

    // Taper width organically near petiole base and feathered tip
    const widthProfile = Math.sin(Math.PI * Math.pow(clamp(v * 0.94 + 0.03), 0.72));
    const halfW = width * 0.5 * (0.22 + 0.88 * widthProfile);

    for (let j = 0; j < crossU.length; j++) {
      const u = crossU[j]!;
      const signed = (u - 0.5) * 2; // -1..1
      const absS = Math.abs(signed);
      // Natural V-fold along the rachis + gentle outward leaflet droop toward the outer margins
      const vFoldY = halfW * (0.24 * (1 - absS) - 0.34 * absS * absS * (0.55 + 0.45 * v));
      const pos = addVectors(
        center,
        addVectors(scaleVector(localSide, signed * halfW), scaleVector(localUp, vFoldY)),
      );
      const normal = normalizeVector(
        addVectors(scaleVector(localUp, 0.84), scaleVector(localSide, signed * 0.38)),
        1e-10,
      );
      const vertShade = clamp(shade * (0.82 + 0.22 * v) * (1.04 - 0.10 * absS), 0.56, 1.06);
      appendMeshVertex(
        mesh,
        pos,
        normal,
        u,
        v,
        [vertShade, vertShade, vertShade],
        clamp(v * v * 0.95, 0, 1),
      );
    }
  }

  appendQuadGridIndices(mesh, start, lengthSteps, crossCount);
}

export function generatePalmTree(recipe: TreeRecipe): PalmBuildResult {
  const parameters = recipe.parameters;
  const species = parameters.species as PalmSpecies;
  const isCoconut = species === 'coconut';
  const options = { ...vegetationDefaults, ...parameters };
  const wood = { ...woodDefaultsV7, ...parameters };
  const lod = recipe.lod;
  const ageScale = parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * (parameters.age === 'young' ? 0.68 : parameters.age === 'old' ? 1.18 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('palm-trunk')() * TAU;

  const bark = createPlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>('foliage');
  const pedicels = createPlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>('pedicels');

  // Sweeping graceful coastal curve for coconut; stately gentle arc for royal/tropical palm
  const leanMultiplier = isCoconut ? 0.42 : 0.20;
  const lean = parameters.curvature * height * leanMultiplier;
  const trunkHeight = isCoconut ? height * 0.88 : height * 0.82;
  const trunk: CubicBezierCurve = isCoconut
    ? [
        [0, 0, 0],
        polarPoint(phase, lean * 0.68, trunkHeight * 0.32),
        polarPoint(phase + 0.08, lean * 1.12, trunkHeight * 0.72),
        polarPoint(phase, lean * 0.95, trunkHeight),
      ]
    : [
        [0, 0, 0],
        polarPoint(phase, lean * 0.32, trunkHeight * 0.34),
        polarPoint(phase - 0.06, lean * 0.76, trunkHeight * 0.72),
        polarPoint(phase, lean, trunkHeight),
      ];

  const trunkTopRadius = radius * (isCoconut ? 0.46 : 0.56);
  appendRingedPalmTrunk(
    bark,
    trunk,
    radius,
    trunkTopRadius,
    lod === 0 ? 34 : lod === 1 ? 18 : 9,
    lod === 0 ? 18 : lod === 1 ? 12 : 7,
    wood.barkScale,
    parameters.rootExposure,
    phase,
    isCoconut,
  );

  const trunkApex = sampleCubicBezier(trunk, 1);
  const apexTangent = normalizeVector(
    subtractVectors(sampleCubicBezier(trunk, 1), sampleCubicBezier(trunk, 0.94)),
    1e-10,
  );

  // Smooth green crownshaft on tropical palm; short crown collar + hanging 3D coconuts on coconut palm
  let crownOrigin: Vector3Tuple = trunkApex;
  if (!isCoconut) {
    const shaftLen = height * 0.125;
    const shaftColor = srgbHexToLinear(parameters.health === 'dry' ? '#7b8c42' : '#4a8535');
    appendCrownshaft(
      pedicels,
      addVectors(trunkApex, scaleVector(apexTangent, -radius * 0.25)),
      apexTangent,
      shaftLen,
      trunkTopRadius * 1.06,
      trunkTopRadius * 0.78,
      shaftColor,
      lod,
    );
    crownOrigin = addVectors(trunkApex, scaleVector(apexTangent, shaftLen * 0.86));
  } else {
    // Short fibrous coconut crown collar
    const collarLen = height * 0.045;
    appendCrownshaft(
      pedicels,
      addVectors(trunkApex, scaleVector(apexTangent, -radius * 0.12)),
      apexTangent,
      collarLen,
      trunkTopRadius * 1.10,
      trunkTopRadius * 0.86,
      srgbHexToLinear('#5c4830'),
      lod,
    );
    crownOrigin = addVectors(trunkApex, scaleVector(apexTangent, collarLen * 0.72));

    // Clustered 3D coconuts hanging clearly beneath the fronds
    if (parameters.health !== 'dead') {
      const nutRng = random('coconut-fruits');
      const nutCount = lod === 0 ? 10 : lod === 1 ? 6 : 4;
      const greenNut = srgbHexToLinear('#5f8629');
      const goldenNut = srgbHexToLinear('#9a7228');
      for (let i = 0; i < nutCount; i++) {
        const a = phase + i * GOLDEN_ANGLE + (nutRng() - 0.5) * 0.28;
        const dist = trunkTopRadius * (1.35 + 0.65 * (i % 2));
        const drop = -trunkTopRadius * (0.95 + 0.75 * (i % 3));
        const nutCenter = addVectors(crownOrigin, [Math.cos(a) * dist, drop, Math.sin(a) * dist]);
        const rx = height * (0.022 + nutRng() * 0.005);
        const ry = rx * 1.22;
        const nutColor = i % 3 === 0 ? goldenNut : greenNut;
        appendCoconutFruit(pedicels, nutCenter, rx, ry, nutColor, lod);
      }
    }
  }

  // 3 Natural apical tiers of 3D arching pinnate fronds
  const stage = parameters.bloomStage ?? 'foliage';
  const hasFronds = parameters.health !== 'dead' && stage !== 'bare' && options.leafDensity > 0.01;
  if (hasFronds) {
    const frondRng = random('palm-fronds');
    const shape = options.crownShape;
    const widthFactor = shape === 'columnar' ? 0.72 : shape === 'spreading' ? 1.25 : 1;
    const frondLenBase = height * (isCoconut ? 0.42 : 0.36) * parameters.crownWidth * options.branchSpread * widthFactor;
    const frondWidBase = frondLenBase * (isCoconut ? 0.35 : 0.38) * options.leafScale;

    const tiers = [
      // Lower mature drooping fronds
      {
        count: Math.max(4, Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 4) * (0.72 + 0.36 * parameters.density * options.leafDensity))),
        lift: isCoconut ? 0.34 : 0.44,
        droop: isCoconut ? 0.86 : 0.68,
        lenScale: 1.04,
        yOffset: -trunkTopRadius * 0.15,
        shade: 0.82,
      },
      // Mid sweeping main canopy fronds
      {
        count: Math.max(4, Math.round((lod === 0 ? 8 : lod === 1 ? 6 : 4) * (0.72 + 0.36 * parameters.density * options.leafDensity))),
        lift: isCoconut ? 0.64 : 0.74,
        droop: isCoconut ? 0.76 : 0.60,
        lenScale: 0.98,
        yOffset: trunkTopRadius * 0.18,
        shade: 0.94,
      },
      // Upper young upright central fronds
      {
        count: Math.max(3, Math.round((lod === 0 ? 5 : lod === 1 ? 4 : 3) * (0.75 + 0.3 * parameters.density * options.leafDensity))),
        lift: isCoconut ? 1.06 : 1.14,
        droop: isCoconut ? 0.56 : 0.44,
        lenScale: 0.74,
        yOffset: trunkTopRadius * 0.42,
        shade: 1.04,
      },
    ] as const;

    tiers.forEach((tier, tierIdx) => {
      const tierPhase = phase + tierIdx * 0.68;
      for (let i = 0; i < tier.count; i++) {
        if (parameters.health === 'dry' && frondRng() < 0.22) continue;
        const azimuth = tierPhase + (i * TAU) / tier.count + (frondRng() - 0.5) * 0.28;
        const asym = 1 + options.asymmetry * 0.18 * Math.sin(azimuth - phase);
        const anchor = addVectors(crownOrigin, [
          Math.cos(azimuth) * trunkTopRadius * 0.35,
          tier.yOffset + (frondRng() - 0.5) * trunkTopRadius * 0.18,
          Math.sin(azimuth) * trunkTopRadius * 0.35,
        ]);
        const length = frondLenBase * tier.lenScale * asym * (0.88 + frondRng() * 0.24);
        const width = frondWidBase * (0.86 + frondRng() * 0.24);
        const lift = tier.lift + (frondRng() - 0.5) * 0.18;
        const droop = tier.droop * (0.86 + frondRng() * 0.28);
        const roll = (frondRng() - 0.5) * 0.26;
        const shade = clamp(tier.shade + (frondRng() - 0.5) * 0.10, 0.72, 1.06);
        appendPalmFrond(foliage, anchor, azimuth, length, width, lift, droop, roll, shade, lod);
      }
    });
  }

  const meshes = [bark, foliage, pedicels].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes);
  return {
    meshes,
    flowerStats: { flowerCount: 0, clusterCount: 0, corollaCount: 0, bakedClusters: 0 },
    flowerAnchors: [],
    flowerFocus: undefined,
  };
}
