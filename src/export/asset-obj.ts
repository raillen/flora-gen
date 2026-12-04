import type { Group } from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import type { AquaticRecipe } from '../model/assets/aquatic';
import type { NaturePropRecipe } from '../model/assets/nature-prop';
import type { ShrubRecipe } from '../model/assets/shrub';
import type { TreeRecipe } from '../model/assets/tree';

export function serializeAssetObject(group: Group): string {
  group.updateMatrixWorld(true);
  return new OBJExporter().parse(group);
}

export function serializeAssetRecipe(recipe: TreeRecipe | ShrubRecipe | AquaticRecipe | NaturePropRecipe): string {
  return `${JSON.stringify(recipe, null, 2)}\n`;
}

export function serializeTreeRecipe(recipe: TreeRecipe): string {
  return serializeAssetRecipe(recipe);
}
