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
  normalizeVector,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { boxwoodDefaults, supportsShrubSprays } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import { styleValue } from '../../model/assets/vegetation-style';
import { createShrubBranchCurve } from './boxwood-v2';
import type { ShrubBranch, ShrubLeafAnchor } from './boxwood-v2';
import { linearColor, plantMesh } from './cartoon-geometry';
import type { PlantMesh, Vec } from './cartoon-geometry';
import {
  appendAzaleaBlossom,
  appendAzaleaBud,
  appendHydrangeaFloret,
  appendShrubPetiole,
  refinedAttachment,
  refinedBranchCount,
  refinedLeafDetail,
  refinedLeafPigment,
  shrubFillTargets,
} from './shrub-refinement';
import { bakeShrubSprays } from './shrub-spray';
import type { SprayAtlas } from './shrub-spray';
import { applyStyleGeometry } from './style-geometry';
import { appendOrganicWood, woodRadius } from './wood-v7';

export type { ShrubBranch, ShrubLeafAnchor };

interface ShrubEnvelope {
  rx: number;
  rz: number;
  clip(point: Vec): Vec;
}

function createShrubEnvelope(recipe: ShrubRecipe): ShrubEnvelope {
  const parameters = recipe.parameters;
  const rx = parameters.width * 0.5;
  const rz = parameters.depth * 0.5;
  const isHedge = parameters.type === 'hedge';
  const isUpright = parameters.type === 'upright';
  const isSpreading = parameters.type === 'spreading';

  return {
    rx,
    rz,
    clip(point: Vec): Vec {
      const y = Math.max(parameters.height * 0.035, Math.min(parameters.height * 0.94, point[1]));
      const normalized = y / parameters.height;
      if (isHedge) {
        return [
          Math.max(-rx * 0.91, Math.min(rx * 0.91, point[0])),
          y,
          Math.max(-rz * 0.91, Math.min(rz * 0.91, point[2])),
        ];
      }
      const limit = isUpright
        ? 0.82 + 0.16 * Math.sin(normalized * Math.PI)
        : isSpreading
          ? Math.sqrt(Math.max(0.08, 1 - ((normalized - 0.24) / 0.75) ** 2))
          : Math.sqrt(Math.max(0.08, 1 - ((normalized - 0.49) / 0.56) ** 2));
      const r = Math.hypot(point[0] / rx, point[2] / rz);
      const factor = Math.min(1, limit / Math.max(r, 0.0001));
      return [point[0] * factor, y, point[2] * factor];
    },
  };
}

function appendPrimaryStems(
  branches: ShrubBranch[],
  recipe: ShrubRecipe,
  envelope: ShrubEnvelope,
  phase: number,
  random: () => number,
): void {
  const parameters = recipe.parameters;
  const options = recipe.botany ?? boxwoodDefaults;
  const hasRefinement = Boolean(recipe.refinement);
  const isHedge = parameters.type === 'hedge';
  const isUpright = parameters.type === 'upright';
  const isSpreading = parameters.type === 'spreading';
  const isHydrangea = parameters.type === 'hydrangea';
  const isAzalea = parameters.type === 'azalea';

  for (let i = 0; i < parameters.stemCount; i++) {
    const angle = phase + i * GOLDEN_ANGLE;
    const radialFraction = Math.sqrt((i + 0.5) / parameters.stemCount);
    const root: Vec = isHedge
      ? [((i / (parameters.stemCount - 1)) - 0.5) * parameters.width * 0.82, 0, Math.sin(angle) * envelope.rz * options.baseSpread]
      : [
          Math.cos(angle) * envelope.rx * options.baseSpread * radialFraction,
          0,
          Math.sin(angle) * envelope.rz * options.baseSpread * radialFraction,
        ];
    const baseHeightFactor = hasRefinement
      ? isSpreading
        ? 0.28
        : isHydrangea
          ? 0.68
          : isUpright
            ? 0.80
            : 0.59
      : isSpreading
        ? 0.25
        : isHydrangea
          ? 0.68
          : isUpright
            ? 0.74
            : 0.48;
    const height =
      parameters.height
      * (baseHeightFactor + (isSpreading ? 0.38 : 0.22) * ((i + 0.5) / parameters.stemCount) + 0.09 * (random() - 0.5) * parameters.irregularity);
    const spread = isSpreading
      ? 0.65 + 0.24 * random()
      : isUpright
        ? 0.15 + 0.2 * random()
        : 0.25 + 0.44 * (1 - (i + 0.5) / parameters.stemCount);
    const end = envelope.clip(
      isHedge
        ? [root[0] + Math.cos(angle) * envelope.rx * 0.09, height, Math.sin(angle) * envelope.rz * 0.45]
        : [Math.cos(angle) * envelope.rx * spread, height, Math.sin(angle) * envelope.rz * spread],
    );
    const radius = Math.min(parameters.height, parameters.width, parameters.depth) * (isHydrangea ? 0.016 : 0.010) * (0.82 + random() * 0.36);
    branches.push({
      id: `stem-${i}`,
      parentId: null,
      attachment: 0,
      curve: createShrubBranchCurve(root, end, isSpreading ? 0.28 : isAzalea ? 0.2 : 0.14),
      radius,
      tipRadius: radius * 0.20,
      level: 0,
    });
  }
}

