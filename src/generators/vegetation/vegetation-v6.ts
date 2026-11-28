import {
  addVectors,
  dotProduct,
  rotateVectorAroundY,
  scaleVector,
  subtractVectors,
} from '../../core/geometry/vector';
import { createAssetRandom, deriveAssetSeed } from '../../model/assets/seed';
import { flowerDefaultsV5 } from '../../model/assets/tree';
import type { TreeRecipe } from '../../model/assets/tree';
import { generateVegetationV4 } from './vegetation-v4';
import { batch, corolla, individualCards, pedicel, planCluster } from './vegetation-v5';
import type { FlowerAnchor, FlowerMesh, SprayAnchor, Vector } from './vegetation-v5';

export interface BakeView {
  right: Vector;
  up: Vector;
  forward: Vector;
}

export interface BakeSource {
  meshes: FlowerMesh[];
  center: Vector;
  width: number;
  height: number;
  depth: number;
  view: BakeView;
  tile: number;
}

interface ClusterTemplate {
  flowers: FlowerAnchor[];
  meshes: FlowerMesh[];
  center: Vector;
  span: number;
}

export const clusterViews: readonly BakeView[] = [
  { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] },
  { right: [0, 0, -1], up: [0, 1, 0], forward: [1, 0, 0] },
  { right: [1, 0, 0], up: [0, 0, -1], forward: [0, 1, 0] },
];

const sideView: BakeView = { right: [1, 0, 0], up: [0, 0, 1], forward: [0, -1, 0] };
const TILE_INSET = 0.025;

export function bakedUV(tile: number, u: number, v: number): [number, number] {
  return [
    ((tile % 4) + TILE_INSET + u * (1 - 2 * TILE_INSET)) / 4,
    1 - (Math.floor(tile / 4) + 1 - TILE_INSET - v * (1 - 2 * TILE_INSET)) / 4,
  ];
}

function measureMeshBounds(meshes: readonly FlowerMesh[]) {
  const lo: Vector = [Infinity, Infinity, Infinity];
  const hi: Vector = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.positions.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        lo[axis] = Math.min(lo[axis]!, mesh.positions[i + axis]!);
        hi[axis] = Math.max(hi[axis]!, mesh.positions[i + axis]!);
      }
    }
  }
  const center = scaleVector(addVectors(lo, hi), 0.5);
  const size = subtractVectors(hi, lo);
  return { center, size, span: Math.max(...size) * 1.04 };
}

function createReferenceRecipe(recipe: TreeRecipe): TreeRecipe {
  const stage = recipe.parameters.bloomStage;
  return {
    ...recipe,
    lod: 0,
    parameters: {
      ...recipe.parameters,
      health: 'healthy',
      flowerDensity: 1,
      bloomStage: stage === 'buds' || stage === 'fading' ? stage : 'bloom',
      flowerModel: 'corolla',
    },
  };
}

export function createClusterTemplates(recipe: TreeRecipe): ClusterTemplate[] {
  const source = createReferenceRecipe(recipe);
  return Array.from({ length: 3 }, (_, variant) => {
    const flowers = planCluster(source, { base: [0, 0, 0], angle: 0, id: `bake-v6-${variant}`, inner: false }, true);
    const petals = batch('corollas');
    const stems = batch('pedicels');
    for (const flower of flowers) {
      corolla(petals, flower, source, true);
      pedicel(stems, [0, 0, 0], flower.base, flower.diameter);
    }
    const meshes = [petals, stems];
    const bounds = measureMeshBounds(meshes);
    return { flowers, meshes, center: bounds.center, span: bounds.span };
  });
}

/** All projections are generated from the same corolla mesh used in the editor. */
export function createBakeSources(
  recipe: TreeRecipe,
  templates = createClusterTemplates(recipe),
): BakeSource[] {
  const result: BakeSource[] = [];
  templates.forEach((template, variant) => {
    clusterViews.forEach((view, index) => {
      result.push({
        meshes: template.meshes,
        center: template.center,
        width: template.span,
        height: template.span,
        depth: template.span,
        view,
        tile: variant * 4 + index,
      });
    });
  });

  const parameters = recipe.parameters;
  const source = createReferenceRecipe(recipe);
  for (let i = 0; i < 4; i++) {
    const isBud = i === 3;
    const mesh = batch('corollas');
    const flower: FlowerAnchor = {
      id: `single-${i}`,
      base: [0, 0, 0],
      direction: [0, 0, 1],
      diameter: 1,
      opening: parameters.bloomOpening ?? flowerDefaultsV5.bloomOpening,
      tubeRatio: parameters.tubeRatio ?? 1,
      rotation: i === 1 ? Math.PI / 5 : 0,
      tint: 1,
      bud: isBud,
      corolla: true,
    };
    corolla(mesh, flower, source, true);
    const bounds = measureMeshBounds([mesh]);
    const view = i < 2 ? clusterViews[0]! : sideView;
    const width = i < 2 ? Math.max(bounds.size[0], bounds.size[1]) * 1.04 : bounds.size[0] * 1.04;
    const height = i < 2 ? width : bounds.size[2] * 1.04;
    result.push({
      meshes: [mesh],
      center: [...bounds.center],
      width,
      height,
      depth: bounds.span,
      view,
      tile: 12 + i,
    });
  }
  return result;
}

