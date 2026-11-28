import {
  createPerpendicularFrame,
  sampleCubicBezier,
  sampleCubicBezierTangent,
} from '../../core/geometry/curve';
import {
  alignMeshesToGround,
  appendMeshVertex,
  appendQuadGridIndices,
} from '../../core/geometry/mesh';
import {
  GOLDEN_ANGLE,
  addVectors,
  crossProduct,
  mixVectors,
  normalizeVector,
  polarPoint,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { boxwoodDefaults } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import { linearColor, plantMesh } from './cartoon-geometry';
import type { PlantMesh, Vec } from './cartoon-geometry';
import { appendOrganicWood, woodRadius } from './wood-v7';
import type { WoodCurve } from './wood-v7';

export interface ShrubBranch {
  id: string;
  parentId: string | null;
  attachment: number;
  curve: WoodCurve;
  radius: number;
  tipRadius: number;
  level: number;
}

export interface ShrubLeafAnchor {
  id: string;
  branchId: string;
  attachment: number;
  position: Vec;
  direction: Vec;
  normal: Vec;
  length: number;
  width: number;
  tint: number;
}

export function createShrubBranchCurve(start: Vec, end: Vec, bend: number): WoodCurve {
  const delta = subtractVectors(end, start);
  return [
    start,
    addVectors(mixVectors(start, end, 0.33), [0, Math.hypot(...delta) * bend, 0]),
    mixVectors(start, end, 0.72),
    end,
  ];
}

/** Explicit, deterministic graph. Envelope is a growth target, never rendered. */
export function buildBoxwoodSkeleton(recipe: ShrubRecipe) {
  const parameters = recipe.parameters;
  const options = recipe.boxwood ?? boxwoodDefaults;
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, 'boxwood-layout-v2'));
  const branches: ShrubBranch[] = [];
  const leaves: ShrubLeafAnchor[] = [];
  const phase = random() * Math.PI * 2;
  const rx = parameters.width * 0.5;
  const rz = parameters.depth * 0.5;

  function clipToEnvelope(point: Vec): Vec {
    const y = Math.max(parameters.height * 0.06, Math.min(parameters.height * 0.98, point[1]));
    const maxRadius = Math.sqrt(Math.max(0.08, 1 - ((y / parameters.height - 0.49) / 0.56) ** 2));
    const r = Math.hypot(point[0] / rx, point[2] / rz);
    const factor = Math.min(1, maxRadius / Math.max(r, 0.0001));
    return [point[0] * factor, y, point[2] * factor];
  }

  for (let i = 0; i < parameters.stemCount; i++) {
    const angle = phase + i * GOLDEN_ANGLE;
    const radialFraction = Math.sqrt((i + 0.5) / parameters.stemCount);
    const root: Vec = [
      Math.cos(angle) * rx * options.baseSpread * radialFraction,
      0,
      Math.sin(angle) * rz * options.baseSpread * radialFraction,
    ];
    const stemHeight =
      parameters.height
      * (0.58 + 0.34 * ((i + 0.5) / parameters.stemCount) + 0.05 * (random() - 0.5) * parameters.irregularity);
    const spread = 0.20 + 0.48 * (1 - (i + 0.5) / parameters.stemCount);
    const end = clipToEnvelope([Math.cos(angle) * rx * spread, stemHeight, Math.sin(angle) * rz * spread]);
    const radius = Math.min(parameters.height, parameters.width, parameters.depth) * 0.012 * (0.82 + random() * 0.36);
    branches.push({
      id: `stem-${i}`,
      parentId: null,
      attachment: 0,
      curve: createShrubBranchCurve(root, end, 0.14),
      radius,
      tipRadius: radius * 0.20,
      level: 0,
    });
  }

  for (let level = 1; level <= options.branchLevels; level++) {
    const parents = branches.filter(branch => branch.level === level - 1);
    for (const parent of parents) {
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${parent.id}-children`));
      const childCount = level === 1 ? 5 : level === 2 ? 3 : 2;
      for (let j = 0; j < childCount; j++) {
        const t = (level === 1 ? 0.06 : 0.20) + ((level === 1 ? 0.86 : 0.72) * (j + 0.5)) / childCount;
        const start = sampleCubicBezier(parent.curve, t);
        const axis = sampleCubicBezierTangent(parent.curve, t);
        const basis = createPerpendicularFrame(axis);
        const azimuth = j * GOLDEN_ANGLE + rng() * 0.4;
        const side = addVectors(scaleVector(basis.right, Math.cos(azimuth)), scaleVector(basis.up, Math.sin(azimuth)));
        const angle = ((options.branchAngle + (level === 1 ? 17 : 0)) * Math.PI) / 180;
        const outward = normalizeVector([start[0] / rx, 0.24, start[2] / rz], 1e-9);
        const direction = normalizeVector(
          addVectors(
            addVectors(scaleVector(axis, Math.cos(angle)), scaleVector(side, Math.sin(angle))),
            scaleVector(outward, level === 1 ? 0.66 : 0.40),
          ),
          1e-9,
        );
        const length =
          Math.min(parameters.height, parameters.width, parameters.depth)
          * (level === 1 ? 0.36 : level === 2 ? 0.14 : 0.075)
          * (0.8 + 0.4 * rng())
          * (1 + 0.25 * parameters.irregularity * (rng() - 0.5));
        const end = clipToEnvelope(addVectors(start, scaleVector(direction, length)));
        if (Math.hypot(...subtractVectors(end, start)) < length * 0.18) continue;
        const radius = woodRadius(parent.radius, parent.tipRadius, t) * 0.56;
        branches.push({
          id: `${parent.id}-${j}`,
          parentId: parent.id,
          attachment: t,
          curve: createShrubBranchCurve(start, end, 0.13),
          radius,
          tipRadius: radius * 0.22,
          level,
        });
      }
    }
  }

  for (const branch of branches) {
    if (branch.level === 0) continue;
    const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${branch.id}-leaves`));
    const length = Math.hypot(...subtractVectors(branch.curve[3], branch.curve[0]));
    const pairs = Math.max(2, Math.min(branch.level === 1 ? 5 : 8, Math.round(length / options.internode)));
    const startPhase = rng() * Math.PI * 2;
    for (let j = 0; j < pairs; j++) {
      const t = 0.30 + (0.67 * (j + 0.5)) / pairs;
      const position = sampleCubicBezier(branch.curve, t);
      const axis = sampleCubicBezierTangent(branch.curve, t);
      const basis = createPerpendicularFrame(axis);
      const pairAngle = startPhase + j * Math.PI * 0.5;
      const present = rng();
      const sizeFactor = 0.78 + 0.44 * rng();
      const tint = 0.76 + 0.42 * rng();
      if (present >= parameters.density) continue;

      for (let sign = 0; sign < 2; sign++) {
        const leafAngle = pairAngle + sign * Math.PI;
        const side = addVectors(scaleVector(basis.right, Math.cos(leafAngle)), scaleVector(basis.up, Math.sin(leafAngle)));
        const direction = normalizeVector(addVectors(scaleVector(side, 0.91), scaleVector(axis, 0.41)), 1e-9);
        const normal = normalizeVector(
          crossProduct(normalizeVector(crossProduct(direction, [0, 1, 0]), 1e-9), direction),
          1e-9,
        );
        const safeNormal = Math.hypot(...normal) < 0.5 ? basis.up : normal;
        leaves.push({
          id: `${branch.id}-leaf-${j}-${sign}`,
          branchId: branch.id,
          attachment: t,
          position,
          direction,
          normal: safeNormal,
          length: parameters.leafSize * sizeFactor,
          width: parameters.leafSize * sizeFactor * options.leafWidthRatio,
          tint,
        });
      }
    }
  }

  return { branches, leaves };
}

