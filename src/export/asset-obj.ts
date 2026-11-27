import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import type { Group } from 'three';
import type { TreeRecipe } from '../model/assets/tree';

export function serializeAssetObject(group:Group){
  group.updateMatrixWorld(true);
  return new OBJExporter().parse(group);
}
export function serializeTreeRecipe(recipe:TreeRecipe){
  return JSON.stringify(recipe,null,2)+'\n';
}
