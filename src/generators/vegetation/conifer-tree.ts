import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import type { TreeRecipe } from '../../model/assets/tree';
import { generateProcThreeTree } from './procthreetree-canopy';

export type ConiferMesh = PlantMeshBuffers<'bark' | 'foliage'>;

export interface ConiferBuildResult {
  meshes: ConiferMesh[];
  flowerStats: { flowerCount: number; clusterCount: number; corollaCount: number; bakedClusters: number };
  flowerAnchors: never[];
  flowerFocus: undefined;
}

/**
 * Generates all conifer species (pine, spruce, cypress, araucaria, sequoia, cedar)
 * via the ported ProcThreeTree 4-level woody skeleton, feathered needle shoots, and voxel canopy AO.
 */
export function generateConiferTree(recipe: TreeRecipe): ConiferBuildResult {
  const result = generateProcThreeTree(recipe);
  return {
    meshes: result.meshes,
    flowerStats: { flowerCount: 0, clusterCount: 0, corollaCount: 0, bakedClusters: 0 },
    flowerAnchors: [],
    flowerFocus: undefined,
  };
}
