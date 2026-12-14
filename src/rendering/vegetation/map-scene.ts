import * as Three from 'three';
import {
  generateCapsuleCollidersFromGraph,
  transformCapsuleColliders,
  type CapsuleCollider,
} from '../../core/botany/colliders';
import { resolveEffectiveTreeRecipe } from '../../core/botany/growth-simulation';
import { createNaturePropAsset } from '../../generators/props/nature-prop-mesh';
import { generateDeciduousTree } from '../../generators/vegetation/deciduous-tree';
import type { VegetationTextureFactory, VegetationTextureKind } from '../../generators/vegetation/deciduous-tree';
import {
  adaptNaturePropToPlantGraph,
  adaptShrubRecipeToPlantGraph,
  adaptTreeRecipeToPlantGraph,
} from '../../generators/vegetation/plant-graph-adapters';
import { generateShrubAsset } from '../../generators/vegetation/shrub-asset';
import { getMapAssetKey } from '../../model/assets/biome-composer';
import type { MapAssetRef, MapCompositionRecipe, MapPlacement, MapStyle } from '../../model/assets/biome-composer';
import type { AssetLod } from '../../model/assets/contract';
import { createNaturePropRecipe, getNaturePropSubtypes } from '../../model/assets/nature-prop';
import { createBotanicalShrubRecipe } from '../../model/assets/shrub';
import {
  createTreeRecipe,
  ornamentalPresets,
  parseTreeRecipe,
  treePresets,
} from '../../model/assets/tree';
import type { EnvironmentalCondition, TreeRecipe } from '../../model/assets/tree';
import { createNaturePropTextureBundle } from '../props/prop-pbr';
import { createTreePbrBundle } from './botanical-textures-v4';
import { createMapGround } from './map-ground';
import type { MapGroundHandle } from './map-ground';
import { createPbrTexturePack } from './material-overrides';
import { createShrubMaterialProvider } from './shrub-v3-material';

interface CachedPrototype {
  readonly group: Three.Group;
  readonly radius: number;
  readonly triangles: number;
  readonly meshes: number;
  readonly capsules: readonly CapsuleCollider[];
  setWind(time: number, strength: number, direction: number): void;
  dispose(): void;
}

interface PlacedNode {
  readonly id: number;
  readonly prototypeKey: string;
  readonly node: Three.Group;
  placement: MapPlacement;
}

export interface MapSceneStats {
  readonly plants: number;
  readonly triangles: number;
  readonly meshes: number;
}

function countGroupGeometry(group: Three.Object3D): { triangles: number; meshes: number; radius: number } {
  let triangles = 0;
  let meshes = 0;
  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    meshes++;
    const geom = object.geometry;
    triangles += geom.index ? geom.index.count / 3 : (geom.attributes.position?.count ?? 0) / 3;
  });
  const box = new Three.Box3().setFromObject(group);
  const size = box.getSize(new Three.Vector3());
  const radius = Math.max(0.35, Math.hypot(size.x, size.z) * 0.5);
  return { triangles: Math.round(triangles), meshes, radius };
}

