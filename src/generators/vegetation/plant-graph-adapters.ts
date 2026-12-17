/**
 * Legacy generator adapters translating Tree (V1–V10) and Shrub (V1–V3) recipes
 * into renderer-agnostic PlantGraph instances (FG-017).
 * Preserves legacy fixture semantics while isolating organ/material sub-seeds (FG-015).
 */

import type {
  BotanicalAxis,
  OrganAnchor,
  PlantGraph,
  PlantOrganKind,
  QuaternionTuple,
} from '../../core/botany/plant-graph';
import { createDeterministicNodeId, createStageRandom } from '../../core/random';
import { parseNaturePropRecipe } from '../../model/assets/nature-prop';
import type { NaturePropCategory, NaturePropRecipe } from '../../model/assets/nature-prop';
import { parseShrubRecipe } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import {
  isConiferSpecies,
  isOrchardSpecies,
  isPalmSpecies,
  parseTreeRecipe,
} from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { buildTreeShape } from './tree-shape';

function quaternionFromYawPitch(yaw: number, pitch: number): QuaternionTuple {
  const halfYaw = yaw * 0.5;
  const halfPitch = pitch * 0.5;
  const cy = Math.cos(halfYaw);
  const sy = Math.sin(halfYaw);
  const cp = Math.cos(halfPitch);
  const sp = Math.sin(halfPitch);
  const x = cy * sp;
  const y = sy * cp;
  const z = -sy * sp;
  const w = cy * cp;
  const invNorm = 1 / Math.max(1e-9, Math.hypot(x, y, z, w));
  return [x * invNorm, y * invNorm, z * invNorm, w * invNorm];
}

function resolveTreePrimaryOrganKind(recipe: TreeRecipe): PlantOrganKind {
  if (isConiferSpecies(recipe.parameters.species)) return 'needle';
  if (isPalmSpecies(recipe.parameters.species)) return 'frond';
  return 'leaf';
}

function resolveTreeMaturity(age: TreeRecipe['parameters']['age']): number {
  if (age === 'young') return 0.35;
  if (age === 'old') return 0.95;
  return 0.7;
}

/**
 * Adapts any TreeRecipe (V1–V10) into a deterministic PlantGraph.
 * Color and roughness overrides never perturb node IDs, axes, or organ anchors.
 */
