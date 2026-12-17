import * as Three from 'three';
import { resolveEffectiveTreeRecipe } from '../../core/botany/growth-simulation';
import { createAssetRandom } from '../../model/assets/seed';
import { parseTreeRecipe } from '../../model/assets/tree';
import type { AssetMetadata, TreeRecipe, VectorTuple } from '../../model/assets/tree';
import { generateCartoonTree } from './cartoon-tree';
import { applySurfaceConditionToTreeGroup } from './surface-deposition';
import { createTaperedSweep } from './sweep';
import { generateTreeMeshV2 } from './tree-mesh-v2';
import { buildTreeShape } from './tree-shape';
import type { CrownAnchor } from './tree-shape';
import { deformVegetation, generateVegetationV3 } from './vegetation-v3';
import { generateVegetationV4 } from './vegetation-v4';
import { generateVegetationV5 } from './vegetation-v5';
import { generateVegetationV6 } from './vegetation-v6';

const legacySeasonalPalettes = {
  spring: ['#6b9f45', '#93bd55', '#b3cb67'],
  summer: ['#39704d', '#528b54', '#7aa45c'],
  autumn: ['#a54d35', '#d78938', '#e2b64b'],
  winter: ['#77736a', '#8b8678', '#9d9581'],
} as const;

const legacyDryPalette = ['#817044', '#aa925d', '#bdad79'] as const;

class GeometryBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly uvs: number[] = [];
  private readonly indices: number[] = [];

  add(geometry: Three.BufferGeometry): void {
    const offset = this.positions.length / 3;
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const uvs = geometry.getAttribute('uv');
    for (let index = 0; index < positions.count; index++) {
      this.positions.push(positions.getX(index), positions.getY(index), positions.getZ(index));
      this.normals.push(normals.getX(index), normals.getY(index), normals.getZ(index));
      this.uvs.push(uvs?.getX(index) ?? 0, uvs?.getY(index) ?? 0);
    }
    const indices = geometry.index;
    for (let index = 0; index < (indices?.count ?? positions.count); index++) {
      this.indices.push(offset + (indices?.getX(index) ?? index));
    }
    geometry.dispose();
  }

  build(): Three.BufferGeometry | null {
    if (this.indices.length === 0) return null;
    const geometry = new Three.BufferGeometry();
    geometry.setAttribute('position', new Three.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Three.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('uv', new Three.Float32BufferAttribute(this.uvs, 2));
    geometry.setIndex(this.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function createCrownGeometry(anchor: CrownAnchor, detail: number): Three.BufferGeometry {
  const random = createAssetRandom(anchor.seed);
  const geometry = new Three.IcosahedronGeometry(1, detail);
  const phase = random() * Math.PI * 2;
  const positions = geometry.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const z = positions.getZ(index);
    // A continuous field gives coincident vertices identical displacement.
    const deformation =
      1 + 0.11 * Math.sin(x * 4.1 + y * 2.7 + phase) * Math.cos(z * 3.4 - phase) + 0.06 * Math.sin(y * 5.2 - z * 3.1);
    positions.setXYZ(index, x * deformation, y * deformation, z * deformation);
  }
  geometry.scale(anchor.scale.x, anchor.scale.y, anchor.scale.z);
  geometry.rotateY(phase);
  geometry.translate(anchor.position.x, anchor.position.y, anchor.position.z);
  geometry.computeVertexNormals();
  return geometry;
}

function appendBatch(
  group: Three.Group,
  batch: GeometryBatch,
  name: string,
  color: string,
  flatShading: boolean,
): void {
  const geometry = batch.build();
  if (!geometry) return;
  const material = new Three.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0, flatShading });
  material.name = name;
  const mesh = new Three.Mesh(geometry, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function toVectorTuple(vector: Three.Vector3): VectorTuple {
  return [vector.x, vector.y, vector.z];
}

function disposeMaterialResources(material: Three.Material): void {
  if (material instanceof Three.MeshStandardMaterial) {
    for (const texture of new Set([material.map, material.bumpMap, material.normalMap, material.roughnessMap, material.aoMap])) {
      texture?.dispose();
    }
  }
  material.dispose();
}

function populateLegacyTree(group: Three.Group, recipe: TreeRecipe): void {
  const parameters = recipe.parameters;
  const shape = buildTreeShape(recipe);
  const bark = new GeometryBatch();
  const leaves = [new GeometryBatch(), new GeometryBatch(), new GeometryBatch()];

  for (const [index, branch] of shape.branches.entries()) {
    if (recipe.lod === 2 && (branch.level >= 2 || (branch.level === 1 && index % 2 === 0))) continue;
    if (recipe.lod === 1 && branch.level === 3) continue;
    const sides = recipe.lod === 0 ? (branch.level === 0 ? 10 : 7) : recipe.lod === 1 ? 6 : 5;
    const segments = recipe.lod === 0 ? (branch.level === 0 ? 12 : 5) : recipe.lod === 1 ? 3 : branch.level === 0 ? 4 : 2;
    bark.add(createTaperedSweep(branch.points, branch.startRadius, branch.endRadius, segments, sides));
  }

  const hasLeaves = parameters.season !== 'winter' && parameters.health !== 'dead';
  if (hasLeaves) {
    const selected =
      recipe.lod === 2
        ? shape.crowns.filter((_, index) => index % 6 === 0 || index === shape.crowns.length - 1)
        : shape.crowns;
    for (const [index, anchor] of selected.entries()) {
      if (parameters.health === 'dry' && index % 3 === 0) continue;
      const detail = recipe.lod === 0 ? 1 : 0;
      const scale = recipe.lod === 2 ? anchor.scale.clone().multiplyScalar(1.24) : anchor.scale;
      leaves[anchor.tone]!.add(createCrownGeometry({ ...anchor, scale }, detail));
    }
  }

  const barkColor =
    parameters.species === 'birch'
      ? '#d6c9ae'
      : parameters.species === 'aspen'
        ? '#e2dfd5'
        : parameters.species === 'dragon-tree'
          ? '#b8b5ab'
          : parameters.species === 'olive'
            ? '#8a867c'
            : parameters.species === 'willow'
              ? '#786046'
              : parameters.species === 'charred-ashwood'
                ? '#282321'
                : parameters.species === 'dead-snag'
                  ? '#8f867a'
                  : parameters.species === 'japanese-maple'
                    ? '#7e7068'
                    : '#73513c';
  appendBatch(group, bark, 'bark', barkColor, false);
  const palette = parameters.health === 'dry' ? legacyDryPalette : legacySeasonalPalettes[parameters.season];
  leaves.forEach((batch, index) => appendBatch(group, batch, `foliage-${index}`, palette[index]!, true));
}

function populateTreeV2(group: Three.Group, recipe: TreeRecipe): void {
  for (const data of generateTreeMeshV2(recipe)) {
    const geometry = new Three.BufferGeometry();
    geometry.setAttribute('position', new Three.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('uv', new Three.Float32BufferAttribute(data.uvs, 2));
    geometry.setIndex(data.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const material = new Three.MeshStandardMaterial({
      color: data.color,
      roughness: 0.94,
      metalness: 0,
      flatShading: true,
      side: data.name === 'bark' ? Three.FrontSide : Three.DoubleSide,
    });
    material.name = data.name;
    const mesh = new Three.Mesh(geometry, material);
    mesh.name = data.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

interface WindMesh {
  geometry: Three.BufferGeometry;
  rest: Float32Array;
  live: Float32Array;
  weights: Float32Array;
}

export type VegetationTextureKind =
  | 'bark'
  | 'foliage'
  | 'flowers'
  | 'normal'
  | 'roughness'
  | 'barkAo'
  | 'foliageNormal'
  | 'foliageRoughness'
  | 'foliageAo'
  | 'flowerNormal'
  | 'flowerRoughness'
  | 'flowerAo';
export type VegetationTextureFactory = (kind: VegetationTextureKind) => Three.Texture | undefined;

type TreeMeshPayload =
  | ReturnType<typeof generateVegetationV5>
  | ReturnType<typeof generateVegetationV6>
  | ReturnType<typeof generateCartoonTree>;

function applyVegetationBacklighting(material: Three.MeshStandardMaterial, transmission: number): void {
  // Art-directed thin-surface backlighting and soft foliage rim scatter.
  material.emissiveIntensity *= 0.22;
  material.onBeforeCompile = shader => {
    shader.uniforms.vegetationTransmission = { value: transmission };
    shader.fragmentShader = `uniform float vegetationTransmission;\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        vec3 viewDirSss = normalize(vViewPosition);
        float backScatter = pow(clamp(dot(-viewDirSss, directionalLights[0].direction), 0.0, 1.0), 2.2);
        float wrapLight = max(0.0, dot(-normal, directionalLights[0].direction)) * 0.55 + 0.12;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * (wrapLight + backScatter * 0.85) * vegetationTransmission * 0.42;
      #endif`,
    );
  };
  material.customProgramCacheKey = () => `flora-vegetation-transmission-v11-${transmission.toFixed(2)}`;
}

export function populateTreeV3(
  group: Three.Group,
  recipe: TreeRecipe,
  createTexture?: VegetationTextureFactory,
  payload?: TreeMeshPayload,
): WindMesh[] {
  const windMeshes: WindMesh[] = [];
  const sourceMeshes =
    payload?.meshes ?? (recipe.generatorVersion === 4 ? generateVegetationV4(recipe) : generateVegetationV3(recipe));

  for (const data of sourceMeshes) {
    const geometry = new Three.BufferGeometry();
    const rest = new Float32Array(data.positions);
    const live = rest.slice();
    geometry.setAttribute('position', new Three.BufferAttribute(live, 3).setUsage(Three.DynamicDrawUsage));
    geometry.setAttribute('normal', new Three.Float32BufferAttribute(data.normals, 3));
    const uvAttr = new Three.Float32BufferAttribute(data.uvs, 2);
    geometry.setAttribute('uv', uvAttr);
    geometry.setAttribute('uv2', uvAttr);
    geometry.setAttribute('color', new Three.Float32BufferAttribute(data.colors, 3));
    geometry.setIndex(data.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const isFoliageCard = data.name === 'foliage' || data.name === 'flowers';
    const isCorolla = data.name === 'corollas';
    const isPedicel = data.name === 'pedicels';
    const isSolidStyle = recipe.style !== 'faceted';
    const map = isSolidStyle || isCorolla || isPedicel ? undefined : createTexture?.(data.name as 'bark' | 'foliage' | 'flowers');
    const customRoughness = recipe.parameters.surfaceRoughness;

    const baseColor = isSolidStyle || map || isCorolla || isPedicel ? '#ffffff' : isFoliageCard ? '#5d8a3f' : '#6c513b';
    const useVertexColors = true;

    const pedicelRoughness =
      recipe.parameters.species === 'jabuticaba'
        || recipe.parameters.species === 'plum-tree'
        || recipe.parameters.species === 'coffee-tree'
        || recipe.parameters.species === 'acai-tree'
        ? 0.18
        : recipe.parameters.species === 'peach'
          || recipe.parameters.species === 'cupuacu-tree'
          || recipe.parameters.species === 'durian-tree'
          || recipe.parameters.species === 'jackfruit-tree'
          || recipe.parameters.species === 'soursop-tree'
          || recipe.parameters.species === 'walnut-tree'
          ? 0.64
          : recipe.parameters.species === 'apple'
              || recipe.parameters.species === 'orange'
              || recipe.parameters.species === 'lemon'
              || recipe.parameters.species === 'mango'
              || recipe.parameters.species === 'pear-tree'
              || recipe.parameters.species === 'fig-tree'
              || recipe.parameters.species === 'lychee-tree'
              || recipe.parameters.species === 'starfruit-tree'
              || recipe.parameters.species === 'cocoa-tree'
              || recipe.parameters.species === 'bonsai'
            ? 0.32
            : 0.44;

    const material = new Three.MeshStandardMaterial({
      map: map ?? null,
      vertexColors: useVertexColors,
      color: baseColor,
      roughness: customRoughness ?? (isSolidStyle ? 0.82 : isPedicel ? pedicelRoughness : isCorolla ? 0.60 : isFoliageCard ? 0.68 : 0.90),
      metalness: 0,
      envMapIntensity: isPedicel ? (recipe.parameters.species === 'peach' ? 0.20 : recipe.parameters.species === 'jabuticaba' ? 0.55 : 0.34) : data.name === 'flowers' ? 0.20 : isFoliageCard ? 0.14 : isCorolla ? 0.24 : 0.22,
      side: isFoliageCard || isCorolla ? Three.DoubleSide : Three.FrontSide,
      alphaTest: isFoliageCard && map ? (data.name === 'flowers' ? 0.45 : 0.42) : 0,
      transparent: false,
    });

    if (!isFoliageCard && !isCorolla && !isPedicel && map) {
      if (recipe.generatorVersion >= 4) {
        material.normalMap = createTexture?.('normal') ?? null;
        material.normalScale.set(1.15, 1.15);
        material.roughnessMap = createTexture?.('roughness') ?? null;
        const barkAo = createTexture?.('barkAo');
        if (barkAo) {
          material.aoMap = barkAo;
          material.aoMapIntensity = 0.72;
        }
        material.roughness = customRoughness ?? 0.96;
      } else {
        material.bumpMap = map;
        material.bumpScale = 0.07;
      }
    }
    if (data.name === 'foliage' && map && !isSolidStyle) {
      const foliageNormal = createTexture?.('foliageNormal');
      if (foliageNormal) {
        material.normalMap = foliageNormal;
        material.normalScale.set(0.68, 0.68);
      }
      const foliageRough = createTexture?.('foliageRoughness');
      if (foliageRough) {
        material.roughnessMap = foliageRough;
        material.roughness = customRoughness ?? 0.92;
      }
      const foliageAo = createTexture?.('foliageAo');
      if (foliageAo) {
        material.aoMap = foliageAo;
        material.aoMapIntensity = 0.48;
      }
    }
    if (recipe.generatorVersion >= 4 && data.name === 'flowers' && map && !isSolidStyle) {
      material.normalMap = createTexture?.('flowerNormal') ?? null;
      material.normalScale.set(0.75, 0.75);
      const flowerRough = createTexture?.('flowerRoughness');
      if (flowerRough) material.roughnessMap = flowerRough;
      const flowerAo = createTexture?.('flowerAo');
      if (flowerAo) {
        material.aoMap = flowerAo;
        material.aoMapIntensity = 0.42;
      }
      material.roughness = customRoughness ?? 0.62;
    }
    if (isCorolla) {
      material.emissive.set('#000000');
      material.emissiveIntensity = 0;
    }
    if (isFoliageCard && !isSolidStyle) {
      material.emissive.set(data.name === 'flowers' ? '#000000' : '#2d471d');
      material.emissiveIntensity = data.name === 'flowers' ? 0 : 0.05;
    }
    if (!isSolidStyle && recipe.generatorVersion >= 10 && (isFoliageCard || isCorolla)) {
      const amount =
        data.name === 'foliage' ? (recipe.parameters.leafTransmission ?? 0.34) : (recipe.parameters.flowerTransmission ?? 0.56);
      applyVegetationBacklighting(material, amount);
    }

    material.name = data.name;
    const mesh = new Three.Mesh(geometry, material);
    mesh.name = data.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // The static bounding sphere does not include the largest wind displacement.
    mesh.frustumCulled = false;
    group.add(mesh);
    windMeshes.push({ geometry, rest, live, weights: new Float32Array(data.weights) });
  }

  return windMeshes;
}

export function generateDeciduousTree(input: TreeRecipe, createTexture?: VegetationTextureFactory) {
  const recipe = parseTreeRecipe(input);
  const { effectiveRecipe, surfaceProfile } = resolveEffectiveTreeRecipe(recipe);
  const parameters = effectiveRecipe.parameters;
  const group = new Three.Group();
  group.name = `Deciduous_${parameters.species}`;

  if (effectiveRecipe.generatorVersion === 1) populateLegacyTree(group, effectiveRecipe);
  else if (effectiveRecipe.generatorVersion === 2) populateTreeV2(group, effectiveRecipe);

  const payload =
    effectiveRecipe.style !== 'faceted'
      ? generateCartoonTree(effectiveRecipe)
      : effectiveRecipe.generatorVersion >= 6
        ? generateVegetationV6(effectiveRecipe)
        : effectiveRecipe.generatorVersion === 5
          ? generateVegetationV5(effectiveRecipe)
          : undefined;
  const windMeshes =
    effectiveRecipe.generatorVersion >= 3 ? populateTreeV3(group, effectiveRecipe, createTexture, payload) : [];

  // Position the lowest point of the root/trunk at the asset ground plane.
  const originalBounds = new Three.Box3().setFromObject(group);
  for (const child of group.children) {
    child.position.y -= originalBounds.min.y;
  }

  if (surfaceProfile.condition !== 'none') {
    applySurfaceConditionToTreeGroup(group, surfaceProfile);
    // Re-ground after geometric vertex displacement (e.g., moss swell on lower root caps).
    const conditionedBounds = new Three.Box3().setFromObject(group);
    if (Number.isFinite(conditionedBounds.min.y) && Math.abs(conditionedBounds.min.y) > 1e-6) {
      for (const child of group.children) {
        child.position.y -= conditionedBounds.min.y;
      }
    }
    // Re-sync CPU wind rest positions after geometric snow/moss vertex displacement.
    for (const windMesh of windMeshes) {
      const posAttr = windMesh.geometry.getAttribute('position');
      if (posAttr && posAttr.array instanceof Float32Array && posAttr.array.length === windMesh.rest.length) {
        windMesh.rest.set(posAttr.array);
        windMesh.live.set(posAttr.array);
      }
    }
  }

  const bounds = new Three.Box3().setFromObject(group);
  const dimensions = bounds.getSize(new Three.Vector3());
  const styleTags = [
    'nature',
    'deciduous',
    parameters.species,
    recipe.style,
    ...(surfaceProfile.condition !== 'none' ? [`condition:${surfaceProfile.condition}`] : []),
  ];
  const metadata: AssetMetadata = {
    dimensions: toVectorTuple(dimensions),
    pivot: [0, 0, 0],
    bounds: { min: toVectorTuple(bounds.min), max: toVectorTuple(bounds.max) },
    connectors: [{ id: 'ground', type: 'surface', position: [0, 0, 0], rotation: [0, 0, 0], compatibleTags: ['terrain', 'soil', 'planter'] }],
    supportSurfaces: [],
    collisionBounds: [
      {
        min: [-parameters.trunkRadius, 0, -parameters.trunkRadius],
        max: [parameters.trunkRadius, dimensions.y * 0.45, parameters.trunkRadius],
      },
    ],
    materialSlots: group.children.map(child => child.name),
    lodLevels: [0, 1, 2],
    styleTags,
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
    flowerStats: payload?.flowerStats,
    flowerFocus: payload?.flowerFocus,
    setWind(time: number, strength: number, direction: number) {
      for (const mesh of windMeshes) {
        const position = mesh.geometry.getAttribute('position');
        deformVegetation(mesh.rest, mesh.weights, mesh.live, dimensions.y, time, strength, direction);
        position.needsUpdate = true;
      }
    },
    dispose() {
      group.traverse(object => {
        if (object instanceof Three.Mesh) {
          object.geometry.dispose();
          for (const material of [object.material].flat()) {
            disposeMaterialResources(material);
          }
        }
      });
    },
  };
}
