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
export type AnyPalmLikeSpecies = PalmSpecies | 'acai-tree';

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
  scarDensity: number,
  scarDepth: number,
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
    const scarWave = Math.sin(t * scarDensity * TAU);
    const scarRidge = scarDepth * scarWave * smoothstep01(0.06, 0.16, t);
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

/** Smooth cylindrical green crownshaft (Royal/Açaí/Tropical Palm) in the solid vertex-colored pedicels mesh. */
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

/** Smooth 3D ovoid fruit (coconut, date, or scaly buriti drupe) hanging beneath the palm crown. */
function appendPalmFruitBody(
  mesh: PalmMesh,
  center: Vector3Tuple,
  rx: number,
  ry: number,
  color: Vector3Tuple,
  lod: 0 | 1 | 2,
  scalyLobe = 3,
): void {
  const rings = lod === 0 ? 5 : lod === 1 ? 4 : 3;
  const segs = lod === 0 ? 7 : 5;
  const start = mesh.positions.length / 3;

  for (let r = 0; r <= rings; r++) {
    const theta = (Math.PI * r) / rings;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const shade = 0.72 + 0.34 * (0.5 + 0.5 * cosT);
    for (let s = 0; s <= segs; s++) {
      const phi = (TAU * (s % segs)) / segs;
      const nx = sinT * Math.cos(phi);
      const ny = cosT;
      const nz = sinT * Math.sin(phi);
      const husk = 1 + 0.045 * Math.cos(scalyLobe * phi) * sinT;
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

/** Drooping compound raceme of deep-purple açaí berries (or golden date fruits) on curved woody rachilla strands. */
function appendDroopingBerryPanicle(
  mesh: PalmMesh,
  anchor: Vector3Tuple,
  azimuth: number,
  dropLen: number,
  berryRadius: number,
  berryColors: readonly Vector3Tuple[],
  stalkColor: Vector3Tuple,
  lod: 0 | 1 | 2,
  rng: () => number,
): void {
  const strandCount = lod === 0 ? 6 : lod === 1 ? 4 : 3;
  const berriesPerStrand = lod === 0 ? 7 : lod === 1 ? 5 : 4;
  const dirX = Math.cos(azimuth);
  const dirZ = Math.sin(azimuth);

  // Main woody spathe peduncle supporting the raceme
  const pedTop = anchor;
  const pedTip: Vector3Tuple = [anchor[0] + dirX * berryRadius * 2.8, anchor[1] - dropLen * 0.22, anchor[2] + dirZ * berryRadius * 2.8];
  appendCrownshaft(mesh, pedTop, subtractVectors(pedTip, pedTop), Math.hypot(...subtractVectors(pedTip, pedTop)), berryRadius * 0.45, berryRadius * 0.34, stalkColor, 2);

  for (let s = 0; s < strandCount; s++) {
    const spreadA = azimuth + (s - (strandCount - 1) * 0.5) * 0.36;
    const strandSpread = berryRadius * (2.2 + 1.8 * rng());
    const strandDrop = dropLen * (0.72 + 0.36 * rng());
    const sx = Math.cos(spreadA);
    const sz = Math.sin(spreadA);

    for (let b = 0; b < berriesPerStrand; b++) {
      const frac = (b + 0.5) / berriesPerStrand;
      const cx = pedTip[0] + sx * strandSpread * Math.pow(frac, 0.72) + (rng() - 0.5) * berryRadius * 0.6;
      const cy = pedTip[1] - strandDrop * frac;
      const cz = pedTip[2] + sz * strandSpread * Math.pow(frac, 0.72) + (rng() - 0.5) * berryRadius * 0.6;
      const r = berryRadius * (0.86 + 0.28 * rng());
      const col = berryColors[Math.floor(rng() * berryColors.length) % berryColors.length]!;
      appendPalmFruitBody(mesh, [cx, cy, cz], r, r * 1.10, col, lod, 2);
    }
  }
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

    const widthProfile = Math.sin(Math.PI * Math.pow(clamp(v * 0.94 + 0.03), 0.72));
    const halfW = width * 0.5 * (0.22 + 0.88 * widthProfile);

    for (let j = 0; j < crossU.length; j++) {
      const u = crossU[j]!;
      const signed = (u - 0.5) * 2;
      const absS = Math.abs(signed);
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

/**
 * 3D Pleated Palmate Fan Frond (for Buriti / Carnaúba palms):
 * Long petiole rising from the crownshaft into a wide circular corrugated fan blade.
 */
function appendPalmateFanFrond(
  mesh: PalmMesh,
  anchor: Vector3Tuple,
  azimuth: number,
  petioleLength: number,
  fanRadius: number,
  liftAngle: number,
  droopStrength: number,
  roll: number,
  shade: number,
  lod: 0 | 1 | 2,
): void {
  const radialSteps = lod === 0 ? 5 : lod === 1 ? 4 : 2;
  const fanCols = lod === 0 ? 8 : lod === 1 ? 6 : 4;
  const start = mesh.positions.length / 3;

  const dirH: Vector3Tuple = [Math.cos(azimuth), 0, Math.sin(azimuth)];
  const sideBase: Vector3Tuple = [-Math.sin(azimuth), 0, Math.cos(azimuth)];
  const totalReach = petioleLength + fanRadius;

  const stemPoint = (v: number): Vector3Tuple => {
    const reach = totalReach * v;
    const archY = totalReach * (Math.sin(liftAngle) * v - droopStrength * Math.pow(v, 1.9));
    return addVectors(anchor, [dirH[0] * reach, archY, dirH[2] * reach]);
  };

  for (let i = 0; i <= radialSteps; i++) {
    const v = i / radialSteps;
    const center = stemPoint(v);
    const next = stemPoint(Math.min(1, v + 0.03));
    const prev = stemPoint(Math.max(0, v - 0.03));
    const tangent = normalizeVector(subtractVectors(next, prev), 1e-10);
    const localUp0 = normalizeVector(crossProduct(sideBase, tangent), 1e-10);
    const localSide = addVectors(scaleVector(sideBase, Math.cos(roll)), scaleVector(localUp0, Math.sin(roll)));
    const localUp = normalizeVector(crossProduct(localSide, tangent), 1e-10);

    // Narrow petiole base (v < 0.28) flaring widely into a semi-circular fan skirt (v >= 0.28)
    const fanT = smoothstep01(0.18, 0.72, v);
    const halfW = fanRadius * (0.08 + 0.96 * fanT) * (1 - 0.14 * Math.pow(Math.max(0, v - 0.78) / 0.22, 2));

    for (let j = 0; j <= fanCols; j++) {
      const u = j / fanCols;
      const signed = (u - 0.5) * 2;
      const absS = Math.abs(signed);
      // Accordion radial pleats characteristic of Buriti & Carnaúba fan palms
      const pleat = Math.cos(absS * Math.PI * 5.0) * fanRadius * 0.055 * fanT;
      const edgeDroop = -fanRadius * 0.26 * absS * absS * (0.35 + 0.65 * v);
      const pos = addVectors(
        center,
        addVectors(scaleVector(localSide, signed * halfW), scaleVector(localUp, pleat + edgeDroop)),
      );
      const normal = normalizeVector(
        addVectors(scaleVector(localUp, 0.86), scaleVector(localSide, signed * 0.34)),
        1e-10,
      );
      const vertShade = clamp(shade * (0.80 + 0.24 * v) * (1.03 - 0.08 * absS), 0.56, 1.06);
      appendMeshVertex(
        mesh,
        pos,
        normal,
        u,
        v,
        [vertShade, vertShade, vertShade],
        clamp(v * v * 0.90, 0, 1),
      );
    }
  }
  appendQuadGridIndices(mesh, start, radialSteps, fanCols);
}

export function generatePalmTree(recipe: TreeRecipe): PalmBuildResult {
  const parameters = recipe.parameters;
  const species = parameters.species as AnyPalmLikeSpecies;
  const isCoconut = species === 'coconut';
  const isDatePalm = species === 'date-palm';
  const isBuriti = species === 'buriti';
  const isCarnauba = species === 'carnauba';
  const isAcai = species === 'acai-tree';
  const isPalmate = isBuriti || isCarnauba;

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

  const leanMultiplier = isCoconut ? 0.42 : isAcai ? 0.24 : isDatePalm ? 0.14 : 0.18;
  const lean = parameters.curvature * height * leanMultiplier;
  const trunkHeight = isCoconut ? height * 0.88 : isPalmate ? height * 0.78 : height * 0.82;
  const makeTrunkCurve = (ph: number, lAmt: number, tH: number): CubicBezierCurve =>
    isCoconut
      ? [
          [0, 0, 0],
          polarPoint(ph, lAmt * 0.68, tH * 0.32),
          polarPoint(ph + 0.08, lAmt * 1.12, tH * 0.72),
          polarPoint(ph, lAmt * 0.95, tH),
        ]
      : [
          [0, 0, 0],
          polarPoint(ph, lAmt * 0.32, tH * 0.34),
          polarPoint(ph - 0.06, lAmt * 0.76, tH * 0.72),
          polarPoint(ph, lAmt, tH),
        ];

  const trunk = makeTrunkCurve(phase, lean, trunkHeight);
  const trunkTopRadius = radius * (isCoconut ? 0.46 : isDatePalm ? 0.72 : isAcai ? 0.62 : 0.58);
  const scarDensity = isCoconut ? 28 : isDatePalm ? 36 : isCarnauba ? 30 : 22;
  const scarDepth = isDatePalm ? 0.065 : isCoconut ? 0.042 : 0.026;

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
    scarDensity,
    scarDepth,
  );

  // Açaí clumps often show 1–2 graceful twin companion slender trunks rising from the same rootstock
  const trunksList: Array<{ curve: CubicBezierCurve; topR: number; crownOrigin: Vector3Tuple }> = [];
  const mainApex = sampleCubicBezier(trunk, 1);
  const mainTangent = normalizeVector(subtractVectors(mainApex, sampleCubicBezier(trunk, 0.94)), 1e-10);
  trunksList.push({ curve: trunk, topR: trunkTopRadius, crownOrigin: mainApex });

  if (isAcai && lod < 2) {
    const compCurve: CubicBezierCurve = [
      polarPoint(phase + 2.4, radius * 1.4, 0),
      polarPoint(phase + 2.4, radius * 2.2 + lean * 0.4, trunkHeight * 0.30),
      polarPoint(phase + 2.5, radius * 3.0 + lean * 0.8, trunkHeight * 0.64),
      polarPoint(phase + 2.5, radius * 3.6 + lean * 1.1, trunkHeight * 0.84),
    ];
    const compBaseR = radius * 0.76;
    const compTopR = trunkTopRadius * 0.78;
    appendRingedPalmTrunk(
      bark,
      compCurve,
      compBaseR,
      compTopR,
      lod === 0 ? 22 : 12,
      lod === 0 ? 12 : 8,
      wood.barkScale,
      parameters.rootExposure * 0.6,
      phase + 2.4,
      20,
      0.022,
    );
    trunksList.push({
      curve: compCurve,
      topR: compTopR,
      crownOrigin: sampleCubicBezier(compCurve, 1),
    });
  }

  for (let tIdx = 0; tIdx < trunksList.length; tIdx++) {
    const entry = trunksList[tIdx]!;
    const apex = entry.crownOrigin;
    const tangent = tIdx === 0
      ? mainTangent
      : normalizeVector(subtractVectors(apex, sampleCubicBezier(entry.curve, 0.92)), 1e-10);
    const localTopR = entry.topR;

    let crownOrigin: Vector3Tuple = apex;
    if (!isCoconut && !isDatePalm && !isCarnauba) {
      // Smooth green crownshaft (Royal, Buriti petiole base, Açaí green palm-heart cylinder)
      const shaftLen = height * (isAcai ? 0.14 : 0.125) * (tIdx === 0 ? 1 : 0.84);
      const shaftColor = srgbHexToLinear(parameters.health === 'dry' ? '#7b8c42' : isAcai ? '#4c8e32' : '#4a8535');
      appendCrownshaft(
        pedicels,
        addVectors(apex, scaleVector(tangent, -localTopR * 0.25)),
        tangent,
        shaftLen,
        localTopR * 1.06,
        localTopR * 0.80,
        shaftColor,
        lod,
      );
      crownOrigin = addVectors(apex, scaleVector(tangent, shaftLen * 0.86));
    } else {
      // Fibrous petiole collar for coconut, date-palm, carnauba
      const collarLen = height * 0.05;
      appendCrownshaft(
        pedicels,
        addVectors(apex, scaleVector(tangent, -localTopR * 0.12)),
        tangent,
        collarLen,
        localTopR * 1.12,
        localTopR * 0.88,
        srgbHexToLinear(isDatePalm ? '#6f5133' : '#5c4830'),
        lod,
      );
      crownOrigin = addVectors(apex, scaleVector(tangent, collarLen * 0.72));
    }
    entry.crownOrigin = crownOrigin;

    // Botanical fruits per palm species
    if (parameters.health !== 'dead' && parameters.bloomStage !== 'bare') {
      if (isCoconut && tIdx === 0) {
        const nutRng = random('coconut-fruits');
        const nutCount = lod === 0 ? 10 : lod === 1 ? 6 : 4;
        const greenNut = srgbHexToLinear('#5f8629');
        const goldenNut = srgbHexToLinear('#9a7228');
        for (let i = 0; i < nutCount; i++) {
          const a = phase + i * GOLDEN_ANGLE + (nutRng() - 0.5) * 0.28;
          const dist = localTopR * (1.35 + 0.65 * (i % 2));
          const drop = -localTopR * (0.95 + 0.75 * (i % 3));
          const nutCenter = addVectors(crownOrigin, [Math.cos(a) * dist, drop, Math.sin(a) * dist]);
          const rx = height * (0.022 + nutRng() * 0.005);
          appendPalmFruitBody(pedicels, nutCenter, rx, rx * 1.22, i % 3 === 0 ? goldenNut : greenNut, lod, 3);
        }
      } else if (isDatePalm && tIdx === 0) {
        const dateRng = random('date-clusters');
        const clusters = lod === 0 ? 6 : lod === 1 ? 4 : 3;
        const amberCols = [srgbHexToLinear('#d98816'), srgbHexToLinear('#be6612'), srgbHexToLinear('#ebaa28')] as const;
        for (let c = 0; c < clusters; c++) {
          const a = phase + (c * TAU) / clusters + (dateRng() - 0.5) * 0.24;
          const anchor = addVectors(crownOrigin, [Math.cos(a) * localTopR * 0.9, -localTopR * 0.45, Math.sin(a) * localTopR * 0.9]);
          appendDroopingBerryPanicle(
            pedicels,
            anchor,
            a,
            height * 0.11,
            height * 0.0095,
            amberCols,
            srgbHexToLinear('#c6922c'),
            lod,
            dateRng,
          );
        }
      } else if (isBuriti && tIdx === 0) {
        const buritiRng = random('buriti-fruits');
        const clusters = lod === 0 ? 4 : lod === 1 ? 3 : 2;
        const russet = srgbHexToLinear('#8d3616');
        const amber = srgbHexToLinear('#b6531a');
        for (let c = 0; c < clusters; c++) {
          const a = phase + (c * TAU) / clusters + 0.4;
          const anchor = addVectors(crownOrigin, [Math.cos(a) * localTopR * 0.95, -localTopR * 0.45, Math.sin(a) * localTopR * 0.95]);
          appendDroopingBerryPanicle(
            pedicels,
            anchor,
            a,
            height * 0.10,
            height * 0.015,
            [russet, amber],
            srgbHexToLinear('#7c582a'),
            lod,
            buritiRng,
          );
        }
      } else if (isAcai) {
        const acaiRng = random(`acai-panicles-${tIdx}`);
        const clusters = tIdx === 0 ? (lod === 0 ? 6 : lod === 1 ? 4 : 3) : lod === 0 ? 4 : 3;
        const acaiColors = [
          srgbHexToLinear('#14041f'),
          srgbHexToLinear('#27083b'),
          srgbHexToLinear('#3a0f52'),
        ] as const;
        for (let c = 0; c < clusters; c++) {
          const a = phase + (c * TAU) / clusters + (acaiRng() - 0.5) * 0.25;
          const shaftBase = addVectors(apex, scaleVector(tangent, localTopR * 0.35));
          const anchor = addVectors(shaftBase, [Math.cos(a) * localTopR * 1.05, 0, Math.sin(a) * localTopR * 1.05]);
          appendDroopingBerryPanicle(
            pedicels,
            anchor,
            a,
            height * (0.12 + 0.03 * (c % 2)),
            height * 0.0085 * (tIdx === 0 ? 1 : 0.88),
            acaiColors,
            srgbHexToLinear('#5f4722'),
            lod,
            acaiRng,
          );
        }
      }
    }
  }

  // Arching palm / fan fronds per active crown
  const stage = parameters.bloomStage ?? 'foliage';
  const hasFronds = parameters.health !== 'dead' && stage !== 'bare' && options.leafDensity > 0.01;
  if (hasFronds) {
    const shape = options.crownShape;
    const widthFactor = shape === 'columnar' ? 0.72 : shape === 'spreading' ? 1.25 : 1;

    trunksList.forEach((entry, tIdx) => {
      const frondRng = random(`palm-fronds-${tIdx}`);
      const localH = height * (tIdx === 0 ? 1 : 0.82);
      const frondLenBase =
        localH
        * (isCoconut ? 0.42 : isDatePalm ? 0.38 : isPalmate ? 0.32 : isAcai ? 0.36 : 0.36)
        * parameters.crownWidth
        * options.branchSpread
        * widthFactor;
      const frondWidBase = frondLenBase * (isCoconut ? 0.35 : isDatePalm ? 0.32 : 0.38) * options.leafScale;

      const tiers = [
        {
          count: Math.max(4, Math.round((lod === 0 ? 7 : lod === 1 ? 5 : 4) * (0.72 + 0.36 * parameters.density * options.leafDensity))),
          lift: isCoconut ? 0.34 : isPalmate ? 0.48 : 0.44,
          droop: isCoconut ? 0.86 : isPalmate ? 0.42 : isDatePalm ? 0.78 : 0.68,
          lenScale: 1.04,
          yOffset: -entry.topR * 0.15,
          shade: 0.82,
        },
        {
          count: Math.max(4, Math.round((lod === 0 ? 8 : lod === 1 ? 6 : 4) * (0.72 + 0.36 * parameters.density * options.leafDensity))),
          lift: isCoconut ? 0.64 : isPalmate ? 0.82 : 0.74,
          droop: isCoconut ? 0.76 : isPalmate ? 0.36 : 0.60,
          lenScale: 0.98,
          yOffset: entry.topR * 0.18,
          shade: 0.94,
        },
        {
          count: Math.max(3, Math.round((lod === 0 ? 5 : lod === 1 ? 4 : 3) * (0.75 + 0.3 * parameters.density * options.leafDensity))),
          lift: isCoconut ? 1.06 : 1.14,
          droop: isCoconut ? 0.56 : isPalmate ? 0.28 : 0.44,
          lenScale: 0.74,
          yOffset: entry.topR * 0.42,
          shade: 1.04,
        },
      ] as const;

      tiers.forEach((tier, tierIdx) => {
        const tierPhase = phase + tIdx * 1.1 + tierIdx * 0.68;
        for (let i = 0; i < tier.count; i++) {
          if (parameters.health === 'dry' && frondRng() < 0.22) continue;
          const azimuth = tierPhase + (i * TAU) / tier.count + (frondRng() - 0.5) * 0.28;
          const asym = 1 + options.asymmetry * 0.18 * Math.sin(azimuth - phase);
          const anchor = addVectors(entry.crownOrigin, [
            Math.cos(azimuth) * entry.topR * 0.35,
            tier.yOffset + (frondRng() - 0.5) * entry.topR * 0.18,
            Math.sin(azimuth) * entry.topR * 0.35,
          ]);
          const length = frondLenBase * tier.lenScale * asym * (0.88 + frondRng() * 0.24);
          const width = frondWidBase * (0.86 + frondRng() * 0.24);
          const lift = tier.lift + (frondRng() - 0.5) * 0.18;
          const droop = tier.droop * (0.86 + frondRng() * 0.28);
          const roll = (frondRng() - 0.5) * 0.26;
          const shade = clamp(tier.shade + (frondRng() - 0.5) * 0.10, 0.72, 1.06);
          if (isPalmate) {
            appendPalmateFanFrond(
              foliage,
              anchor,
              azimuth,
              length * 0.46,
              length * 0.64 * (isBuriti ? 1.12 : 0.92),
              lift,
              droop,
              roll,
              shade,
              lod,
            );
          } else {
            appendPalmFrond(foliage, anchor, azimuth, length, width, lift, droop, roll, shade, lod);
          }
        }
      });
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