export function adaptTreeRecipeToPlantGraph(input: TreeRecipe): PlantGraph {
  const recipe = parseTreeRecipe(input);
  const shape = buildTreeShape(recipe);
  const maturity = resolveTreeMaturity(recipe.parameters.age);
  const primaryOrganKind = resolveTreePrimaryOrganKind(recipe);

  const axes: BotanicalAxis[] = [];
  const organs: OrganAnchor[] = [];
  const rootId = createDeterministicNodeId(null, 'trunk', 0);

  let primaryCounter = 0;
  let secondaryCounter = 0;
  let rootCounter = 0;
  const primaryAxisIds: string[] = [];

  for (const branch of shape.branches) {
    const pointCount = Math.max(2, branch.points.length);
    const points = new Float32Array(pointCount * 3);
    const radii = new Float32Array(pointCount);

    for (let index = 0; index < pointCount; index++) {
      const point = branch.points[Math.min(index, branch.points.length - 1)]!;
      const t = pointCount === 1 ? 0 : index / (pointCount - 1);
      points[index * 3] = point.x;
      points[index * 3 + 1] = point.y;
      points[index * 3 + 2] = point.z;
      radii[index] = Math.max(
        0.004,
        branch.startRadius * (1 - t) + branch.endRadius * t,
      );
    }

    let id: string;
    let parentId: string | null;
    let order: number;
    let stiffness: number;

    if (branch.level === 0) {
      id = rootId;
      parentId = null;
      order = 0;
      stiffness = 0.92;
    } else if (branch.level === 1) {
      id = createDeterministicNodeId(rootId, 'branch', primaryCounter);
      primaryAxisIds.push(id);
      parentId = rootId;
      order = 1;
      stiffness = 0.68;
      primaryCounter += 1;
    } else if (branch.level === 2) {
      const hostPrimaryIndex = Math.floor(secondaryCounter / 2);
      const hostPrimaryId = primaryAxisIds[hostPrimaryIndex] ?? rootId;
      id = createDeterministicNodeId(hostPrimaryId, 'twig', secondaryCounter % 2);
      parentId = hostPrimaryId;
      order = 2;
      stiffness = 0.42;
      secondaryCounter += 1;
    } else {
      id = createDeterministicNodeId(rootId, 'root', rootCounter);
      parentId = rootId;
      order = 1;
      stiffness = 0.96;
      rootCounter += 1;
    }

    axes.push({
      id,
      parentId,
      order,
      points,
      radii,
      age: maturity,
      stiffness,
    });
  }

  const hasFoliage =
    recipe.parameters.season !== 'winter'
    && recipe.parameters.health !== 'dead'
    && (recipe.parameters.leafDensity ?? 1) > 0;
  const hasBloom =
    recipe.parameters.health !== 'dead'
    && (recipe.parameters.ornamental !== undefined
      || (recipe.parameters.bloomStage !== undefined && recipe.parameters.bloomStage !== 'foliage' && recipe.parameters.bloomStage !== 'bare'));
  const hasFruit =
    recipe.parameters.health === 'healthy'
    && recipe.parameters.season !== 'winter'
    && isOrchardSpecies(recipe.parameters.species);

  const canopyHostIds = axes
    .filter(axis => axis.order >= 1 && !axis.id.includes('/root:'))
    .map(axis => axis.id);
  const fallbackHosts = canopyHostIds.length > 0 ? canopyHostIds : [rootId];

  const organRng = createStageRandom(recipe.seed, 'organs', rootId);
  for (let index = 0; index < shape.crowns.length; index++) {
    const crown = shape.crowns[index]!;
    const hostAxisId = fallbackHosts[index % fallbackHosts.length]!;
    const yaw = organRng() * Math.PI * 2;
    const pitch = (organRng() - 0.5) * 0.45;
    const scale = Math.max(0.05, (crown.scale.x + crown.scale.y + crown.scale.z) / 3);

    if (hasFoliage) {
      organs.push({
        id: createDeterministicNodeId(hostAxisId, primaryOrganKind, index),
        axisId: hostAxisId,
        kind: primaryOrganKind,
        t: 0.72 + (index % 3) * 0.12,
        orientation: quaternionFromYawPitch(yaw, pitch),
        scale,
      });
    }

    if (hasBloom) {
      const bloomKind: PlantOrganKind = recipe.parameters.bloomStage === 'buds' ? 'bud' : 'flower';
      organs.push({
        id: createDeterministicNodeId(hostAxisId, bloomKind, index),
        axisId: hostAxisId,
        kind: bloomKind,
        t: 0.85 + (index % 2) * 0.1,
        orientation: quaternionFromYawPitch(yaw + 0.5, pitch * 0.7),
        scale: Math.max(0.03, scale * (recipe.parameters.flowerScale ?? 1) * 0.36),
      });
    }

    if (hasFruit && index % 2 === 0) {
      organs.push({
        id: createDeterministicNodeId(hostAxisId, 'fruit', index),
        axisId: hostAxisId,
        kind: 'fruit',
        t: 0.68,
        orientation: quaternionFromYawPitch(yaw, 0.25),
        scale: Math.max(0.04, scale * 0.18),
      });
    }
  }

  return {
    speciesId: recipe.parameters.ornamental ?? recipe.parameters.species,
    seed: recipe.seed,
    rootIds: [rootId],
    axes,
    organs,
  };
}

/**
 * Adapts any ShrubRecipe (V1–V3) into a deterministic multi-stem PlantGraph.
 * Color and roughness edits preserve exact stem geometry, IDs, and organ anchors.
 */