function buildTreePrototype(
  asset: Extract<MapAssetRef, { kind: 'tree' }>,
  style: MapStyle,
  lod: AssetLod,
  condition?: EnvironmentalCondition,
  forestAgeYears?: number,
): CachedPrototype {
  const base = createTreeRecipe(asset.species, `MAP-TREE-${asset.ornamental ?? asset.species}`);
  const preset = treePresets[asset.species];
  const isOrnamental = asset.ornamental && (ornamentalPresets as readonly string[]).includes(asset.ornamental);
  const effectiveLod: AssetLod = isOrnamental ? Math.min(lod, 1) as AssetLod : lod === 0 ? 1 : 2;
  const recipe: TreeRecipe = parseTreeRecipe({
    ...base,
    generatorVersion: 10,
    style: style === 'cartoon' ? 'cartoon' : 'faceted',
    lod: effectiveLod,
    parameters: {
      ...base.parameters,
      ...preset,
      species: asset.species,
      leafDensity: 1,
      ...(condition && condition !== 'none' ? { condition } : {}),
      ...(forestAgeYears && forestAgeYears > 0 ? { growthYears: forestAgeYears } : {}),
      ...(isOrnamental
        ? {
            ornamental: asset.ornamental,
            bloomStage: 'bloom' as const,
            flowerModel: lod === 0 ? ('corolla' as const) : ('baked' as const),
            flowerDensity: 1,
            flowerScale: 1.32,
          }
        : {}),
    },
  });

  const { effectiveRecipe } = resolveEffectiveTreeRecipe(recipe);
  const capsules = generateCapsuleCollidersFromGraph(adaptTreeRecipeToPlantGraph(effectiveRecipe), {
    maxLimbCapsules: 4,
    trunkSegments: 2,
  });

  if (style === 'cartoon') {
    const generated = generateDeciduousTree(recipe);
    const stats = countGroupGeometry(generated.group);
    return {
      group: generated.group,
      radius: stats.radius,
      triangles: stats.triangles,
      meshes: stats.meshes,
      capsules,
      setWind: (time, strength, direction) => generated.setWind(time, strength, direction),
      dispose: () => generated.dispose(),
    };
  }

  const bundle = createTreePbrBundle(recipe, 256);
  const barkPack = createPbrTexturePack('bark', bundle.bark, true);
  const foliagePack = createPbrTexturePack('foliage', bundle.foliage, false);
  const flowerPack = createPbrTexturePack('flowers', bundle.flowers, false);

  const factory: VegetationTextureFactory = (kind: VegetationTextureKind) => {
    switch (kind) {
      case 'bark': return barkPack.textures.albedo;
      case 'normal': return barkPack.textures.normal;
      case 'roughness': return barkPack.textures.roughness;
      case 'barkAo': return barkPack.textures.ao;
      case 'foliage': return foliagePack.textures.albedo;
      case 'foliageNormal': return foliagePack.textures.normal;
      case 'foliageRoughness': return foliagePack.textures.roughness;
      case 'foliageAo': return foliagePack.textures.ao;
      case 'flowers': return flowerPack.textures.albedo;
      case 'flowerNormal': return flowerPack.textures.normal;
      case 'flowerRoughness': return flowerPack.textures.roughness;
      case 'flowerAo': return flowerPack.textures.ao;
    }
  };

  const generated = generateDeciduousTree(recipe, factory);
  const stats = countGroupGeometry(generated.group);
  return {
    group: generated.group,
    radius: stats.radius,
    triangles: stats.triangles,
    meshes: stats.meshes,
    capsules,
    setWind: (time, strength, direction) => generated.setWind(time, strength, direction),
    dispose() {
      generated.dispose();
      barkPack.dispose();
      foliagePack.dispose();
      flowerPack.dispose();
    },
  };
}

function buildShrubPrototype(
  asset: Extract<MapAssetRef, { kind: 'shrub' }>,
  style: MapStyle,
  lod: AssetLod,
): CachedPrototype {
  const provider = createShrubMaterialProvider();
  const base = createBotanicalShrubRecipe(asset.shrubType, `MAP-SHRUB-${asset.shrubType}`, style);
  const recipe = {
    ...base,
    lod,
    parameters: {
      ...base.parameters,
      stage: asset.shrubType === 'azalea' || asset.shrubType === 'hydrangea' ? ('bloom' as const) : ('foliage' as const),
    },
  };
  const capsules = generateCapsuleCollidersFromGraph(adaptShrubRecipeToPlantGraph(recipe), {
    maxLimbCapsules: 2,
    trunkSegments: 1,
  });
  const generated = generateShrubAsset(recipe, provider);
  const stats = countGroupGeometry(generated.group);
  return {
    group: generated.group,
    radius: stats.radius,
    triangles: stats.triangles,
    meshes: stats.meshes,
    capsules,
    setWind: (time, strength, direction) => generated.setWind(time, strength, direction),
    dispose: () => generated.dispose(),
  };
}

function buildPropPrototype(
  asset: Extract<MapAssetRef, { kind: 'prop' }>,
  style: MapStyle,
  lod: AssetLod,
): CachedPrototype {
  const base = createNaturePropRecipe(asset.variant, `MAP-PROP-${asset.variant}`, style);
  const defaultSubType = asset.subType ?? getNaturePropSubtypes(asset.variant)[0]?.id;
  const recipe = {
    ...base,
    lod,
    parameters: {
      ...base.parameters,
      ...(defaultSubType ? { subType: defaultSubType } : {}),
    },
  };
  const capsules = generateCapsuleCollidersFromGraph(adaptNaturePropToPlantGraph(recipe), {
    maxLimbCapsules: 0,
    trunkSegments: 1,
  }).slice(0, 1);

  if (style === 'cartoon') {
    const generated = createNaturePropAsset(recipe);
    const stats = countGroupGeometry(generated.group);
    return {
      group: generated.group,
      radius: stats.radius,
      triangles: stats.triangles,
      meshes: stats.meshes,
      capsules,
      setWind: (time, strength, direction) => generated.setWind(time, strength, direction),
      dispose: () => generated.dispose(),
    };
  }

  const bundle = createNaturePropTextureBundle(recipe, ['surface', 'foliage', 'petals', 'soil'], 512);
  const generated = createNaturePropAsset(recipe, slot => bundle.getTextureSet(slot));
  const stats = countGroupGeometry(generated.group);
  return {
    group: generated.group,
    radius: stats.radius,
    triangles: stats.triangles,
    meshes: stats.meshes,
    capsules,
    setWind: (time, strength, direction) => generated.setWind(time, strength, direction),
    dispose() {
      generated.dispose();
      bundle.dispose();
    },
  };
}