function appendBoxwoodLeaf(mesh: PlantMesh, anchor: ShrubLeafAnchor, color: Vec, curl: number, detail: number): void {
  const { position, direction, normal, length, width } = anchor;
  const right = normalizeVector(crossProduct(direction, normal), 1e-9);
  const up = normalizeVector(crossProduct(right, direction), 1e-9);
  const base = mesh.positions.length / 3;

  const surface = (t: number, u: number): Vec =>
    addVectors(
      position,
      addVectors(
        scaleVector(direction, t * length),
        addVectors(
          scaleVector(right, u * width * 0.5 * Math.pow(Math.sin(Math.PI * t), 0.65)),
          scaleVector(up, length * (curl * 0.16 * Math.sin(Math.PI * t) - curl * 0.08 * u * u * Math.sin(Math.PI * t))),
        ),
      ),
    );

  appendMeshVertex(mesh, position, up, 0.5, 0, scaleVector(color, 0.78), 0);
  for (let i = 1; i <= detail; i++) {
    const t = 0.08 + (0.84 * i) / (detail + 1);
    for (const u of [-1, 0, 1]) {
      const delta = 0.001;
      const calculatedNormal = normalizeVector(
        crossProduct(
          subtractVectors(surface(t + delta, u), surface(t - delta, u)),
          subtractVectors(surface(t, u + delta), surface(t, u - delta)),
        ),
        1e-9,
      );
      const facing =
        calculatedNormal[0] * up[0] + calculatedNormal[1] * up[1] + calculatedNormal[2] * up[2] >= 0
          ? calculatedNormal
          : scaleVector(calculatedNormal, -1);
      appendMeshVertex(
        mesh,
        surface(t, u),
        facing,
        (u + 1) / 2,
        t,
        scaleVector(color, (u === 0 ? 0.94 : 1.05) * (0.88 + 0.12 * t)),
        t * 0.8,
      );
    }
  }

  const tip = appendMeshVertex(mesh, surface(1, 0), up, 0.5, 1, color, 0.8);
  mesh.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  appendQuadGridIndices(mesh, base + 1, detail - 1, 2);
  const last = tip - 3;
  mesh.indices.push(last, last + 1, tip, last + 1, last + 2, tip);
}