export function adaptShrubRecipeToPlantGraph(input: ShrubRecipe): PlantGraph {
  const recipe = parseShrubRecipe(input);
  const p = recipe.parameters;
  const stemRng = createStageRandom(recipe.seed, 'branches', 'shrub-root');
  const organRng = createStageRandom(recipe.seed, 'organs', 'shrub-root');

  const rootIds: string[] = [];
  const axes: BotanicalAxis[] = [];
  const organs: OrganAnchor[] = [];

  const spreadX = p.width * 0.5;
  const spreadZ = p.depth * 0.5;
  const baseRadius = Math.max(0.008, Math.min(0.045, p.height * 0.025));
  const branchLevels = recipe.botany?.branchLevels ?? recipe.boxwood?.branchLevels ?? 2;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let stemIndex = 0; stemIndex < p.stemCount; stemIndex++) {
    const stemId = createDeterministicNodeId(null, 'stem', stemIndex);
    rootIds.push(stemId);

    const azimuth = stemIndex * goldenAngle + (stemRng() - 0.5) * 0.4 * p.irregularity;
    const radialFactor = 0.22 + 0.72 * Math.sqrt((stemIndex + 0.5) / p.stemCount);
    const tipX = Math.cos(azimuth) * spreadX * radialFactor;
    const tipZ = Math.sin(azimuth) * spreadZ * radialFactor;
    const tipY = Math.max(0.12, p.height * (0.72 + stemRng() * 0.28));

    const stemPoints = new Float32Array([
      tipX * 0.08, 0, tipZ * 0.08,
      tipX * 0.42, tipY * 0.48, tipZ * 0.42,
      tipX * 0.78, tipY * 0.82, tipZ * 0.78,
      tipX, tipY, tipZ,
    ]);
    const stemRadii = new Float32Array([
      baseRadius,
      baseRadius * 0.72,
      baseRadius * 0.42,
      Math.max(0.003, baseRadius * 0.18),
    ]);

    axes.push({
      id: stemId,
      parentId: null,
      order: 0,
      points: stemPoints,
      radii: stemRadii,
      age: 0.65,
      stiffness: 0.74,
    });

    const subCount = Math.max(1, Math.min(3, branchLevels));
    for (let subIndex = 0; subIndex < subCount; subIndex++) {
      const subId = createDeterministicNodeId(stemId, 'shoot', subIndex);
      const tAttach = 0.45 + subIndex * 0.2;
      const startX = tipX * tAttach;
      const startY = tipY * tAttach;
      const startZ = tipZ * tAttach;
      const sideAngle = azimuth + (subIndex % 2 === 0 ? 1 : -1) * (0.55 + stemRng() * 0.35);
      const reach = Math.max(0.08, Math.min(spreadX, spreadZ) * (0.36 + stemRng() * 0.24));
      const endX = startX + Math.cos(sideAngle) * reach;
      const endY = Math.min(p.height * 1.05, startY + p.height * (0.18 + stemRng() * 0.18));
      const endZ = startZ + Math.sin(sideAngle) * reach;

      axes.push({
        id: subId,
        parentId: stemId,
        order: 1,
        points: new Float32Array([
          startX, startY, startZ,
          (startX + endX) * 0.5, (startY + endY) * 0.52, (startZ + endZ) * 0.5,
          endX, endY, endZ,
        ]),
        radii: new Float32Array([
          Math.max(0.004, baseRadius * 0.45),
          Math.max(0.003, baseRadius * 0.26),
          Math.max(0.002, baseRadius * 0.12),
        ]),
        age: 0.5,
        stiffness: 0.44,
      });

      if (p.stage !== 'bare' && p.density > 0) {
        const leafAnchorsPerShoot = Math.max(1, Math.round(2 + p.density * 3));
        for (let leafIndex = 0; leafIndex < leafAnchorsPerShoot; leafIndex++) {
          const t = (leafIndex + 1) / (leafAnchorsPerShoot + 1);
          organs.push({
            id: createDeterministicNodeId(subId, 'leaf', leafIndex),
            axisId: subId,
            kind: 'leaf',
            t,
            orientation: quaternionFromYawPitch(organRng() * Math.PI * 2, (organRng() - 0.5) * 0.8),
            scale: Math.max(0.012, p.leafSize),
          });
        }
      }

      if (p.stage === 'bloom' && p.flowerDensity > 0 && subIndex === subCount - 1) {
        organs.push({
          id: createDeterministicNodeId(subId, 'flower', 0),
          axisId: subId,
          kind: 'flower',
          t: 0.92,
          orientation: quaternionFromYawPitch(organRng() * Math.PI * 2, (organRng() - 0.5) * 0.4),
          scale: Math.max(0.03, p.flowerSize),
        });
      }
    }
  }

  return {
    speciesId: `shrub:${p.type}`,
    seed: recipe.seed,
    rootIds,
    axes,
    organs,
  };
}