function appendSecondaryBranches(branches: ShrubBranch[], recipe: ShrubRecipe, envelope: ShrubEnvelope): void {
  const parameters = recipe.parameters;
  const options = recipe.botany ?? boxwoodDefaults;
  const refinement = recipe.refinement;
  const baseFill = refinement?.baseFill ?? 0;
  const isHedge = parameters.type === 'hedge';
  const isUpright = parameters.type === 'upright';
  const isSpreading = parameters.type === 'spreading';
  const isHydrangea = parameters.type === 'hydrangea';

  for (let level = 1; level <= options.branchLevels; level++) {
    const parents = branches.filter(branch => branch.level === level - 1);
    for (const parent of parents) {
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${parent.id}-children`));
      const count = refinement
        ? refinedBranchCount(parameters.type, level)
        : level === 1
          ? isHydrangea
            ? 3
            : 5
          : level === 2
            ? isHydrangea
              ? 2
              : 3
            : 2;

      for (let j = 0; j < count; j++) {
        const t = refinement
          ? refinedAttachment(level, j, count, baseFill)
          : (level === 1 ? 0.06 : 0.20) + ((level === 1 ? 0.86 : 0.72) * (j + 0.5)) / count;
        const start = sampleCubicBezier(parent.curve, t);
        const axis = sampleCubicBezierTangent(parent.curve, t);
        const basis = createPerpendicularFrame(axis);
        const azimuth = j * GOLDEN_ANGLE + rng() * 0.4;
        const side = addVectors(scaleVector(basis.right, Math.cos(azimuth)), scaleVector(basis.up, Math.sin(azimuth)));
        const angle = ((options.branchAngle + (level === 1 ? 17 : 0)) * Math.PI) / 180;
        const outward = normalizeVector(
          [isHedge ? Math.cos(azimuth) : start[0] / envelope.rx, isSpreading ? 0.04 : isUpright ? 0.7 : 0.24, start[2] / envelope.rz],
          1e-9,
        );
        const rawDirection = addVectors(
          addVectors(scaleVector(axis, Math.cos(angle)), scaleVector(side, Math.sin(angle))),
          scaleVector(outward, level === 1 ? 0.66 : 0.40),
        );
        const direction = normalizeVector(
          refinement && level === 1
            ? addVectors(rawDirection, scaleVector([outward[0], -0.48, outward[2]], baseFill * (1 - t)))
            : rawDirection,
          1e-9,
        );
        const sizeScale = isSpreading
          ? Math.min(parameters.width, parameters.depth) * 0.66
          : Math.min(parameters.height, parameters.width, parameters.depth);
        const levelScale = refinement
          ? level === 1
            ? (isHydrangea ? 0.35 : 0.43) + baseFill * 0.09 * (1 - t)
            : level === 2
              ? 0.18
              : 0.10
          : level === 1
            ? isHydrangea
              ? 0.30
              : 0.36
            : level === 2
              ? 0.14
              : 0.075;
        const length = sizeScale * levelScale * (0.8 + 0.4 * rng()) * (1 + 0.25 * parameters.irregularity * (rng() - 0.5));
        const end = envelope.clip(addVectors(start, scaleVector(direction, length)));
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
}

function appendGapFillShoots(branches: ShrubBranch[], recipe: ShrubRecipe, envelope: ShrubEnvelope, phase: number): void {
  const { parameters, refinement } = recipe;
  const options = recipe.botany ?? boxwoodDefaults;
  if (!refinement || refinement.crownFill <= 0) return;

  // Fill uncovered envelope sectors with real attached shoots, never solid canopy volumes.
  const eligible = branches.filter(branch => branch.level < options.branchLevels);
  const occupied = branches.map(branch => branch.curve[3]);
  const dimension = Math.min(parameters.height, parameters.width, parameters.depth);
  const maxDistance = Math.max(dimension * 0.43, parameters.type === 'spreading' ? parameters.height * 0.76 : 0);
  const separation = Math.max(parameters.leafSize * 1.12, dimension * 0.13);
  const targets = shrubFillTargets(recipe, phase);

  for (const [index, target] of targets.entries()) {
    if (occupied.some(point => Math.hypot(...subtractVectors(point, target)) < separation)) continue;
    let nearest: ShrubBranch | undefined;
    let attachment = 0;
    let bestDistance = Infinity;
    for (const parent of eligible) {
      for (const t of [0.22, 0.43, 0.64, 0.83]) {
        const distance = Math.hypot(...subtractVectors(sampleCubicBezier(parent.curve, t), target));
        if (distance < bestDistance) {
          nearest = parent;
          bestDistance = distance;
          attachment = t;
        }
      }
    }
    if (!nearest || bestDistance > maxDistance || bestDistance < separation * 0.55) continue;
    const start = sampleCubicBezier(nearest.curve, attachment);
    const end = envelope.clip(target);
    if (Math.hypot(...subtractVectors(end, start)) < separation * 0.45) continue;
    const radius = woodRadius(nearest.radius, nearest.tipRadius, attachment) * 0.38;
    branches.push({
      id: `fill-${index}`,
      parentId: nearest.id,
      attachment,
      curve: createShrubBranchCurve(start, end, 0.08),
      radius,
      tipRadius: radius * 0.20,
      level: nearest.level + 1,
    });
    occupied.push(end);
  }
}

function populateShrubLeaves(branches: readonly ShrubBranch[], leaves: ShrubLeafAnchor[], recipe: ShrubRecipe): void {
  const parameters = recipe.parameters;
  const options = recipe.botany ?? boxwoodDefaults;
  const hasRefinement = Boolean(recipe.refinement);
  const isHydrangea = parameters.type === 'hydrangea';
  const isAzalea = parameters.type === 'azalea';

  for (const branch of branches) {
    if (branch.level === 0) continue;
    const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${branch.id}-leaves`));
    const length = Math.hypot(...subtractVectors(branch.curve[3], branch.curve[0]));
    const maxPairs = isHydrangea ? 3 : branch.level === 1 ? (hasRefinement ? 7 : 5) : 8;
    const pairs = Math.max(1, Math.min(maxPairs, Math.round(length / options.internode)));
    const startPhase = rng() * Math.PI * 2;

    for (let j = 0; j < pairs; j++) {
      const t = hasRefinement
        ? (isAzalea ? 0.37 : 0.12) + ((isAzalea ? 0.60 : 0.84) * (j + 0.5)) / pairs
        : (isAzalea ? 0.51 : 0.20) + ((isAzalea ? 0.46 : 0.77) * (j + 0.5)) / pairs;
      const position = sampleCubicBezier(branch.curve, t);
      const axis = sampleCubicBezierTangent(branch.curve, t);
      const basis = createPerpendicularFrame(axis);
      const baseAngle = startPhase + j * (isAzalea ? GOLDEN_ANGLE : Math.PI * 0.5);
      const present = rng();
      const sizeFactor = 0.78 + 0.44 * rng();
      const tint = 0.76 + 0.42 * rng();
      if (present >= parameters.density) continue;

      const pairCount = isAzalea ? 1 : 2;
      for (let sign = 0; sign < pairCount; sign++) {
        const angle = baseAngle + sign * Math.PI;
        const side = addVectors(scaleVector(basis.right, Math.cos(angle)), scaleVector(basis.up, Math.sin(angle)));
        const downwardBias: Vec = hasRefinement ? [0, -0.12 * (1 - position[1] / parameters.height), 0] : [0, 0, 0];
        const direction = normalizeVector(addVectors(addVectors(scaleVector(side, 0.91), scaleVector(axis, 0.41)), downwardBias), 1e-9);
        const normal = normalizeVector(crossProduct(normalizeVector(crossProduct(direction, [0, 1, 0]), 1e-9), direction), 1e-9);
        const safeNormal = Math.hypot(...normal) < 0.5 ? basis.up : normal;
        const refinementScale = hasRefinement && branch.level === 1 ? 1.12 : 1;
        leaves.push({
          id: `${branch.id}-leaf-${j}-${sign}`,
          branchId: branch.id,
          attachment: t,
          position,
          direction,
          normal: safeNormal,
          length: parameters.leafSize * sizeFactor * refinementScale,
          width: parameters.leafSize * sizeFactor * options.leafWidthRatio * refinementScale,
          tint: hasRefinement ? refinedLeafPigment(tint, position, parameters.height) : tint,
        });
      }
    }
  }
}