export function generateBoxwoodV2(recipe: ShrubRecipe) {
  const graph = buildBoxwoodSkeleton(recipe);
  const parameters = recipe.parameters;
  const options = recipe.boxwood ?? boxwoodDefaults;
  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const woodColor = linearColor('#8b7350');
  const leafColor = linearColor(parameters.leafColor);

  for (const branch of graph.branches) {
    appendOrganicWood(
      bark,
      branch.curve,
      branch.radius,
      branch.tipRadius,
      branch.level === 0 ? (recipe.lod === 2 ? 3 : 5) : recipe.lod === 0 ? 2 : 1,
      branch.level === 0 ? (recipe.lod === 2 ? 4 : 6) : 4,
      { phase: branch.level, twist: 0.08, barkScale: 5, flare: 0, rootExposure: 0, rootCount: 0 },
    );
  }
  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }

  if (parameters.stage !== 'bare') {
    const lodStep = recipe.lod === 0 ? 1 : recipe.lod === 1 ? 2 : 4;
    for (const [index, leafAnchor] of graph.leaves.entries()) {
      // Keep complete opposite pairs in lower LODs. This is sampling, not baked sprays yet.
      if (Math.floor(index / 2) % lodStep !== 0) continue;
      appendBoxwoodLeaf(
        foliage,
        leafAnchor,
        scaleVector(leafColor, leafAnchor.tint),
        options.leafCurl,
        recipe.lod === 0 ? 2 : 1,
      );
    }
  }

  const meshes = [bark, foliage].filter(mesh => mesh.indices.length > 0);
  alignMeshesToGround(meshes);
  return { meshes, graph };
}

export { polarPoint };
