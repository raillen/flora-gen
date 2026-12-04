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
  TAU,
  addVectors,
  clamp,
  crossProduct,
  mixVectors,
  normalizeVector,
  polarPoint,
  scaleVector,
  srgbHexToLinear,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { vegetationDefaults, woodDefaultsV7 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { appendOrganicWood } from './wood-v7';

export type BonsaiMesh = PlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>;

export interface BonsaiBuildResult {
  meshes: BonsaiMesh[];
  flowerStats: { flowerCount: number; clusterCount: number; corollaCount: number; bakedClusters: number };
  flowerAnchors: never[];
  flowerFocus: undefined;
}

const POT_WALL_DARK = srgbHexToLinear('#1d3a50');
const POT_WALL_MID = srgbHexToLinear('#2d5978');
const POT_RIM_LIGHT = srgbHexToLinear('#5388ab');
const POT_FOOT_COLOR = srgbHexToLinear('#162e40');
const SOIL_DARK = srgbHexToLinear('#32261c');
const MOSS_GREEN = srgbHexToLinear('#4e6a2e');

/** Rounded-rectangle perimeter point for an authentic rectangular glazed ceramic bonsai tray pot. */
function roundedRectPoint(angle: number, halfW: number, halfD: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = 0.32;
  const x = Math.sign(c) * Math.pow(Math.abs(c), power) * halfW;
  const z = Math.sign(s) * Math.pow(Math.abs(s), power) * halfD;
  return [x, z];
}

/** Appends a glazed rectangular-rounded ceramic bonsai tray pot with 4 corner feet and mossy soil bed. */
export function appendBonsaiPot(
  mesh: PlantMeshBuffers<string>,
  height: number,
  lod: 0 | 1 | 2,
): { soilTopY: number; halfW: number; halfD: number } {
  const footH = height * 0.026;
  const potH = height * 0.145;
  const totalPotY = footH + potH;
  const halfW = height * 0.37;
  const halfD = height * 0.26;
  const segs = lod === 0 ? 32 : lod === 1 ? 20 : 12;

  // Profile rings: [y, scale, color] from base underside -> flared wall -> rim lip -> inner recess
  const profile: readonly [number, number, Vector3Tuple][] = [
    [footH, 0.80, POT_FOOT_COLOR],
    [footH + potH * 0.06, 0.84, POT_WALL_DARK],
    [footH + potH * 0.45, 0.93, POT_WALL_MID],
    [footH + potH * 0.82, 0.99, POT_WALL_MID],
    [footH + potH * 0.88, 1.05, POT_RIM_LIGHT],
    [totalPotY, 1.04, POT_RIM_LIGHT],
    [totalPotY, 0.91, POT_WALL_MID],
    [footH + potH * 0.78, 0.88, POT_WALL_DARK],
  ];

  const wallStart = mesh.positions.length / 3;
  for (let r = 0; r < profile.length; r++) {
    const [y, scale, color] = profile[r]!;
    for (let s = 0; s <= segs; s++) {
      const a = (TAU * (s % segs)) / segs;
      const [px, pz] = roundedRectPoint(a, halfW * scale, halfD * scale);
      const isInner = r >= 6;
      const isTopRim = r === 5 || r === 6;
      const radialLen = Math.max(1e-5, Math.hypot(px, pz));
      const nx = isTopRim ? 0 : (px / radialLen) * (isInner ? -1 : 1);
      const nz = isTopRim ? 0 : (pz / radialLen) * (isInner ? -1 : 1);
      const ny = isTopRim ? 1 : r === 0 ? -0.7 : 0.14;
      const normal = normalizeVector([nx, ny, nz], 1e-9);
      appendMeshVertex(mesh, [px, y, pz], normal, s / segs, r / (profile.length - 1), color, 0);
    }
  }
  appendQuadGridIndices(mesh, wallStart, profile.length - 1, segs);

  // Close pot bottom face cleanly
  const botCenter = appendMeshVertex(mesh, [0, footH, 0], [0, -1, 0], 0.5, 0.5, POT_FOOT_COLOR, 0);
  for (let s = 0; s < segs; s++) {
    mesh.indices.push(botCenter, wallStart + s + 1, wallStart + s);
  }

  // 4 carved ceramic corner feet resting cleanly at y = 0
  const footCorners: readonly [number, number][] = [
    [-halfW * 0.64, -halfD * 0.58],
    [halfW * 0.64, -halfD * 0.58],
    [halfW * 0.64, halfD * 0.58],
    [-halfW * 0.64, halfD * 0.58],
  ];
  const footR = height * 0.036;
  const footSegs = lod === 2 ? 4 : 6;
  for (const [fx, fz] of footCorners) {
    const fStart = mesh.positions.length / 3;
    for (let row = 0; row <= 1; row++) {
      const fy = row === 0 ? 0 : footH + potH * 0.04;
      const fr = row === 0 ? footR * 0.85 : footR * 1.08;
      for (let s = 0; s <= footSegs; s++) {
        const a = (TAU * (s % footSegs)) / footSegs;
        appendMeshVertex(
          mesh,
          [fx + Math.cos(a) * fr, fy, fz + Math.sin(a) * fr],
          [Math.cos(a), 0, Math.sin(a)],
          s / footSegs,
          row,
          POT_FOOT_COLOR,
          0,
        );
      }
    }
    appendQuadGridIndices(mesh, fStart, 1, footSegs);
  }

  // Gently domed mossy soil bed seated inside the pot rim
  const soilRimY = footH + potH * 0.82;
  const soilCrownY = totalPotY + height * 0.022;
  const soilRings = lod === 0 ? 4 : 2;
  const soilStart = mesh.positions.length / 3;
  for (let r = 0; r <= soilRings; r++) {
    const frac = r / soilRings; // 0 = center peak, 1 = inner rim
    const y = soilCrownY - (soilCrownY - soilRimY) * Math.pow(frac, 1.55);
    const moundRad = 0.88 * frac;
    for (let s = 0; s <= segs; s++) {
      const a = (TAU * (s % segs)) / segs;
      const [px, pz] = roundedRectPoint(a, halfW * moundRad, halfD * moundRad);
      const mossMix = clamp(0.68 - 0.36 * frac + 0.18 * Math.sin(a * 3 + frac * 5), 0.15, 0.92);
      const color = mixVectors(SOIL_DARK, MOSS_GREEN, mossMix);
      const normal = normalizeVector([px * 0.55, 1, pz * 0.55], 1e-9);
      appendMeshVertex(mesh, [px, y, pz], normal, 0.5 + 0.5 * Math.cos(a) * frac, 0.5 + 0.5 * Math.sin(a) * frac, color, 0);
    }
  }
  appendQuadGridIndices(mesh, soilStart, soilRings, segs);

  return { soilTopY: soilCrownY - height * 0.008, halfW: halfW * 0.84, halfD: halfD * 0.84 };
}

/** Curved horizontal leaf spray card for manicured bonsai cloud pads ("niwaki"). */
function appendBonsaiLeafCard(
  mesh: BonsaiMesh,
  base: Vector3Tuple,
  direction: Vector3Tuple,
  width: number,
  length: number,
  roll: number,
  tile: number,
  padCenter: Vector3Tuple,
  shade: number,
  windBase: number,
  subdivisions: number,
): void {
  const forward = normalizeVector(direction, 1e-10);
  const side = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]), 1e-10);
  const up = normalizeVector(crossProduct(side, forward), 1e-10);
  const axis = addVectors(scaleVector(side, Math.cos(roll)), scaleVector(up, Math.sin(roll)));
  const cardNormal = normalizeVector(crossProduct(axis, forward), 1e-10);
  const start = mesh.positions.length / 3;
  const col = tile % 2;
  const row = Math.floor(tile / 2);

  for (let i = 0; i <= subdivisions; i++) {
    for (let j = 0; j <= subdivisions; j++) {
      const u = j / subdivisions;
      const v = i / subdivisions;
      const arch = length * 0.14 * Math.sin(Math.PI * v) * (1 - 0.5 * Math.abs(2 * u - 1));
      const point = addVectors(
        addVectors(base, scaleVector(forward, length * v)),
        addVectors(scaleVector(axis, width * (u - 0.5)), scaleVector(cardNormal, arch)),
      );
      const outward = normalizeVector(addVectors(subtractVectors(point, padCenter), [0, length * 0.72, 0]), 1e-10);
      const normal = normalizeVector(addVectors(scaleVector(outward, 0.82), scaleVector(cardNormal, 0.18)), 1e-10);
      const localShade = clamp(shade * (0.86 + 0.20 * v), 0.56, 1.06);
      appendMeshVertex(
        mesh,
        point,
        normal,
        (col + 0.025 + u * 0.95) / 2,
        1 - (row + 0.975 - v * 0.95) / 2,
        [localShade, localShade, localShade],
        clamp(windBase + v * v * 0.28, 0, 1),
      );
    }
  }
  appendQuadGridIndices(mesh, start, subdivisions, subdivisions);
}