function resolvePropOrganKinds(category: NaturePropCategory): {
  primary: PlantOrganKind;
  secondary: PlantOrganKind | null;
} {
  switch (category) {
    case 'flowers':
      return { primary: 'flower', secondary: 'leaf' };
    case 'grasses':
      return { primary: 'leaf', secondary: null };
    case 'wild-flora':
      return { primary: 'frond', secondary: 'leaf' };
    case 'vegetables':
      return { primary: 'leaf', secondary: 'fruit' };
    case 'fruits':
      return { primary: 'fruit', secondary: 'leaf' };
    case 'herbs':
      return { primary: 'leaf', secondary: 'flower' };
    case 'vines':
      return { primary: 'leaf', secondary: 'flower' };
    case 'produce':
      return { primary: 'fruit', secondary: null };
  }
}

/**
 * Adapts any standalone NaturePropRecipe (all 231 botanical variants across 8 categories)
 * into a validated deterministic PlantGraph invariant to color overrides.
 */
export function adaptNaturePropToPlantGraph(input: NaturePropRecipe): PlantGraph {
  const recipe = parseNaturePropRecipe(input);
  const p = recipe.parameters;
  const stemRng = createStageRandom(recipe.seed, 'branches', `prop:${p.variant}`);
  const organRng = createStageRandom(recipe.seed, 'organs', `prop:${p.variant}`);

  const rootIds: string[] = [];
  const axes: BotanicalAxis[] = [];
  const organs: OrganAnchor[] = [];
  const { primary, secondary } = resolvePropOrganKinds(recipe.category);

  const spreadX = Math.max(0.08, p.width * 0.5);
  const spreadZ = Math.max(0.08, p.depth * 0.5);
  const totalHeight = Math.max(0.12, p.height);
  const stemCount = Math.max(1, Math.min(12, Math.round(2 + p.detailCount * 0.45)));
  const baseRadius = Math.max(0.004, Math.min(0.055, Math.min(spreadX, totalHeight) * 0.06));
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let stemIndex = 0; stemIndex < stemCount; stemIndex++) {
    const stemId = createDeterministicNodeId(null, 'axis', stemIndex);
    rootIds.push(stemId);

    const azimuth = stemIndex * goldenAngle + (stemRng() - 0.5) * 0.45 * p.irregularity;
    const radialFraction = stemCount === 1 ? 0 : 0.16 + 0.72 * Math.sqrt((stemIndex + 0.5) / stemCount);
    const tipX = Math.cos(azimuth) * spreadX * radialFraction * (0.7 + 0.4 * p.formFactor);
    const tipZ = Math.sin(azimuth) * spreadZ * radialFraction * (0.7 + 0.4 * p.formFactor);
    const tipY = Math.max(0.08, totalHeight * (0.68 + stemRng() * 0.32));

    axes.push({
      id: stemId,
      parentId: null,
      order: 0,
      points: new Float32Array([
        tipX * 0.06, 0, tipZ * 0.06,
        tipX * 0.44, tipY * 0.52, tipZ * 0.44,
        tipX, tipY, tipZ,
      ]),
      radii: new Float32Array([
        baseRadius,
        Math.max(0.0025, baseRadius * 0.62),
        Math.max(0.0018, baseRadius * 0.28),
      ]),
      age: 0.72,
      stiffness: recipe.category === 'grasses' ? 0.32 : recipe.category === 'fruits' ? 0.76 : 0.54,
    });

    const primaryScale = Math.max(0.015, Math.min(spreadX, totalHeight) * 0.24);
    organs.push({
      id: createDeterministicNodeId(stemId, primary, 0),
      axisId: stemId,
      kind: primary,
      t: 0.88,
      orientation: quaternionFromYawPitch(organRng() * Math.PI * 2, (organRng() - 0.5) * 0.55),
      scale: primaryScale,
    });

    if (secondary) {
      const secondaryCount = Math.max(1, Math.min(4, Math.round(1 + p.accentFactor * 2.5)));
      for (let secIndex = 0; secIndex < secondaryCount; secIndex++) {
        const t = 0.32 + (secIndex / Math.max(1, secondaryCount)) * 0.48;
        organs.push({
          id: createDeterministicNodeId(stemId, secondary, secIndex),
          axisId: stemId,
          kind: secondary,
          t,
          orientation: quaternionFromYawPitch(organRng() * Math.PI * 2, (organRng() - 0.5) * 0.75),
          scale: Math.max(0.012, primaryScale * 0.82),
        });
      }
    }
  }

  return {
    speciesId: `${recipe.category}:${p.variant}`,
    seed: recipe.seed,
    rootIds,
    axes,
    organs,
  };
}
