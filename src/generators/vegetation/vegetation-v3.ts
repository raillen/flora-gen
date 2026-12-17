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
  crossProduct,
  dotProduct,
  mixVectors,
  normalizeVector,
  polarPoint,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import type { Vector3Tuple } from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import type { TreeRecipe, TreeSpecies } from '../../model/assets/tree';

export type VegetationMesh = PlantMeshBuffers<'bark' | 'foliage'>;

export interface VegetationSpeciesProfile {
  spread: number;
  rise: number;
  start: number;
  end: number;
  drop: number;
  leaf: number;
}

export const vegetationSpeciesProfiles: Record<TreeSpecies, VegetationSpeciesProfile> = {
  oak: { spread: 0.31, rise: 0.19, start: 0.32, end: 0.81, drop: 0.015, leaf: 1.0 },
  willow: { spread: 0.39, rise: 0.14, start: 0.35, end: 0.76, drop: 0.28, leaf: 0.84 },
  maple: { spread: 0.30, rise: 0.21, start: 0.36, end: 0.85, drop: 0.025, leaf: 1.03 },
  birch: { spread: 0.20, rise: 0.24, start: 0.36, end: 0.91, drop: 0.06, leaf: 0.78 },
  ginkgo: { spread: 0.26, rise: 0.24, start: 0.34, end: 0.88, drop: 0.01, leaf: 0.96 },
  aspen: { spread: 0.17, rise: 0.26, start: 0.46, end: 0.94, drop: 0.04, leaf: 0.76 },
  pine: { spread: 0.28, rise: 0.12, start: 0.44, end: 0.92, drop: 0.02, leaf: 0.86 },
  spruce: { spread: 0.24, rise: 0.09, start: 0.18, end: 0.95, drop: 0.09, leaf: 0.82 },
  cypress: { spread: 0.12, rise: 0.28, start: 0.18, end: 0.95, drop: 0.0, leaf: 0.76 },
  araucaria: { spread: 0.34, rise: 0.14, start: 0.60, end: 0.96, drop: 0.0, leaf: 0.80 },
  palm: { spread: 0.30, rise: 0.12, start: 0.78, end: 0.96, drop: 0.16, leaf: 0.92 },
  coconut: { spread: 0.34, rise: 0.10, start: 0.78, end: 0.96, drop: 0.22, leaf: 0.96 },
  sequoia: { spread: 0.24, rise: 0.10, start: 0.40, end: 0.95, drop: 0.06, leaf: 0.86 },
  cedar: { spread: 0.42, rise: 0.08, start: 0.34, end: 0.94, drop: 0.01, leaf: 0.84 },
  baobab: { spread: 0.38, rise: 0.15, start: 0.68, end: 0.94, drop: 0.01, leaf: 0.74 },
  banyan: { spread: 0.46, rise: 0.14, start: 0.34, end: 0.80, drop: 0.03, leaf: 1.04 },
  eucalyptus: { spread: 0.26, rise: 0.24, start: 0.44, end: 0.92, drop: 0.16, leaf: 0.80 },
  jatoba: { spread: 0.38, rise: 0.18, start: 0.42, end: 0.84, drop: 0.015, leaf: 1.04 },
  bonsai: { spread: 0.40, rise: 0.10, start: 0.36, end: 0.84, drop: 0.02, leaf: 0.78 },
  olive: { spread: 0.38, rise: 0.16, start: 0.30, end: 0.78, drop: 0.02, leaf: 0.86 },
  mangrove: { spread: 0.42, rise: 0.15, start: 0.42, end: 0.84, drop: 0.03, leaf: 0.98 },
  'dragon-tree': { spread: 0.38, rise: 0.18, start: 0.44, end: 0.84, drop: 0.0, leaf: 0.86 },
  apple: { spread: 0.33, rise: 0.18, start: 0.34, end: 0.82, drop: 0.02, leaf: 0.94 },
  orange: { spread: 0.28, rise: 0.19, start: 0.30, end: 0.84, drop: 0.015, leaf: 0.98 },
  lemon: { spread: 0.29, rise: 0.18, start: 0.30, end: 0.84, drop: 0.025, leaf: 0.90 },
  mango: { spread: 0.38, rise: 0.17, start: 0.38, end: 0.84, drop: 0.035, leaf: 1.06 },
  jabuticaba: { spread: 0.30, rise: 0.20, start: 0.34, end: 0.84, drop: 0.02, leaf: 0.88 },
  peach: { spread: 0.34, rise: 0.19, start: 0.34, end: 0.82, drop: 0.04, leaf: 0.90 },
  'japanese-maple': { spread: 0.40, rise: 0.16, start: 0.24, end: 0.80, drop: 0.12, leaf: 0.92 },
  teak: { spread: 0.32, rise: 0.22, start: 0.40, end: 0.88, drop: 0.015, leaf: 1.12 },
  'tea-tree': { spread: 0.34, rise: 0.18, start: 0.26, end: 0.82, drop: 0.06, leaf: 0.78 },
  beech: { spread: 0.36, rise: 0.20, start: 0.28, end: 0.84, drop: 0.02, leaf: 0.96 },
  poplar: { spread: 0.15, rise: 0.28, start: 0.18, end: 0.94, drop: 0.01, leaf: 0.84 },
  larch: { spread: 0.26, rise: 0.10, start: 0.20, end: 0.94, drop: 0.08, leaf: 0.82 },
  'scots-pine': { spread: 0.32, rise: 0.15, start: 0.52, end: 0.94, drop: 0.02, leaf: 0.88 },
  'date-palm': { spread: 0.32, rise: 0.11, start: 0.76, end: 0.96, drop: 0.20, leaf: 0.94 },
  buriti: { spread: 0.32, rise: 0.12, start: 0.78, end: 0.96, drop: 0.14, leaf: 0.96 },
  carnauba: { spread: 0.28, rise: 0.13, start: 0.78, end: 0.96, drop: 0.12, leaf: 0.90 },
  'giant-bamboo': { spread: 0.24, rise: 0.22, start: 0.42, end: 0.96, drop: 0.06, leaf: 0.80 },
  'umbrella-acacia': { spread: 0.48, rise: 0.12, start: 0.48, end: 0.86, drop: 0.01, leaf: 0.88 },
  'joshua-tree': { spread: 0.34, rise: 0.18, start: 0.40, end: 0.86, drop: 0.01, leaf: 0.84 },
  banksia: { spread: 0.34, rise: 0.16, start: 0.28, end: 0.82, drop: 0.02, leaf: 0.86 },
  marula: { spread: 0.38, rise: 0.18, start: 0.34, end: 0.84, drop: 0.02, leaf: 0.94 },
  kapok: { spread: 0.44, rise: 0.16, start: 0.58, end: 0.88, drop: 0.015, leaf: 1.04 },
  'brazil-nut-tree': { spread: 0.36, rise: 0.18, start: 0.56, end: 0.88, drop: 0.015, leaf: 1.06 },
  'rubber-tree': { spread: 0.34, rise: 0.18, start: 0.44, end: 0.86, drop: 0.03, leaf: 0.98 },
  brazilwood: { spread: 0.36, rise: 0.18, start: 0.34, end: 0.84, drop: 0.02, leaf: 0.94 },
  'pau-ferro': { spread: 0.36, rise: 0.18, start: 0.34, end: 0.84, drop: 0.025, leaf: 0.92 },
  cecropia: { spread: 0.34, rise: 0.16, start: 0.58, end: 0.92, drop: 0.02, leaf: 1.08 },
  'dead-snag': { spread: 0.26, rise: 0.20, start: 0.32, end: 0.84, drop: 0.01, leaf: 0.60 },
  'charred-ashwood': { spread: 0.24, rise: 0.22, start: 0.30, end: 0.82, drop: 0.01, leaf: 0.60 },
  'swamp-hollow': { spread: 0.40, rise: 0.16, start: 0.46, end: 0.84, drop: 0.04, leaf: 0.94 },
  'durian-tree': { spread: 0.33, rise: 0.18, start: 0.38, end: 0.84, drop: 0.02, leaf: 0.96 },
  'lychee-tree': { spread: 0.36, rise: 0.18, start: 0.28, end: 0.84, drop: 0.03, leaf: 0.98 },
  'breadfruit-tree': { spread: 0.35, rise: 0.18, start: 0.34, end: 0.84, drop: 0.02, leaf: 1.12 },
  'fig-tree': { spread: 0.38, rise: 0.16, start: 0.26, end: 0.80, drop: 0.03, leaf: 1.02 },
  'pear-tree': { spread: 0.26, rise: 0.22, start: 0.28, end: 0.86, drop: 0.015, leaf: 0.90 },
  'plum-tree': { spread: 0.31, rise: 0.19, start: 0.28, end: 0.84, drop: 0.025, leaf: 0.88 },
  'walnut-tree': { spread: 0.38, rise: 0.18, start: 0.32, end: 0.84, drop: 0.025, leaf: 1.02 },
  'cocoa-tree': { spread: 0.33, rise: 0.17, start: 0.30, end: 0.82, drop: 0.03, leaf: 1.04 },
  'cupuacu-tree': { spread: 0.34, rise: 0.17, start: 0.32, end: 0.84, drop: 0.035, leaf: 1.08 },
  'acai-tree': { spread: 0.28, rise: 0.12, start: 0.78, end: 0.96, drop: 0.18, leaf: 0.90 },
  'pequi-tree': { spread: 0.38, rise: 0.16, start: 0.30, end: 0.80, drop: 0.025, leaf: 0.98 },
  'jackfruit-tree': { spread: 0.35, rise: 0.18, start: 0.32, end: 0.84, drop: 0.02, leaf: 0.98 },
  'soursop-tree': { spread: 0.30, rise: 0.19, start: 0.28, end: 0.84, drop: 0.02, leaf: 0.94 },
  'starfruit-tree': { spread: 0.32, rise: 0.18, start: 0.26, end: 0.84, drop: 0.03, leaf: 0.88 },
  'coffee-tree': { spread: 0.26, rise: 0.16, start: 0.22, end: 0.86, drop: 0.04, leaf: 0.90 },
};