/** Layered flat-bottomed, softly domed manicured cloud pad ("niwaki") characteristic of fine bonsai. */
function appendCloudPad(
  mesh: BonsaiMesh,
  center: Vector3Tuple,
  radiusX: number,
  thickness: number,
  shade: number,
  windBase: number,
  lod: 0 | 1 | 2,
  rng: () => number,
): void {
  const subs = lod === 0 ? 2 : 1;
  const ringCount = lod === 0 ? 12 : lod === 1 ? 7 : 4;
  const phase = rng() * TAU;

  // Flat-horizontal rim skirt giving the signature pruned underside silhouette
  for (let i = 0; i < ringCount; i++) {
    const angle = phase + (i * TAU) / ringCount + (rng() - 0.5) * 0.34;
    const base = addVectors(center, polarPoint(angle, radiusX * 0.16, -thickness * 0.15));
    const cardLen = radiusX * (0.98 + rng() * 0.24);
    const elev = 0.04 + rng() * 0.22;
    appendBonsaiLeafCard(
      mesh,
      base,
      polarPoint(angle, 1, elev),
      cardLen * 0.98,
      cardLen,
      (rng() - 0.5) * 0.44,
      Math.floor(rng() * 4),
      center,
      clamp(shade * (0.88 + rng() * 0.14), 0.58, 1.05),
      windBase,
      subs,
    );
  }

  // Softly domed upper crown cushions closing the cloud pad top
  const domeCount = lod === 0 ? 8 : lod === 1 ? 5 : 2;
  for (let i = 0; i < domeCount; i++) {
    const angle = phase + 0.55 + (i * TAU) / domeCount + (rng() - 0.5) * 0.4;
    const base = addVectors(center, polarPoint(angle, radiusX * 0.14, thickness * 0.28));
    const cardLen = radiusX * (0.76 + rng() * 0.22);
    appendBonsaiLeafCard(
      mesh,
      base,
      polarPoint(angle, 0.85, 0.45 + rng() * 0.32),
      cardLen * 0.94,
      cardLen,
      (i % 2 === 0 ? 0.35 : -0.35) + (rng() - 0.5) * 0.3,
      Math.floor(rng() * 4),
      center,
      clamp(shade * 1.06, 0.64, 1.06),
      windBase + 0.06,
      subs,
    );
  }
}

