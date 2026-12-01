import * as Three from 'three';
import { parseShrubRecipe } from '../../model/assets/shrub';
import type { ShrubRecipe } from '../../model/assets/shrub';
import type { AssetMetadata, VectorTuple } from '../../model/assets/tree';
import { createTreeRecipe } from '../../model/assets/tree';
import { populateTreeV3 } from './deciduous-tree';
import { generateShrubGeometry } from './shrub';
import type { SprayAtlas } from './shrub-spray';
import { generateBotanicalShrubV3 } from './shrub-v3';
import { deformVegetation } from './vegetation-v3';

export interface ShrubMaterialProvider {
  configureBoxwoodLeaf(material: Three.MeshStandardMaterial, gloss: number): void;
  createShrubV3Material(recipe: ShrubRecipe, slotName: string, sprayAtlas?: SprayAtlas): Three.Material;
  disposeMaterial(material: Three.Material): void;
}

const toVectorTuple = (vector: Three.Vector3): VectorTuple => [vector.x, vector.y, vector.z];

function defaultDisposeMaterial(material: Three.Material): void {
  if (material instanceof Three.MeshStandardMaterial) {
    for (const texture of new Set([material.map, material.bumpMap, material.normalMap, material.roughnessMap, material.aoMap])) {
      texture?.dispose();
    }
  }
  if (material instanceof Three.MeshToonMaterial) {
    material.map?.dispose();
    material.gradientMap?.dispose();
  }
  material.dispose();
}

export function generateShrubAsset(input: ShrubRecipe, materials?: ShrubMaterialProvider) {
  const recipe = parseShrubRecipe(input);
  const group = new Three.Group();
  group.name = `Shrub_${recipe.parameters.type}`;

  // The existing rendering adapter consumes shared mesh buffers only; it does not generate a tree.
  const renderSettings = {
    ...createTreeRecipe(),
    style: recipe.style === 'stylized' ? ('cartoon' as const) : recipe.style,
    styleOptions: recipe.styleOptions,
  };
  const botanical = recipe.generatorVersion === 3 ? generateBotanicalShrubV3(recipe) : undefined;
  const wind = populateTreeV3(group, renderSettings, undefined, {
    meshes: botanical?.meshes ?? generateShrubGeometry(recipe),
    flowerStats: undefined,
    flowerFocus: undefined,
  });

  const disposeMaterial = materials?.disposeMaterial ?? defaultDisposeMaterial;

  if (recipe.generatorVersion === 2 && materials) {
    group.traverse(object => {
      if (object instanceof Three.Mesh && object.material instanceof Three.MeshStandardMaterial) {
        if (object.name === 'foliage') {
          materials.configureBoxwoodLeaf(object.material, recipe.boxwood?.leafGloss ?? 0.35);
        } else {
          object.material.roughness = 0.92;
        }
      }
    });
  }

  if (recipe.generatorVersion === 3 && materials) {
    group.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const oldMaterial = object.material;
      const nextMaterial = materials.createShrubV3Material(recipe, object.name, botanical?.sprayAtlas);
      nextMaterial.name = object.name;
      object.material = nextMaterial;
      if (nextMaterial instanceof Three.MeshStandardMaterial && nextMaterial.map && nextMaterial.alphaTest > 0) {
        object.customDepthMaterial = new Three.MeshDepthMaterial({
          depthPacking: Three.RGBADepthPacking,
          map: nextMaterial.map,
          alphaTest: nextMaterial.alphaTest,
          side: Three.DoubleSide,
        });
      }
      for (const material of [oldMaterial].flat()) {
        disposeMaterial(material);
      }
    });
  }

  const box = new Three.Box3().setFromObject(group);
  const size = box.getSize(new Three.Vector3());
  const metadata: AssetMetadata = {
    dimensions: toVectorTuple(size),
    pivot: [0, 0, 0],
    bounds: { min: toVectorTuple(box.min), max: toVectorTuple(box.max) },
    connectors: [
      { id: 'ground', type: 'surface', position: [0, 0, 0], rotation: [0, 0, 0], compatibleTags: ['soil', 'terrain', 'planter'] },
    ],
    supportSurfaces: [],
    collisionBounds: [{ min: toVectorTuple(box.min), max: toVectorTuple(box.max) }],
    materialSlots: group.children.map(child => child.name),
    lodLevels: [0, 1, 2],
    styleTags: ['nature', 'shrub', recipe.style, recipe.parameters.type],
    exportSettings: { unitScale: 1 },
  };

  let triangles = 0;
  group.traverse(object => {
    if (object instanceof Three.Mesh) {
      triangles += (object.geometry.index?.count ?? object.geometry.getAttribute('position').count) / 3;
    }
  });

  return {
    group,
    metadata,
    triangles,
    recipe,
    sprayAtlas: botanical?.sprayAtlas,
    flowerFocus: undefined,
    setWind(time: number, strength: number, direction: number) {
      for (const mesh of wind) {
        if (recipe.generatorVersion === 3 && recipe.style === 'voxel') {
          mesh.live.set(mesh.rest);
          mesh.geometry.getAttribute('position').needsUpdate = true;
          continue;
        }
        deformVegetation(mesh.rest, mesh.weights, mesh.live, size.y, time, strength, direction);
        mesh.geometry.getAttribute('position').needsUpdate = true;
      }
    },
    dispose() {
      group.traverse(object => {
        if (object instanceof Three.Mesh) {
          object.geometry.dispose();
          object.customDepthMaterial?.dispose();
          for (const material of [object.material].flat()) {
            disposeMaterial(material);
          }
        }
      });
    },
  };
}