export function appendLegacyWoodTube(
  mesh: PlantMeshBuffers,
  curve: CubicBezierCurve,
  startRadius: number,
  endRadius: number,
  rings: number,
  sides: number,
  flare: number,
  phase: number,
): void {
  const startVertex = mesh.positions.length / 3;
  let frame: Vector3Tuple = [1, 0, 0];
  let traveledLength = 0;
  let previousPoint = curve[0];

  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    const center = sampleCubicBezier(curve, t);
    const tangent = normalizeVector(
      subtractVectors(sampleCubicBezier(curve, Math.min(1, t + 0.001)), sampleCubicBezier(curve, Math.max(0, t - 0.001))),
      1e-10,
    );
    traveledLength += Math.hypot(...subtractVectors(center, previousPoint));
    previousPoint = center;

    frame = subtractVectors(frame, scaleVector(tangent, dotProduct(frame, tangent)));
    if (Math.hypot(...frame) < 0.01) {
      frame = crossProduct(tangent, Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]);
    }
    frame = normalizeVector(frame, 1e-10);
    const binormal = normalizeVector(crossProduct(tangent, frame), 1e-10);
    const radius =
      endRadius + (startRadius - endRadius) * Math.pow(1 - t, 1.16) + startRadius * flare * Math.pow(1 - t, 6);
    const tone = 0.78 + 0.22 * Math.min(1, t + 0.3);

    for (let side = 0; side <= sides; side++) {
      const angle = (TAU * side) / sides;
      const radial = addVectors(scaleVector(frame, Math.cos(angle)), scaleVector(binormal, Math.sin(angle)));
      const ridged =
        radius * (1 + 0.11 * Math.cos(angle * 5 + phase) * (0.45 + 0.55 * (1 - t)) + 0.035 * Math.sin(angle * 3 + t * 7));
      appendMeshVertex(
        mesh,
        addVectors(center, scaleVector(radial, ridged)),
        radial,
        side / sides,
        traveledLength * 0.7,
        [tone, tone, tone],
        0,
      );
    }
  }

  appendQuadGridIndices(mesh, startVertex, rings, sides);

  for (const end of [0, rings]) {
    const normal = normalizeVector(
      subtractVectors(sampleCubicBezier(curve, end === 0 ? 0 : 1), sampleCubicBezier(curve, end === 0 ? 0.002 : 0.998)),
      1e-10,
    );
    const center = appendMeshVertex(mesh, sampleCubicBezier(curve, end / rings), normal, 0.5, 0.5, [0.85, 0.85, 0.85], 0);
    for (let side = 0; side < sides; side++) {
      const source = (startVertex + end * (sides + 1) + side) * 3;
      const angle = (TAU * side) / sides;
      appendMeshVertex(
        mesh,
        [mesh.positions[source]!, mesh.positions[source + 1]!, mesh.positions[source + 2]!],
        normal,
        0.5 + 0.48 * Math.cos(angle),
        0.5 + 0.48 * Math.sin(angle),
        [0.85, 0.85, 0.85],
        0,
      );
    }
    for (let side = 0; side < sides; side++) {
      const a = center + 1 + side;
      const b = center + 1 + ((side + 1) % sides);
      if (end === 0) mesh.indices.push(center, b, a);
      else mesh.indices.push(center, a, b);
    }
  }
}