function appendClusterCard(
  mesh: FlowerMesh,
  template: ClusterTemplate,
  spray: SprayAnchor,
  variant: number,
  viewIndex: number,
): void {
  const view = clusterViews[viewIndex]!;
  const right = rotateVectorAroundY(view.right, spray.angle);
  const up = rotateVectorAroundY(view.up, spray.angle);
  const normal = rotateVectorAroundY(view.forward, spray.angle);
  const center = addVectors(spray.base, rotateVectorAroundY(template.center, spray.angle));
  const start = mesh.positions.length / 3;

  for (let i = 0; i <= 1; i++) {
    for (let j = 0; j <= 1; j++) {
      const point = addVectors(
        center,
        addVectors(scaleVector(right, (j - 0.5) * template.span), scaleVector(up, (i - 0.5) * template.span)),
      );
      mesh.positions.push(...point);
      mesh.normals.push(...normal);
      mesh.uvs.push(...bakedUV(variant * 4 + viewIndex, j, i));
      mesh.colors.push(1, 1, 1);
      mesh.weights.push(0.10 + 0.22 * Math.max(0, Math.min(1, (point[1] - spray.base[1]) / template.span)));
    }
  }
  mesh.indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
}

export function generateVegetationV6(recipe: TreeRecipe) {
  const anchors: SprayAnchor[] = [];
  let ground = 0;
  const woodAndLeaves = generateVegetationV4(recipe, {
    spray(base, angle, _radius, id, inner) {
      anchors.push({ base: [...base], angle, id, inner });
    },
    ground(offset) {
      ground = offset;
    },
  });

  const parameters = recipe.parameters;
  const stage = parameters.bloomStage ?? (parameters.ornamental ? 'bloom' : 'foliage');
  const mode = parameters.flowerModel ?? 'hybrid';
  const hasFlowers = parameters.health !== 'dead' && stage !== 'bare' && stage !== 'foliage' && (parameters.flowerDensity ?? 0.85) > 0;
  const templates = hasFlowers ? createClusterTemplates(recipe) : [];

  const cards = batch('flowers');
  const corollas = batch('corollas');
  const stems = batch('pedicels');
  const flowerAnchors: FlowerAnchor[] = [];
  let clusterCount = 0;
  let corollaCount = 0;
  let bakedClusters = 0;
  const useBake = mode === 'baked' || (mode === 'hybrid' && recipe.lod > 0);
  const acceptedBases: Vector[] = [];

  if (hasFlowers) {
    for (const spray of anchors) {
      const rng = createAssetRandom(deriveAssetSeed(recipe.seed, `v6-placement/${spray.id}`));
      const chance =
        (parameters.flowerDensity ?? 0.85)
        * (stage === 'buds' ? 0.72 : stage === 'fading' ? 0.42 : 1)
        * (parameters.health === 'dry' ? 0.6 : 1)
        * (spray.inner ? 0.55 : 0.92);
      if (rng() >= chance) continue;

      if (recipe.generatorVersion >= 9) {
        const minimumDistance = (parameters.clusterSpread ?? 0.28) * (parameters.crownGap ?? 0.30) * 1.8;
        if (acceptedBases.some(base => Math.hypot(...subtractVectors(base, spray.base)) < minimumDistance)) continue;
        acceptedBases.push(spray.base);
      }

      const variant = Math.floor(rng() * templates.length);
      const template = templates[variant]!;
      clusterCount++;

      for (const local of template.flowers) {
        const flower: FlowerAnchor = {
          ...local,
          id: `${spray.id}/${local.id}`,
          base: addVectors(spray.base, rotateVectorAroundY(local.base, spray.angle)),
          direction: rotateVectorAroundY(local.direction, spray.angle),
        };
        flower.corolla = !useBake && (mode === 'corolla' || (mode === 'hybrid' && rng() < (parameters.corollaFraction ?? 0.15)));
        flowerAnchors.push({ ...flower, base: subtractVectors(flower.base, [0, ground, 0]) });
        if (useBake) continue;
        pedicel(stems, spray.base, flower.base, flower.diameter);
        if (flower.corolla) {
          corolla(corollas, flower, recipe);
          corollaCount++;
        } else {
          individualCards(cards, flower, recipe, (tile, u, v) => bakedUV(12 + tile, u, v));
        }
      }

      if (useBake) {
        bakedClusters++;
        const viewCount = recipe.lod === 2 ? 2 : 3;
        for (let view = 0; view < viewCount; view++) {
          appendClusterCard(cards, template, spray, variant, view);
        }
      }
    }
  }

  const floralMeshes = [stems, cards, corollas].filter(mesh => mesh.indices.length > 0);
  for (const mesh of floralMeshes) {
    for (let i = 1; i < mesh.positions.length; i += 3) {
      mesh.positions[i] = mesh.positions[i]! - ground;
    }
  }
  const focus = flowerAnchors.reduce<FlowerAnchor | undefined>(
    (best, flower) => (!best || dotProduct(flower.base, flower.base) > dotProduct(best.base, best.base) ? flower : best),
    undefined,
  );
  return {
    meshes: [...woodAndLeaves, ...floralMeshes],
    flowerStats: { flowerCount: flowerAnchors.length, clusterCount, corollaCount, bakedClusters },
    flowerAnchors,
    flowerFocus: focus?.base,
  };
}