export function createMapScene() {
  const root = new Three.Group();
  root.name = 'flora-map-scene';

  const groundHost = new Three.Group();
  groundHost.name = 'map-ground-host';
  const plantsRoot = new Three.Group();
  plantsRoot.name = 'map-plants';
  root.add(groundHost, plantsRoot);

  const selectionRingMaterial = new Three.MeshBasicMaterial({
    color: 0x16a34a,
    side: Three.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const selectionRing = new Three.Mesh(new Three.RingGeometry(0.88, 1, 48), selectionRingMaterial);
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.025;
  selectionRing.visible = false;
  selectionRing.renderOrder = 4;
  selectionRing.name = 'map-selection-ring';

  const hoverRingMaterial = new Three.MeshBasicMaterial({
    color: 0x0ea5e9,
    side: Three.DoubleSide,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const hoverRing = new Three.Mesh(new Three.RingGeometry(0.72, 0.92, 40), hoverRingMaterial);
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.03;
  hoverRing.visible = false;
  hoverRing.renderOrder = 5;
  hoverRing.name = 'map-hover-ring';

  const prototypes = new Map<string, CachedPrototype>();
  const placedNodes = new Map<number, PlacedNode>();

  let currentGround: MapGroundHandle | undefined;
  let currentGroundKey = '';
  let currentStyle: MapStyle = 'stylized';
  let currentLod: AssetLod = 1;
  let selectedId = 0;
  let wireframeEnabled = false;

  function applyWireframeToObject(object: Three.Object3D, enabled: boolean): void {
    object.traverse(child => {
      if (!(child instanceof Three.Mesh)) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const mat of materials) {
        if ('wireframe' in mat) {
          (mat as Three.MeshStandardMaterial).wireframe = enabled;
        }
      }
    });
  }

  function getOrBuildPrototype(
    asset: MapAssetRef,
    style: MapStyle,
    lod: AssetLod,
    condition?: EnvironmentalCondition,
    forestAgeYears?: number,
  ): { key: string; proto: CachedPrototype } {
    const envSuffix =
      asset.kind === 'tree'
        ? `:${condition ?? 'none'}:${forestAgeYears ?? 0}`
        : '';
    const key = `${getMapAssetKey(asset)}:${style}:${lod}${envSuffix}`;
    const existing = prototypes.get(key);
    if (existing) return { key, proto: existing };

    const built =
      asset.kind === 'tree'
        ? buildTreePrototype(asset, style, lod, condition, forestAgeYears)
        : asset.kind === 'shrub'
          ? buildShrubPrototype(asset, style, lod)
          : buildPropPrototype(asset, style, lod);

    if (wireframeEnabled) applyWireframeToObject(built.group, true);
    prototypes.set(key, built);
    return { key, proto: built };
  }

  function pruneUnusedPrototypes(activeKeys: ReadonlySet<string>): void {
    for (const [key, proto] of prototypes) {
      if (!activeKeys.has(key)) {
        proto.dispose();
        prototypes.delete(key);
      }
    }
  }

  function updateSelectionRing(): void {
    const item = placedNodes.get(selectedId);
    if (!item) {
      selectionRing.visible = false;
      return;
    }
    const proto = prototypes.get(item.prototypeKey);
    const radius = Math.max(0.42, (proto?.radius ?? 0.65) * item.placement.scale * 0.92);
    selectionRing.visible = true;
    selectionRing.position.set(item.placement.x, 0.025, item.placement.z);
    selectionRing.scale.set(radius, radius, 1);
  }

  function syncGround(recipe: MapCompositionRecipe): void {
    const nextKey = recipe.showGround ? `${recipe.groundTheme}:${recipe.plotRadius}:${recipe.style}` : 'none';
    if (nextKey === currentGroundKey) return;
    if (currentGround) {
      groundHost.remove(currentGround.group);
      currentGround.dispose();
      currentGround = undefined;
    }
    currentGroundKey = nextKey;
    if (recipe.showGround) {
      currentGround = createMapGround(recipe.groundTheme, recipe.plotRadius, recipe.style);
      if (wireframeEnabled) applyWireframeToObject(currentGround.group, true);
      groundHost.add(currentGround.group);
    }
  }

  function sync(recipe: MapCompositionRecipe): MapSceneStats {
    const styleOrLodChanged = recipe.style !== currentStyle || recipe.lod !== currentLod;
    currentStyle = recipe.style;
    currentLod = recipe.lod;

    syncGround(recipe);

    const incomingIds = new Set(recipe.placements.map(p => p.id));
    for (const [id, existing] of placedNodes) {
      if (styleOrLodChanged || !incomingIds.has(id)) {
        plantsRoot.remove(existing.node);
        placedNodes.delete(id);
      }
    }

    const activeProtoKeys = new Set<string>();
    let totalTriangles = 0;
    let totalMeshes = 0;

    for (const placement of recipe.placements) {
      const { key, proto } = getOrBuildPrototype(
        placement.asset,
        recipe.style,
        recipe.lod,
        recipe.environmentCondition,
        recipe.forestAgeYears,
      );
      activeProtoKeys.add(key);

      let entry = placedNodes.get(placement.id);
      if (entry && entry.prototypeKey !== key) {
        plantsRoot.remove(entry.node);
        placedNodes.delete(placement.id);
        entry = undefined;
      }

      if (!entry) {
        // Clone scene graph nodes only; geometries & PBR textures stay shared on the cached prototype
        const node = proto.group.clone(true);
        node.name = `map-plant-${placement.id}`;
        node.userData.mapPlantId = placement.id;
        node.traverse(child => {
          child.userData.mapPlantId = placement.id;
        });
        plantsRoot.add(node);
        entry = { id: placement.id, prototypeKey: key, node, placement };
        placedNodes.set(placement.id, entry);
      }

      entry.placement = placement;
      entry.node.position.set(placement.x, 0, placement.z);
      entry.node.rotation.set(0, Three.MathUtils.degToRad(placement.rotation), 0);
      entry.node.scale.setScalar(placement.scale);

      totalTriangles += proto.triangles;
      totalMeshes += proto.meshes;
    }

    pruneUnusedPrototypes(activeProtoKeys);
    selectedId = recipe.selectedId;
    updateSelectionRing();

    return {
      plants: placedNodes.size,
      triangles: totalTriangles,
      meshes: totalMeshes,
    };
  }

  function select(id: number): void {
    selectedId = id;
    updateSelectionRing();
  }

  function move(id: number, x: number, z: number): void {
    const entry = placedNodes.get(id);
    if (!entry) return;
    entry.placement = { ...entry.placement, x, z };
    entry.node.position.set(x, 0, z);
    updateSelectionRing();
  }

  function setHoverMarker(x: number, z: number, visible: boolean, radius = 0.65): void {
    hoverRing.visible = visible;
    if (!visible) return;
    hoverRing.position.set(x, 0.03, z);
    hoverRing.scale.set(radius, radius, 1);
  }

  function setWind(time: number, strength: number, direction: number): void {
    for (const proto of prototypes.values()) {
      proto.setWind(time, strength, direction);
    }
  }

  function setWireframe(enabled: boolean): void {
    wireframeEnabled = enabled;
    for (const proto of prototypes.values()) {
      applyWireframeToObject(proto.group, enabled);
    }
    if (currentGround) applyWireframeToObject(currentGround.group, enabled);
  }

  function getStats(): MapSceneStats {
    let triangles = 0;
    let meshes = 0;
    for (const entry of placedNodes.values()) {
      const proto = prototypes.get(entry.prototypeKey);
      if (proto) {
        triangles += proto.triangles;
        meshes += proto.meshes;
      }
    }
    return { plants: placedNodes.size, triangles, meshes };
  }

  function getSceneColliders(): readonly CapsuleCollider[] {
    const result: CapsuleCollider[] = [];
    for (const entry of placedNodes.values()) {
      const proto = prototypes.get(entry.prototypeKey);
      if (!proto || proto.capsules.length === 0) continue;
      const worldCapsules = transformCapsuleColliders(proto.capsules, {
        x: entry.placement.x,
        z: entry.placement.z,
        rotationYRadians: Three.MathUtils.degToRad(entry.placement.rotation),
        scale: entry.placement.scale,
        idPrefix: `plant-${entry.id}`,
      });
      result.push(...worldCapsules);
    }
    return result;
  }

  function dispose(): void {
    for (const entry of placedNodes.values()) {
      plantsRoot.remove(entry.node);
    }
    placedNodes.clear();
    for (const proto of prototypes.values()) {
      proto.dispose();
    }
    prototypes.clear();
    if (currentGround) {
      groundHost.remove(currentGround.group);
      currentGround.dispose();
      currentGround = undefined;
    }
    selectionRing.geometry.dispose();
    selectionRingMaterial.dispose();
    hoverRing.geometry.dispose();
    hoverRingMaterial.dispose();
  }

  return {
    root,
    plantsRoot,
    selectionRing,
    hoverRing,
    sync,
    select,
    move,
    setHoverMarker,
    setWind,
    setWireframe,
    getStats,
    getSceneColliders,
    dispose,
  };
}