export function appendFoliageCard(
  mesh: PlantMeshBuffers,
  base: Vector3Tuple,
  direction: Vector3Tuple,
  width: number,
  length: number,
  roll: number,
  tile: number,
  canopyCenter: Vector3Tuple,
  tint: number,
): void {
  const forward = normalizeVector(direction, 1e-10);
  const side = normalizeVector(crossProduct(forward, Math.abs(forward[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]), 1e-10);
  const up = normalizeVector(crossProduct(side, forward), 1e-10);
  const axis = addVectors(scaleVector(side, Math.cos(roll)), scaleVector(up, Math.sin(roll)));
  const normal = normalizeVector(crossProduct(axis, forward), 1e-10);
  const start = mesh.positions.length / 3;
  const column = tile % 2;
  const row = Math.floor(tile / 2);

  // Two-by-two gracefully arched 3D shoot card with transverse V-cupping; lower midpoint stays anchored to twig.
  for (let i = 0; i <= 2; i++) {
    for (let j = 0; j <= 2; j++) {
      const u = j / 2;
      const v = i / 2;
      // Longitudinal arch lifts mid-shoot and softly droops the tip under gravity
      const longArch = length * (0.14 * Math.sin(Math.PI * v) - 0.08 * v * v);
      // Transverse V-cupping turns flat plates into volumetric shoots visible from grazing angles
      const crossCup = width * 0.09 * (1 - Math.abs(2 * u - 1)) * (0.4 + 0.6 * Math.sin(Math.PI * v));
      const spreadScale = 0.78 + 0.26 * Math.sin(Math.PI * v);
      const point = addVectors(
        addVectors(base, scaleVector(forward, length * v)),
        addVectors(
          scaleVector(axis, width * (u - 0.5) * spreadScale),
          scaleVector(normal, longArch + crossCup),
        ),
      );
      const outward = normalizeVector(addVectors(subtractVectors(point, canopyCenter), [0, length * 0.75, 0]), 1e-10);
      const editedNormal = normalizeVector(addVectors(scaleVector(outward, 0.80), scaleVector(normal, 0.20)), 1e-10);
      // Subtle root-to-tip botanical self-shading along the shoot
      const localTint = Math.min(1.04, tint * (0.90 + 0.14 * v));
      appendMeshVertex(
        mesh,
        point,
        editedNormal,
        (column + 0.028 + u * 0.944) / 2,
        1 - (row + 0.972 - v * 0.944) / 2,
        [localTint, localTint, localTint],
        v * v,
      );
    }
  }
  appendQuadGridIndices(mesh, start, 2, 2);
}

export function generateVegetationV3(recipe: TreeRecipe): VegetationMesh[] {
  const parameters = recipe.parameters;
  const profile = vegetationSpeciesProfiles[parameters.species];
  const lod = recipe.lod;
  const isShrub = parameters.form === 'shrub';
  const ageScale = parameters.age === 'young' ? 0.67 : parameters.age === 'old' ? 1.12 : 1;
  const height = parameters.height * ageScale;
  const radius =
    parameters.trunkRadius * (parameters.age === 'young' ? 0.62 : parameters.age === 'old' ? 1.2 : 1) * (isShrub ? 0.49 : 1);
  const random = (id: string) => createAssetRandom(deriveAssetSeed(recipe.seed, id));
  const phase = random('v3-trunk')() * TAU;
  const lean = parameters.curvature * height * 0.18;
  const trunk: CubicBezierCurve = [
    [0, 0, 0],
    polarPoint(phase + 0.8, lean * 0.30, height * 0.29),
    polarPoint(phase - 0.7, lean * 0.76, height * 0.72),
    polarPoint(phase, lean, height),
  ];

  const bark = createPlantMeshBuffers<'bark' | 'foliage'>('bark');
  const foliage = createPlantMeshBuffers<'bark' | 'foliage'>('foliage');
  const hasLeaves = parameters.season !== 'winter' && parameters.health !== 'dead';
  const branchCount = isShrub ? 8 + Math.round(parameters.density * 4) : 8 + Math.round(parameters.density * 6);
  const canopyCenter: Vector3Tuple = [0, height * (isShrub ? 0.52 : 0.72), 0];

  if (!isShrub) {
    appendLegacyWoodTube(
      bark,
      trunk,
      radius,
      radius * 0.045,
      lod === 0 ? 20 : lod === 1 ? 11 : 6,
      lod === 0 ? 14 : lod === 1 ? 9 : 6,
      0.25 + parameters.rootExposure * 0.32,
      phase,
    );
  }
  if (!isShrub && parameters.rootExposure > 0 && lod !== 2) {
    for (let i = 0; i < 6; i++) {
      const angle = phase + (i * TAU) / 6;
      const rootRandom = random(`root-${i}`);
      const rootLength = radius * (2.1 + 2.9 * parameters.rootExposure) * (0.8 + rootRandom() * 0.4);
      const start: Vector3Tuple = [0, radius * 0.68, 0];
      const end = polarPoint(angle, rootLength, radius * 0.015);
      appendLegacyWoodTube(
        bark,
        [start, polarPoint(angle, radius * 0.65, radius * 0.49), polarPoint(angle, rootLength * 0.65, radius * 0.08), end],
        radius * 0.31,
        radius * 0.025,
        lod === 0 ? 6 : 3,
        lod === 0 ? 9 : 6,
        0.15,
        angle,
      );
    }
  }

  function addSpray(base: Vector3Tuple, angle: number, sprayRadius: number, id: string, inner = false): void {
    if (!hasLeaves) return;
    const rng = random(id);
    if (parameters.health === 'dry' && rng() < 0.31) return;
    const cardCount = lod === 0 ? 3 : lod === 1 ? 2 : 1;
    const isHanging = parameters.species === 'willow' && !isShrub;
    const rawLength = sprayRadius * (0.85 + rng() * 0.32) * (isHanging ? 1.6 : 1);
    const length = isHanging ? Math.min(rawLength, Math.max(0.12, base[1] * 0.84)) : rawLength;
    for (let j = 0; j < cardCount; j++) {
      const cardAngle = angle + (j - (cardCount - 1) / 2) * 1.02 + (rng() - 0.5) * 0.48;
      const tilt = isHanging
        ? inner
          ? -0.32 - rng() * 0.45
          : -0.77 - rng() * 0.48
        : isShrub
          ? 0.03 + rng() * 0.48
          : 0.17 + rng() * 0.65;
      const direction = polarPoint(cardAngle, 1, tilt);
      const tint = Math.min(1, (inner ? 0.66 : 0.79) + rng() * 0.21);
      appendFoliageCard(
        foliage,
        base,
        direction,
        length * (isHanging ? 0.69 : 1.02),
        length,
        (j % 2 === 0 ? 0.36 : -0.56) + rng() * 0.78,
        Math.floor(rng() * 4),
        canopyCenter,
        tint,
      );
    }
  }

  for (let i = 0; i < branchCount; i++) {
    const rng = random(`v3-limb-${i}`);
    const t = profile.start + ((profile.end - profile.start) * i) / (branchCount - 1);
    const angle = phase + i * GOLDEN_ANGLE + (rng() - 0.5) * 0.65;
    const start = isShrub ? polarPoint(angle, radius * 0.21, radius * 0.11) : sampleCubicBezier(trunk, t);
    const extent =
      height
      * (isShrub ? 0.52 : profile.spread)
      * parameters.crownWidth
      * (isShrub ? 1.07 - (0.43 * i) / (branchCount - 1) + rng() * 0.22 : 1.25 - 0.57 * t)
      * (0.84 + rng() * 0.33);
    const rise = height * (isShrub ? 0.24 + (0.52 * i) / (branchCount - 1) : profile.rise) * (0.75 + rng() * 0.42);
    const drop = isShrub ? 0 : profile.drop * height;
    const end = addVectors(start, polarPoint(angle, extent, rise - drop * 0.25));
    const limb: CubicBezierCurve = [
      start,
      addVectors(start, polarPoint(angle - 0.17, extent * 0.19, rise * 0.64)),
      addVectors(start, polarPoint(angle + 0.11, extent * 0.67, rise + drop * 0.12)),
      end,
    ];
    const branchRadius = radius * (isShrub ? 0.63 : 0.47 - 0.25 * t);
    appendLegacyWoodTube(bark, limb, branchRadius, branchRadius * 0.09, lod === 0 ? 11 : lod === 1 ? 6 : 3, lod === 0 ? 10 : lod === 1 ? 7 : 5, 0.19, angle);

    const leafSize = height * (isShrub ? 0.44 : 0.25) * profile.leaf * parameters.crownWidth * (lod === 2 ? 1.2 : 1);
    addSpray(end, angle, leafSize, `end-${i}`);

    const secondaryCount = lod === 0 ? 4 : lod === 1 ? 3 : 2;
    for (let j = 0; j < secondaryCount; j++) {
      const secondaryRandom = random(`v3-twig-${i}-${j}`);
      const fraction = 0.31 + (0.59 * j) / (secondaryCount - 1);
      const twigStart = sampleCubicBezier(limb, fraction);
      const twigAngle = angle + (j % 2 === 0 ? -1 : 1) * (0.54 + secondaryRandom() * 0.78);
      const twigLength = extent * (0.41 + secondaryRandom() * 0.38) * (1 - 0.23 * fraction);
      const twigRise = rise * (0.36 + secondaryRandom() * 0.2);
      const twigEnd = addVectors(twigStart, polarPoint(twigAngle, twigLength, twigRise - drop * 0.76));
      const twig: CubicBezierCurve = [
        twigStart,
        addVectors(twigStart, polarPoint(twigAngle, twigLength * 0.27, twigRise * 0.54)),
        addVectors(twigStart, polarPoint(twigAngle + 0.16, twigLength * 0.76, twigRise - drop * 0.32)),
        twigEnd,
      ];
      appendLegacyWoodTube(
        bark,
        twig,
        branchRadius * (0.45 - 0.17 * fraction),
        branchRadius * 0.025,
        lod === 0 ? 6 : lod === 1 ? 3 : 2,
        lod === 0 ? 7 : lod === 1 ? 5 : 4,
        0,
        twigAngle,
      );
      addSpray(twigEnd, twigAngle, leafSize * (0.83 + secondaryRandom() * 0.30), `spray-${i}-${j}`);

      if (lod === 0) {
        for (let k = 0; k < 2; k++) {
          const t2 = 0.48 + k * 0.31;
          const subStart = sampleCubicBezier(twig, t2);
          const subAngle = twigAngle + (k === 0 ? -0.91 : 0.91);
          const subLength = twigLength * 0.31;
          const subEnd = addVectors(subStart, polarPoint(subAngle, subLength, twigRise * 0.36 - drop * 0.3));
          appendLegacyWoodTube(
            bark,
            [subStart, mixVectors(subStart, subEnd, 0.28), mixVectors(subStart, subEnd, 0.72), subEnd],
            branchRadius * 0.12,
            branchRadius * 0.014,
            3,
            5,
            0,
            subAngle,
          );
          addSpray(subEnd, subAngle, leafSize * 0.78, `small-${i}-${j}-${k}`, true);
        }
      }
    }
  }

  if (!isShrub) {
    for (let i = 0; i < 6; i++) {
      addSpray(sampleCubicBezier(trunk, 0.82 + i * 0.034), phase + i * GOLDEN_ANGLE, height * 0.25 * parameters.crownWidth, `top-${i}`, true);
    }
  }

  const result = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(result);
  return result;
}

/** Shared spatial bend keeps woody junctions coherent; card flutter is zero at its base. */
export function deformVegetation(
  rest: ArrayLike<number>,
  weights: ArrayLike<number>,
  target: Float32Array,
  height: number,
  time: number,
  strength: number,
  direction: number,
): void {
  const dx = Math.cos(direction);
  const dz = Math.sin(direction);
  const safeHeight = Math.max(height, 0.01);
  for (let index = 0; index < rest.length; index += 3) {
    const x = rest[index]!;
    const y = rest[index + 1]!;
    const z = rest[index + 2]!;
    const fraction = Math.max(0, y / safeHeight);
    const wave = time * 1.55 + x * 0.62 + z * 0.44;
    const bend = strength * safeHeight * fraction * fraction * (0.032 + 0.036 * Math.sin(wave) + 0.013 * Math.sin(wave * 2.4));
    const flutter = strength * (weights[index / 3] ?? 0) * safeHeight * 0.011 * Math.sin(time * 6.4 + x * 3.2 + z * 2.7);
    target[index] = x + dx * bend - dz * flutter;
    target[index + 1] = y + flutter * 0.36;
    target[index + 2] = z + dz * bend + dx * flutter;
  }
}