/** Explicit, deterministic graph. Envelope is a growth target, never rendered. */
export function buildShrubSkeletonV3(recipe: ShrubRecipe) {
  const random = createAssetRandom(deriveAssetSeed(recipe.seed, 'shrub-layout-v3'));
  const phase = random() * Math.PI * 2;
  const envelope = createShrubEnvelope(recipe);
  const branches: ShrubBranch[] = [];
  const leaves: ShrubLeafAnchor[] = [];

  appendPrimaryStems(branches, recipe, envelope, phase, random);
  appendSecondaryBranches(branches, recipe, envelope);
  appendGapFillShoots(branches, recipe, envelope, phase);
  populateShrubLeaves(branches, leaves, recipe);

  return { branches, leaves };
}

function appendBotanicalLeaf(
  mesh: PlantMesh,
  anchor: ShrubLeafAnchor,
  color: Vec,
  curl: number,
  detail: number,
  serrated = false,
): void {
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
          scaleVector(
            right,
            u * width * 0.5 * Math.pow(Math.sin(Math.PI * t), 0.65) * (serrated ? 1 - 0.18 * (1 - Math.cos(t * Math.PI * 20)) * 0.5 : 1),
          ),
          scaleVector(up, length * (curl * 0.16 * Math.sin(Math.PI * t) - curl * 0.08 * u * u * Math.sin(Math.PI * t))),
        ),
      ),
    );

  appendMeshVertex(mesh, position, up, 0.5, 0, scaleVector(color, 0.78), 0);
  for (let i = 1; i <= detail; i++) {
    const t = 0.08 + (0.84 * i) / (detail + 1);
    for (const u of [-1, 0, 1]) {
      const delta = 0.001;
      const computedNormal = normalizeVector(
        crossProduct(
          subtractVectors(surface(t + delta, u), surface(t - delta, u)),
          subtractVectors(surface(t, u + delta), surface(t, u - delta)),
        ),
        1e-9,
      );
      const facing =
        computedNormal[0] * up[0] + computedNormal[1] * up[1] + computedNormal[2] * up[2] >= 0
          ? computedNormal
          : scaleVector(computedNormal, -1);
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

function appendDetailedShrubLeaf(
  mesh: PlantMesh,
  anchor: ShrubLeafAnchor,
  color: Vec,
  recipe: ShrubRecipe,
  detail: number,
): void {
  const options = recipe.botany ?? boxwoodDefaults;
  const isHydrangea = recipe.parameters.type === 'hydrangea';
  if (!recipe.refinement) {
    appendBotanicalLeaf(mesh, anchor, color, options.leafCurl, detail, isHydrangea);
    return;
  }
  const stemLength = anchor.length * (isHydrangea ? 0.19 : 0.09);
  const bladeOrigin = appendShrubPetiole(mesh, anchor.position, anchor.direction, anchor.normal, stemLength, anchor.width, color);
  appendBotanicalLeaf(mesh, { ...anchor, position: bladeOrigin, length: anchor.length - stemLength }, color, options.leafCurl, detail, isHydrangea);
}

/** A two-triangle card follows the leaf's actual orientation. Alpha silhouette is supplied by the renderer. */
function appendLeafCard(mesh: PlantMesh, anchor: ShrubLeafAnchor, color: Vec): void {
  const { position, direction, normal, length, width } = anchor;
  const right = normalizeVector(crossProduct(direction, normal), 1e-9);
  const base = mesh.positions.length / 3;
  for (const [t, u] of [
    [0, -1],
    [0, 1],
    [1, 1],
    [1, -1],
  ] as const) {
    appendMeshVertex(
      mesh,
      addVectors(position, addVectors(scaleVector(direction, length * t), scaleVector(right, u * width * 0.52))),
      normal,
      (u + 1) / 2,
      t,
      color,
      t * 0.7,
    );
  }
  mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function appendDiamondLeaf(mesh: PlantMesh, anchor: ShrubLeafAnchor, color: Vec): void {
  const { position, direction, normal, length, width } = anchor;
  const right = normalizeVector(crossProduct(direction, normal), 1e-9);
  const base = mesh.positions.length / 3;
  for (const [t, u] of [
    [0, 0],
    [0.45, -1],
    [1, 0],
    [0.45, 1],
    [0.45, 0],
  ] as const) {
    const ridge = u === 0 && t === 0.45 ? length * 0.09 : 0;
    appendMeshVertex(
      mesh,
      addVectors(position, addVectors(scaleVector(direction, length * t), addVectors(scaleVector(right, width * 0.5 * u), scaleVector(normal, ridge)))),
      normal,
      (u + 1) / 2,
      t,
      color,
      t * 0.65,
    );
  }
  mesh.indices.push(base, base + 4, base + 1, base + 1, base + 4, base + 2, base + 2, base + 4, base + 3, base + 3, base + 4, base);
}

function appendFlowerStem(mesh: PlantMesh, start: Vec, end: Vec, radius: number): void {
  appendOrganicWood(mesh, createShrubBranchCurve(start, end, 0.04), radius, radius * 0.55, 1, 3, {
    phase: 0,
    twist: 0,
    barkScale: 5,
    flare: 0,
    rootExposure: 0,
    rootCount: 0,
  });
}

function addFlowerClusters(recipe: ShrubRecipe, branches: readonly ShrubBranch[], bark: PlantMesh, flowers: PlantMesh): void {
  const parameters = recipe.parameters;
  if (parameters.stage !== 'bloom' || parameters.flowerDensity === 0) return;

  const isHydrangea = parameters.type === 'hydrangea';
  const color = linearColor(parameters.flowerColor);
  const isSimpleStyle = recipe.style === 'low-poly' || recipe.style === 'retro-ps1' || recipe.style === 'voxel';
  const candidates = branches.filter(branch => branch.level === (isHydrangea ? 0 : 1));
  const selected = candidates.filter(
    branch => createAssetRandom(deriveAssetSeed(recipe.seed, `${branch.id}-flower`))() < parameters.flowerDensity,
  );
  const step = recipe.lod === 0 ? 1 : recipe.lod === 1 ? 2 : 3;

  for (const [index, branch] of selected.entries()) {
    if (index % step !== 0) continue;
    const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${branch.id}-corolla`));
    const start = branch.curve[3];
    const tangent = sampleCubicBezierTangent(branch.curve, 1);

    if (!isHydrangea) {
      // Face azalea bouquets outward from the shrub dome and gently upward so every 5-petal star opens toward the viewer
      const outwardLen = Math.hypot(start[0], start[2]);
      const outward: Vec = outwardLen > 0.02
        ? [start[0] / outwardLen, 0.35, start[2] / outwardLen]
        : [0, 1, 0];
      const clusterAxis = normalizeVector(
        addVectors(addVectors(scaleVector(outward, 0.95), scaleVector(tangent, 0.55)), [0, 0.62, 0]),
        1e-9,
      );
      const clusterBasis = createPerpendicularFrame(clusterAxis);
      const isAdaptive = recipe.refinement?.detail === 'adaptive';
      const detail = isSimpleStyle || recipe.lod > 0
        ? 'simple'
        : isAdaptive
          ? 'standard'
          : 'high';
      const bloomCount = recipe.lod === 2
        ? 1
        : recipe.lod === 1 || isSimpleStyle
          ? 2
          : isAdaptive
            ? (rng() < 0.62 ? 2 : 3)
            : 3;
      const baseAngle = rng() * Math.PI * 2;
      const clusterAnchor = addVectors(start, scaleVector(clusterAxis, parameters.flowerSize * 0.14));
      appendFlowerStem(bark, start, clusterAnchor, Math.max(0.0006, branch.tipRadius * 0.65));

      for (let b = 0; b < bloomCount; b++) {
        const angle = baseAngle + (b * Math.PI * 2) / Math.max(1, bloomCount) + (rng() - 0.5) * 0.35;
        const spreadDir = addVectors(
          scaleVector(clusterBasis.right, Math.cos(angle)),
          scaleVector(clusterBasis.up, Math.sin(angle)),
        );
        const splay = bloomCount === 1 ? 0.06 : 0.44 + rng() * 0.18;
        const bloomAxis = normalizeVector(
          addVectors(clusterAxis, scaleVector(spreadDir, splay)),
          1e-9,
        );
        const bloomPos = addVectors(
          clusterAnchor,
          addVectors(
            scaleVector(spreadDir, parameters.flowerSize * (bloomCount === 1 ? 0.04 : 0.24)),
            scaleVector(clusterAxis, parameters.flowerSize * (b === 0 ? 0.10 : 0.03)),
          ),
        );
        appendFlowerStem(bark, clusterAnchor, bloomPos, Math.max(0.0005, branch.tipRadius * 0.45));
        const tint = 0.88 + rng() * 0.22;
        const bloomDiameter = parameters.flowerSize * (0.86 + rng() * 0.28);
        appendAzaleaBlossom(
          flowers,
          bloomPos,
          bloomAxis,
          bloomDiameter,
          scaleVector(color, tint),
          rng() * Math.PI * 2,
          detail,
        );
      }

      // Add a pointed unopened magenta bud nestled on the edge of the terminal bouquet at LOD 0
      if (recipe.lod === 0 && !isSimpleStyle && rng() < 0.68) {
        const budAngle = baseAngle + Math.PI / Math.max(1, bloomCount) + 0.5;
        const budSpread = addVectors(
          scaleVector(clusterBasis.right, Math.cos(budAngle)),
          scaleVector(clusterBasis.up, Math.sin(budAngle)),
        );
        const budAxis = normalizeVector(addVectors(clusterAxis, scaleVector(budSpread, 0.58)), 1e-9);
        const budPos = addVectors(clusterAnchor, scaleVector(budSpread, parameters.flowerSize * 0.22));
        appendAzaleaBud(flowers, budPos, budAxis, parameters.flowerSize * (0.85 + rng() * 0.25), color);
      }
      continue;
    }

    const outwardLen = Math.hypot(start[0], start[2]);
    const outward: Vec = outwardLen > 0.02
      ? [start[0] / outwardLen, 0.28, start[2] / outwardLen]
      : [0, 1, 0];
    const axis = normalizeVector(
      addVectors(addVectors(tangent, scaleVector(outward, 0.42)), [0, 1.35, 0]),
      1e-9,
    );
    const center = addVectors(start, scaleVector(axis, parameters.flowerSize * 0.22));
    appendFlowerStem(bark, start, center, Math.max(0.0007, branch.tipRadius * 0.65));

    const basis = createPerpendicularFrame(axis);
    const isAdaptive = recipe.refinement?.detail === 'adaptive';
    const floretDetail = isSimpleStyle || recipe.lod > 0
      ? 'simple'
      : isAdaptive
        ? 'standard'
        : 'high';
    const floretCount = recipe.lod === 0
      ? (isSimpleStyle ? 22 : isAdaptive ? 44 : 54)
      : recipe.lod === 1
        ? 16
        : 8;
    const headRadius = parameters.flowerSize * 0.42;

    for (let j = 0; j < floretCount; j++) {
      // Shingle across a full 230° plush globular mophead dome (from slightly below equator to crown)
      const frac = (j + 0.5) / floretCount;
      const y = -0.22 + 1.20 * frac;
      const clampedY = Math.max(-0.35, Math.min(0.995, y));
      const angle = j * GOLDEN_ANGLE + rng() * 0.22;
      const radial = Math.sqrt(Math.max(0.001, 1 - clampedY * clampedY));
      // Slightly wider oblate dome like real Hydrangea macrophylla mopheads
      const horizScale = 1.08;
      const dirRaw = addVectors(
        scaleVector(axis, clampedY),
        addVectors(
          scaleVector(basis.right, radial * horizScale * Math.cos(angle)),
          scaleVector(basis.up, radial * horizScale * Math.sin(angle)),
        ),
      );
      const direction = normalizeVector(dirRaw, 1e-9);
      // Organic 3-lobed corymb ruffling + radial depth staggering creates pillowy overlapping clusters with crisp floret faces
      const corymbLobe = 1 + 0.075 * Math.sin(angle * 3 + index * 1.9) * radial;
      const layerDepth = (j % 3 === 0 ? 0.85 : 0.96 + 0.11 * rng()) * headRadius * corymbLobe;
      const end = addVectors(center, scaleVector(direction, layerDepth));

      // Subtle organic tilt variation so adjacent florets shingle naturally
      const tiltAxis = normalizeVector(
        addVectors(
          direction,
          addVectors(
            scaleVector(basis.right, (rng() - 0.5) * 0.24),
            scaleVector(basis.up, (rng() - 0.5) * 0.24),
          ),
        ),
        1e-9,
      );

      // Living color depth per floret: sunlit crown vivid sky-blue, recessed under-florets rich indigo-periwinkle
      const heightLight = 0.80 + 0.22 * Math.max(0, (clampedY + 0.25) / 1.25);
      const innerShade = j % 3 === 0 ? 0.72 : 0.98;
      const lilacShift = (rng() - 0.42) * 0.14;
      const floretColor: Vec = [
        Math.min(1, Math.max(0.04, (color[0] + Math.max(0, lilacShift) * 0.62) * heightLight * innerShade)),
        Math.min(1, Math.max(0.04, (color[1] - Math.max(0, lilacShift) * 0.24) * heightLight * innerShade)),
        Math.min(1, Math.max(0.05, (color[2] + 0.03) * heightLight * innerShade)),
      ];

      // Only emit fine internal stems for structural clusters so dark twigs never poke between sepals
      if (j % 4 === 0) {
        appendFlowerStem(bark, center, addVectors(center, scaleVector(direction, layerDepth * 0.72)), Math.max(0.00045, parameters.flowerSize * 0.0032));
      }

      const floretSize = parameters.flowerSize * (isSimpleStyle ? 0.40 : 0.32 + 0.09 * rng());
      appendHydrangeaFloret(
        flowers,
        end,
        tiltAxis,
        floretSize,
        floretColor,
        rng() * Math.PI * 2,
        floretDetail,
      );
    }
  }
}

/** At distance keep the support skeleton and project its fine branches and leaves together. */
function generateHybridShrub(recipe: ShrubRecipe, graph: ReturnType<typeof buildShrubSkeletonV3>) {
  const parameters = recipe.parameters;
  const bark = plantMesh('bark');
  const flowers = plantMesh('flowers');
  const woodColor = linearColor(parameters.type === 'hydrangea' ? '#7e8350' : '#8b7350');
  const leafColor = linearColor(parameters.leafColor);
  const groups = new Map<
    string,
    { axis: Vec; parts: PlantMesh[]; wood: PlantMesh; leaves: PlantMesh; flowers: PlantMesh; branches: ShrubBranch[] }
  >();
  const owners = new Map<string, string>();
  const retained: ShrubBranch[] = [];
  const groupLevel = recipe.lod === 1 ? 1 : 0;
  const supportLevel = recipe.lod === 1 ? 1 : 0;

  for (const branch of graph.branches) {
    const owner = branch.level <= groupLevel ? branch.id : owners.get(branch.parentId!) ?? branch.id;
    owners.set(branch.id, owner);
    if (!groups.has(owner)) {
      const wood = plantMesh('bark');
      const leaves = plantMesh('foliage');
      const groupFlowers = plantMesh('flowers');
      groups.set(owner, {
        axis: subtractVectors(branch.curve[3], branch.curve[0]),
        parts: [wood, leaves, groupFlowers],
        wood,
        leaves,
        flowers: groupFlowers,
        branches: [],
      });
    }
    const group = groups.get(owner)!;
    group.branches.push(branch);
    const keep = branch.level <= supportLevel;
    if (keep) retained.push(branch);
    const target = keep ? bark : group.wood;
    const startColorIndex = target.colors.length;
    appendOrganicWood(target, branch.curve, branch.radius, branch.tipRadius, keep ? 2 : 1, 4, {
      phase: branch.level,
      twist: 0.06,
      barkScale: 5,
      flare: 0,
      rootExposure: 0,
      rootCount: 0,
    });
    if (!keep) {
      for (let i = startColorIndex; i < target.colors.length; i++) {
        target.colors[i] = target.colors[i]! * woodColor[i % 3]!;
      }
    }
  }

  for (const leaf of graph.leaves) {
    const owner = owners.get(leaf.branchId);
    if (!owner) continue;
    appendDetailedShrubLeaf(
      groups.get(owner)!.leaves,
      leaf,
      scaleVector(leafColor, leaf.tint),
      recipe,
      parameters.type === 'hydrangea' ? 4 : 2,
    );
  }

  if (recipe.lod === 2) {
    // Project the complete inflorescences into the same stem atlas. This also preserves the thin pedicels.
    for (const group of groups.values()) {
      const startColorIndex = group.wood.colors.length;
      addFlowerClusters({ ...recipe, lod: 0 }, group.branches, group.wood, group.flowers);
      for (let i = startColorIndex; i < group.wood.colors.length; i++) {
        group.wood.colors[i] = group.wood.colors[i]! * woodColor[i % 3]!;
      }
    }
  } else {
    addFlowerClusters(recipe, retained, bark, flowers);
  }

  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }

  const isRetro = recipe.style === 'retro-ps1';
  const isPainted = recipe.style === 'hand-painted';
  const baked = bakeShrubSprays([...groups.values()], {
    tileSize: isRetro
      ? styleValue(recipe.style, recipe.styleOptions, 'textureSize', 64)
      : recipe.lod === 1 || parameters.stage === 'bloom'
        ? 128
        : 64,
    paletteSteps: isRetro ? styleValue(recipe.style, recipe.styleOptions, 'paletteSteps', 12) : undefined,
    brushStrength: isPainted ? styleValue(recipe.style, recipe.styleOptions, 'brushStrength', 0.55) : undefined,
    brushScale: isPainted ? styleValue(recipe.style, recipe.styleOptions, 'brushScale', 3) : undefined,
  });

  const meshes = [bark, ...(baked ? [baked.mesh] : []), flowers].filter(mesh => mesh.indices.length > 0);
  // Ground alignment is based on retained wood, not the padded corners of an alpha card.
  alignMeshesToGround(meshes, [bark]);
  return { meshes, graph, retainedBranches: retained.length, sprayAtlas: baked?.atlas };
}

export function generateBotanicalShrubV3(recipe: ShrubRecipe): {
  meshes: PlantMesh[];
  graph: ReturnType<typeof buildShrubSkeletonV3>;
  retainedBranches: number;
  sprayAtlas?: SprayAtlas;
} {
  if (
    recipe.foliageMode === 'hybrid'
    && recipe.lod > 0
    && recipe.parameters.stage !== 'bare'
    && recipe.parameters.density > 0
    && supportsShrubSprays(recipe.style)
  ) {
    return generateHybridShrub(recipe, buildShrubSkeletonV3(recipe));
  }

  const graph = buildShrubSkeletonV3(recipe);
  const parameters = recipe.parameters;
  const options = recipe.botany ?? boxwoodDefaults;
  const bark = plantMesh('bark');
  const foliage = plantMesh('foliage');
  const flowers = plantMesh('flowers');
  const style = recipe.style;
  const isCartoon = style === 'cartoon';
  const isLowPoly = style === 'low-poly';
  const isCards = style === 'hand-painted' || style === 'retro-ps1';
  const detail = isCartoon
    ? styleValue(style, recipe.styleOptions, 'detail', 14)
    : isLowPoly
      ? styleValue(style, recipe.styleOptions, 'facets', 5)
      : 6;
  const woodColor = linearColor(parameters.type === 'hydrangea' ? '#7e8350' : '#8b7350');
  const leafColor = linearColor(parameters.leafColor);

  // LOD prunes a complete subtree; leaves of removed twigs are not left hanging in space.
  const retainedIds = new Set<string>();
  const retainedBranches: ShrubBranch[] = [];
  for (const branch of graph.branches) {
    if (branch.parentId && !retainedIds.has(branch.parentId)) continue;
    const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${branch.id}-lod`));
    const threshold = recipe.lod === 0 ? 1 : recipe.lod === 1 ? (branch.level >= 3 ? 0.38 : 0.88) : branch.level >= 2 ? 0.22 : 0.65;
    if (branch.level > 0 && rng() > threshold) continue;
    retainedIds.add(branch.id);
    retainedBranches.push(branch);

    const vertexStart = bark.positions.length;
    const sides =
      branch.level === 0
        ? Math.max(4, Math.min(10, Math.round(detail * 0.65)))
        : isLowPoly
          ? 3
          : isCartoon
            ? 5
            : recipe.refinement?.detail === 'adaptive' && branch.level >= 2
              ? 3
              : 4;
    const rings = branch.level === 0 ? (recipe.lod === 0 ? 4 : 2) : recipe.lod === 0 && branch.level === 1 ? 2 : 1;
    appendOrganicWood(bark, branch.curve, branch.radius * (isCartoon ? 1.22 : 1), branch.tipRadius, rings, sides, {
      phase: branch.level,
      twist: 0.06,
      barkScale: 5,
      flare: 0,
      rootExposure: 0,
      rootCount: 0,
    });

    if (style === 'retro-ps1') {
      // Bound the quantization by twig thickness to avoid deleting the supports of leaf cards.
      const step = Math.min(
        Math.max(parameters.height, parameters.width, parameters.depth) / styleValue(style, recipe.styleOptions, 'vertexGrid', 48),
        branch.tipRadius * 0.40,
      );
      for (let index = vertexStart; index < bark.positions.length; index++) {
        bark.positions[index] = Math.round(bark.positions[index]! / step) * step;
      }
    }
  }

  if (parameters.stage !== 'bare') {
    for (const leaf of graph.leaves) {
      if (!retainedIds.has(leaf.branchId)) continue;
      const pairId = leaf.id.slice(0, leaf.id.lastIndexOf('-'));
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `${pairId}-representation`));
      const coverage = isCartoon
        ? styleValue(style, recipe.styleOptions, 'leafCoverage', 1)
        : isLowPoly
          ? 0.62
          : style === 'toon'
            ? 0.72
            : isCards
              ? 0.82
              : 1;
      const lodKeep = recipe.lod === 0 ? 1 : recipe.lod === 1 ? 0.66 : 0.42;
      if (rng() > Math.min(1, coverage) * lodKeep) continue;

      const enlargement = isCartoon ? 1.30 + 0.2 * coverage : isLowPoly ? 1.45 : style === 'toon' ? 1.30 : isCards ? 1.15 : 1;
      const anchor = {
        ...leaf,
        length: leaf.length * enlargement,
        width: leaf.width * enlargement * (isCartoon ? 1.18 : 1),
      };
      const color = scaleVector(leafColor, leaf.tint);
      if (isCards) {
        appendLeafCard(foliage, anchor, color);
      } else if (isLowPoly || style === 'voxel') {
        appendDiamondLeaf(foliage, anchor, color);
      } else if (recipe.refinement) {
        appendDetailedShrubLeaf(foliage, anchor, color, recipe, refinedLeafDetail(recipe, anchor.length, detail));
      } else {
        const leafDetail =
          recipe.lod !== 0
            ? 1
            : parameters.type === 'hydrangea'
              ? 8
              : isCartoon
                ? Math.max(2, Math.round(detail / 5))
                : style === 'toon'
                  ? 2
                  : 3;
        appendBotanicalLeaf(foliage, anchor, color, options.leafCurl, leafDetail, parameters.type === 'hydrangea');
      }
    }
  }

  addFlowerClusters(recipe, retainedBranches, bark, flowers);
  for (let i = 0; i < bark.colors.length; i++) {
    bark.colors[i] = bark.colors[i]! * woodColor[i % 3]!;
  }

  let meshes = [bark, foliage, flowers].filter(mesh => mesh.indices.length > 0);
  // Retro keeps cutout leaf cards intact; quantization applies to wood only.
  if (style === 'retro-ps1') {
    const steps = styleValue(style, recipe.styleOptions, 'paletteSteps', 12);
    for (const mesh of meshes) {
      mesh.colors = mesh.colors.map(
        value => Math.pow(Math.round(Math.pow(Math.max(0, Math.min(1, value)), 1 / 2.2) * (steps - 1)) / (steps - 1), 2.2),
      );
    }
    meshes = meshes.map(mesh => (mesh.name === 'bark' ? applyStyleGeometry([mesh], 'low-poly', { variation: 0.10 }, recipe.lod)[0]! : mesh));
  } else {
    meshes = applyStyleGeometry(meshes, style, recipe.styleOptions, recipe.lod);
  }

  alignMeshesToGround(meshes);
  return { meshes, graph, retainedBranches: retainedBranches.length };
}
