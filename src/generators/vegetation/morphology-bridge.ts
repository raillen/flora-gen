/**
 * Three.js Morphology Bridge — converts pure core `SpeciesMorphologyBuffers` and `PackedMeshSlot`
 * into Three.js `BufferGeometry`, `Mesh`, and `InstancedMesh` hierarchies ready for PBR rendering
 * and glTF 2.0 export.
 *
 * Respects strict layer architecture: imports ONLY `three`, `src/model/`, and `src/core/`.
 * Never imports `rendering/`, `ui/`, or `export/`.
 */

import * as THREE from 'three';
import type { AssetLod } from '../../model/assets/contract';
import type { ProductionProfileId, SpeciesDefinition } from '../../model/assets/species-definition';
import type { PlantGraph } from '../../core/botany/plant-graph';
import { buildSpeciesMorphologyBuffers } from '../../core/botany/species-builder';
import type {
  PackedInstanceStream,
  PackedMeshSlot,
  SpeciesMorphologyBuffers,
} from '../../core/botany/species-builder';

export interface MorphologyMaterialSet {
  readonly wood: THREE.Material;
  readonly leafBlade: THREE.Material;
  readonly leafPetiole: THREE.Material;
  readonly flowerStem: THREE.Material;
  readonly flowerSepals: THREE.Material;
  readonly flowerPetals: THREE.Material;
  readonly flowerCenter: THREE.Material;
}

export interface BuiltMorphologyAsset {
  readonly group: THREE.Group;
  readonly graph: PlantGraph;
  readonly buffers: SpeciesMorphologyBuffers;
  readonly triangles: number;
  readonly drawCalls: number;
  readonly dispose: () => void;
}