export function generateBonsaiTree(recipe: TreeRecipe): BonsaiBuildResult {
  const parameters = recipe.parameters;
  const options = { ...vegetationDefaults, ...parameters };
  const wood = { ...woodDefaultsV7, ...parameters };
  const lod = recipe.lod;
  const ageScale = parameters.age === 'young' ? 0.78 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius = parameters.trunkRadius * (parameters.age === 'young' ? 0.72 : parameters.age === 'old' ? 1.24 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('bonsai-phase')() * TAU;

  const bark = createPlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>('foliage');
  const pot = createPlantMeshBuffers<'bark' | 'foliage' | 'pedicels'>('pedicels');

  // 1. Glazed rectangular ceramic bonsai pot + mossy soil bed
  const { soilTopY, halfW, halfD } = appendBonsaiPot(pot, height, lod);

  // 2. Sculptural S-curved moyogi (informal upright) bonsai trunk
  const bend = Math.max(0.18, parameters.curvature) * height * 0.34;
  const treeTopY = height * 0.86;
  const trunkSpan = treeTopY - soilTopY;
  const trunk: CubicBezierCurve = [
    [0, soilTopY - height * 0.015, 0],
    [Math.cos(phase) * bend * 0.95, soilTopY + trunkSpan * 0.34, Math.sin(phase) * bend * 0.65],
    [-Math.cos(phase) * bend * 0.78, soilTopY + trunkSpan * 0.72, -Math.sin(phase) * bend * 0.45],
    [Math.cos(phase) * bend * 0.22, treeTopY, Math.sin(phase) * bend * 0.16],
  ];

  // Keep trunk base strictly narrower than the ceramic pot interior so wood never pierces the glazed rim
  const safeBaseRadius = Math.min(radius * 0.84, Math.min(halfW, halfD) * 0.36);
  appendOrganicWood(
    bark,
    trunk,
    safeBaseRadius,
    safeBaseRadius * 0.18,
    lod === 0 ? 28 : lod === 1 ? 16 : 9,
    lod === 0 ? 22 : lod === 1 ? 12 : 8,
    {
      phase,
      twist: wood.woodTwist * 0.85,
      barkScale: wood.barkScale * 1.1,
      flare: 0.18,
      rootExposure: 0.06,
      rootCount: 4,
    },
  );

  // 3. Exposed radial nebari surface roots clutching the mossy soil mound strictly inside the ceramic tray
  const nebariCount = lod === 2 ? 4 : 6;
  for (let i = 0; i < nebariCount; i++) {
    const rng = random(`bonsai-nebari-${i}`);
    const a = phase + (i * TAU) / nebariCount + (rng() - 0.5) * 0.35;
    // Directional inner-elliptical budget matching the rectangular tray aspect ratio
    const dirBudget = 1 / Math.hypot(Math.cos(a) / (halfW * 0.72), Math.sin(a) / (halfD * 0.72));
    const reach = Math.min(dirBudget, safeBaseRadius * (1.75 + 0.85 * parameters.rootExposure) * (0.85 + rng() * 0.25));
    const rootCurve: CubicBezierCurve = [
      [0, soilTopY + safeBaseRadius * 0.24, 0],
      polarPoint(a - 0.12, reach * 0.44, soilTopY + safeBaseRadius * 0.16),
      polarPoint(a + 0.10, reach * 0.78, soilTopY + safeBaseRadius * 0.03),
      polarPoint(a, reach, soilTopY - height * 0.018),
    ];
    appendOrganicWood(
      bark,
      rootCurve,
      safeBaseRadius * 0.28,
      safeBaseRadius * 0.06,
      lod === 0 ? 8 : 4,
      lod === 0 ? 8 : 5,
      { phase: a, twist: 0.30, barkScale: wood.barkScale, flare: 0.12, rootExposure: 0, rootCount: 0 },
    );
  }

  // 4. Sculpted alternating horizontal limbs + manicured niwaki cloud pads
  const stage = parameters.bloomStage ?? 'foliage';
  const hasLeaves = parameters.health !== 'dead' && stage !== 'bare' && options.leafDensity > 0.01;
  const spreadScale = parameters.crownWidth * options.branchSpread;
  const leafScale = options.leafScale * (lod === 2 ? 1.2 : 1);

  const limbSpecs: readonly { t: number; angleOff: number; reach: number; lift: number; padScale: number }[] = [
    { t: 0.40, angleOff: 0.12, reach: 0.38, lift: 0.05, padScale: 1.08 },
    { t: 0.54, angleOff: Math.PI - 0.25, reach: 0.34, lift: 0.07, padScale: 0.98 },
    { t: 0.67, angleOff: Math.PI * 0.55, reach: 0.28, lift: 0.08, padScale: 0.90 },
    { t: 0.78, angleOff: -Math.PI * 0.42, reach: 0.27, lift: 0.09, padScale: 0.86 },
    { t: 0.88, angleOff: 0.35, reach: 0.21, lift: 0.09, padScale: 0.80 },
  ];

  const activeLimbs = Math.max(3, Math.min(limbSpecs.length, Math.round(3 + parameters.density * 2.4)));
  for (let i = 0; i < activeLimbs; i++) {
    const spec = limbSpecs[i]!;
    const rng = random(`bonsai-limb-${i}`);
    const start = sampleCubicBezier(trunk, spec.t);
    const angle = phase + spec.angleOff + (rng() - 0.5) * 0.34;
    const reach = height * spec.reach * spreadScale * (0.90 + rng() * 0.20);
    const lift = height * spec.lift * (0.85 + rng() * 0.30);
    const end = addVectors(start, polarPoint(angle, reach, lift));
    const limbCurve: CubicBezierCurve = [
      start,
      addVectors(start, polarPoint(angle - 0.22, reach * 0.36, -height * 0.018)),
      addVectors(start, polarPoint(angle + 0.16, reach * 0.76, lift * 0.75)),
      end,
    ];
    const bRad = Math.max(0.012, radius * (0.44 - 0.22 * spec.t));
    appendOrganicWood(
      bark,
      limbCurve,
      bRad,
      bRad * 0.18,
      lod === 0 ? 10 : lod === 1 ? 6 : 4,
      lod === 0 ? 10 : 6,
      { phase: angle, twist: 0.35, barkScale: wood.barkScale, flare: 0.24, rootExposure: 0, rootCount: 0 },
    );

    if (hasLeaves && (parameters.health !== 'dry' || rng() > 0.24) && rng() < options.leafDensity * 1.25) {
      const padR = height * 0.155 * spec.padScale * spreadScale * leafScale;
      appendCloudPad(
        foliage,
        addVectors(end, [0, padR * 0.14, 0]),
        padR,
        padR * 0.42,
        clamp(0.76 + 0.22 * spec.t, 0.68, 1.04),
        clamp(0.25 + spec.t * 0.5, 0, 0.9),
        lod,
        rng,
      );
    }

    // Secondary horizontal fork carrying a smaller accent cloud pad
    if (lod !== 2 && i < 3) {
      const srng = random(`bonsai-sub-${i}`);
      const subStart = sampleCubicBezier(limbCurve, 0.54);
      const subAngle = angle + (i % 2 === 0 ? 0.72 : -0.72);
      const subReach = reach * 0.52;
      const subEnd = addVectors(subStart, polarPoint(subAngle, subReach, lift * 0.55));
      appendOrganicWood(
        bark,
        [
          subStart,
          addVectors(subStart, polarPoint(subAngle, subReach * 0.45, lift * 0.15)),
          addVectors(subStart, polarPoint(subAngle, subReach * 0.80, lift * 0.42)),
          subEnd,
        ],
        bRad * 0.46,
        bRad * 0.12,
        lod === 0 ? 6 : 3,
        6,
        { phase: subAngle, twist: 0.25, barkScale: wood.barkScale, flare: 0.14, rootExposure: 0, rootCount: 0 },
      );
      if (hasLeaves && srng() < options.leafDensity * 1.15) {
        const subPadR = height * 0.115 * spec.padScale * spreadScale * leafScale;
        appendCloudPad(
          foliage,
          addVectors(subEnd, [0, subPadR * 0.14, 0]),
          subPadR,
          subPadR * 0.40,
          clamp(0.74 + 0.20 * spec.t, 0.66, 1.02),
          clamp(0.22 + spec.t * 0.45, 0, 0.88),
          lod,
          srng,
        );
      }
    }
  }

  // 5. Lush crowning apical cloud pad completing the triangular bonsai composition
  if (hasLeaves) {
    const capRng = random('bonsai-apex-pad');
    const apex = sampleCubicBezier(trunk, 1);
    const capR = height * 0.185 * spreadScale * leafScale;
    appendCloudPad(
      foliage,
      addVectors(apex, [0, capR * 0.18, 0]),
      capR,
      capR * 0.46,
      1.02,
      0.75,
      lod,
      capRng,
    );
  }

  const meshes = [bark, foliage, pot].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes, [pot]);
  return {
    meshes,
    flowerStats: { flowerCount: 0, clusterCount: 0, corollaCount: 0, bakedClusters: 0 },
    flowerAnchors: [],
    flowerFocus: undefined,
  };
}