/** Converts a packed core mesh buffer into a Three.js `BufferGeometry` with UV, UV1/UV2, Color, and optional Tangent attributes. */
export function packedMeshSlotToBufferGeometry(slot: PackedMeshSlot): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(slot.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(slot.normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(slot.uvs, 2));
  geometry.setAttribute('uv1', new THREE.BufferAttribute(slot.uvs.slice(), 2));
  geometry.setAttribute('uv2', new THREE.BufferAttribute(slot.uvs.slice(), 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(slot.colors, 3));
  geometry.setAttribute('aWindWeight', new THREE.BufferAttribute(slot.windWeights, 1));
  if (slot.tangents && slot.tangents.length === (slot.positions.length / 3) * 4) {
    geometry.setAttribute('tangent', new THREE.BufferAttribute(slot.tangents, 4));
  }
  geometry.setIndex(new THREE.BufferAttribute(slot.indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

function createDefaultMaterials(species: SpeciesDefinition): MorphologyMaterialSet {
  return {
    wood: new THREE.MeshStandardMaterial({
      name: `${species.id}_wood`,
      vertexColors: true,
      roughness: species.materials.barkRoughness,
      metalness: 0.0,
    }),
    leafBlade: new THREE.MeshStandardMaterial({
      name: `${species.id}_leaf_blade`,
      vertexColors: true,
      roughness: species.materials.leafRoughness,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    leafPetiole: new THREE.MeshStandardMaterial({
      name: `${species.id}_leaf_petiole`,
      vertexColors: true,
      roughness: Math.min(0.95, species.materials.leafRoughness + 0.14),
      metalness: 0.0,
    }),
    flowerStem: new THREE.MeshStandardMaterial({
      name: `${species.id}_flower_stem`,
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.0,
    }),
    flowerSepals: new THREE.MeshStandardMaterial({
      name: `${species.id}_flower_sepals`,
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    flowerPetals: new THREE.MeshStandardMaterial({
      name: `${species.id}_flower_petals`,
      vertexColors: true,
      roughness: Math.max(0.25, 0.55 - species.materials.petalSheen * 0.25),
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
    flowerCenter: new THREE.MeshStandardMaterial({
      name: `${species.id}_flower_center`,
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.0,
    }),
  };
}

function resolveMaterialForSlot(
  slot: PackedMeshSlot['slot'],
  materials: MorphologyMaterialSet,
): THREE.Material {
  switch (slot) {
    case 'wood':
      return materials.wood;
    case 'leaf-blade':
      return materials.leafBlade;
    case 'leaf-petiole':
      return materials.leafPetiole;
    case 'flower-stem':
      return materials.flowerStem;
    case 'flower-sepals':
      return materials.flowerSepals;
    case 'flower-petals':
      return materials.flowerPetals;
    case 'flower-center':
      return materials.flowerCenter;
  }
}

function buildInstancedSlot(
  name: string,
  prototype: PackedMeshSlot,
  stream: PackedInstanceStream,
  material: THREE.Material,
  geometriesToDispose: THREE.BufferGeometry[],
): THREE.InstancedMesh {
  const geometry = packedMeshSlotToBufferGeometry(prototype);
  geometriesToDispose.push(geometry);

  const instanced = new THREE.InstancedMesh(geometry, material, stream.count);
  instanced.name = name;
  instanced.castShadow = true;
  instanced.receiveShadow = true;
  instanced.userData.floraMaterialSlot = prototype.slot;

  const matrix = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  for (let i = 0; i < stream.count; i += 1) {
    pos.set(stream.positions[i * 3]!, stream.positions[i * 3 + 1]!, stream.positions[i * 3 + 2]!);
    quat.set(
      stream.quaternions[i * 4]!,
      stream.quaternions[i * 4 + 1]!,
      stream.quaternions[i * 4 + 2]!,
      stream.quaternions[i * 4 + 3]!,
    );
    const s = stream.scales[i] ?? 1;
    scl.set(s, s, s);
    matrix.compose(pos, quat, scl);
    instanced.setMatrixAt(i, matrix);
  }
  instanced.instanceMatrix.needsUpdate = true;
  instanced.computeBoundingBox();
  instanced.computeBoundingSphere();
  return instanced;
}

/**
 * Assembles a Three.js `Group` from precomputed `SpeciesMorphologyBuffers` (e.g. returned from a Web Worker).
 */
export function assembleMorphologyGroupFromBuffers(
  species: SpeciesDefinition,
  buffers: SpeciesMorphologyBuffers,
  customMaterials?: Partial<MorphologyMaterialSet>,
): BuiltMorphologyAsset {
  const defaults = createDefaultMaterials(species);
  const ownedMaterials: THREE.Material[] = [];
  const materials: MorphologyMaterialSet = {
    wood: customMaterials?.wood ?? (ownedMaterials.push(defaults.wood), defaults.wood),
    leafBlade: customMaterials?.leafBlade ?? (ownedMaterials.push(defaults.leafBlade), defaults.leafBlade),
    leafPetiole: customMaterials?.leafPetiole ?? (ownedMaterials.push(defaults.leafPetiole), defaults.leafPetiole),
    flowerStem: customMaterials?.flowerStem ?? (ownedMaterials.push(defaults.flowerStem), defaults.flowerStem),
    flowerSepals: customMaterials?.flowerSepals ?? (ownedMaterials.push(defaults.flowerSepals), defaults.flowerSepals),
    flowerPetals: customMaterials?.flowerPetals ?? (ownedMaterials.push(defaults.flowerPetals), defaults.flowerPetals),
    flowerCenter: customMaterials?.flowerCenter ?? (ownedMaterials.push(defaults.flowerCenter), defaults.flowerCenter),
  };

  const group = new THREE.Group();
  group.name = `flora_morphology_${species.id}`;
  group.userData.speciesId = species.id;
  group.userData.seed = buffers.seed;
  group.userData.profile = buffers.profile;
  group.userData.lod = buffers.lod;

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  let drawCalls = 0;

  for (const slot of buffers.meshes) {
    const geometry = packedMeshSlotToBufferGeometry(slot);
    geometriesToDispose.push(geometry);
    const mesh = new THREE.Mesh(geometry, resolveMaterialForSlot(slot.slot, materials));
    mesh.name = `${species.id}_${slot.slot.replace(/-/g, '_')}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.floraMaterialSlot = slot.slot;
    group.add(mesh);
    drawCalls += 1;
  }

  if (buffers.instancedLeafBlade && buffers.instancedLeafBlade.instances.count > 0) {
    const instMesh = buildInstancedSlot(
      `${species.id}_leaf_blade_instanced`,
      buffers.instancedLeafBlade.prototype,
      buffers.instancedLeafBlade.instances,
      materials.leafBlade,
      geometriesToDispose,
    );
    group.add(instMesh);
    drawCalls += 1;
  }

  if (buffers.instancedLeafPetiole && buffers.instancedLeafPetiole.instances.count > 0) {
    const instMesh = buildInstancedSlot(
      `${species.id}_leaf_petiole_instanced`,
      buffers.instancedLeafPetiole.prototype,
      buffers.instancedLeafPetiole.instances,
      materials.leafPetiole,
      geometriesToDispose,
    );
    group.add(instMesh);
    drawCalls += 1;
  }

  const dispose = (): void => {
    for (const geo of geometriesToDispose) {
      geo.dispose();
    }
    for (const mat of ownedMaterials) {
      mat.dispose();
    }
  };

  return {
    group,
    graph: buffers.graph,
    buffers,
    triangles: buffers.metrics.triangleCount,
    drawCalls,
    dispose,
  };
}

/** Synchronous convenience helper that generates buffers and builds the Three.js `Group` in one call. */
export function buildSpeciesMorphologyAsset(
  species: SpeciesDefinition,
  options: {
    readonly seed: string;
    readonly profile?: ProductionProfileId;
    readonly lod?: AssetLod;
    readonly ageYears?: number;
    readonly materials?: Partial<MorphologyMaterialSet>;
  },
): BuiltMorphologyAsset {
  const buffers = buildSpeciesMorphologyBuffers(species, {
    seed: options.seed,
    profile: options.profile,
    lod: options.lod,
    ageYears: options.ageYears,
  });
  return assembleMorphologyGroupFromBuffers(species, buffers, options.materials);
}
