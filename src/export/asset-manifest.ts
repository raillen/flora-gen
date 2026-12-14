/**
 * Standardized LOD, bounds, collision proxy, and PlantGraph anchor manifest (FG-068).
 * Produces an engine-ready JSON manifest for Blender, Unity, Godot, and Unreal import pipelines.
 */

import * as THREE from 'three';
import {
  generateFallbackCapsuleCollider,
  type CapsuleCollider,
} from '../core/botany/colliders';
import type { PlantGraphSummary } from '../core/botany/plant-graph';
import type { AssetLod } from '../model/assets/contract';

export const ASSET_MANIFEST_SCHEMA = 'flora-gen-manifest' as const;
export const ASSET_MANIFEST_VERSION = 1 as const;

export interface ManifestBounds {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly dimensions: readonly [number, number, number];
  readonly pivot: readonly [number, number, number];
  readonly groundOffsetY: number;
}

export interface ManifestCollisionProxy {
  /** Grounded upright cylinder approximating trunk/basal stem collider. */
  readonly stemCylinder: {
    readonly center: readonly [number, number, number];
    readonly radius: number;
    readonly height: number;
  };
  /** Enclosing sphere approximating foliage/canopy collider. */
  readonly canopySphere: {
    readonly center: readonly [number, number, number];
    readonly radius: number;
  };
  /** Game-engine-ready trunk and primary limb capsule colliders in meters. */
  readonly capsules: readonly CapsuleCollider[];
}

export interface ManifestLodEntry {
  readonly lod: AssetLod;
  readonly filename: string;
  readonly targetTriangleRatio: number;
  readonly screenHeightThreshold: number;
  readonly triangles?: number;
  readonly meshes?: number;
}

export interface ManifestLodMetrics {
  readonly triangles: number;
  readonly meshes: number;
}

export interface FloraAssetManifest {
  readonly schema: typeof ASSET_MANIFEST_SCHEMA;
  readonly schemaVersion: typeof ASSET_MANIFEST_VERSION;
  readonly generator: 'flora-gen';
  readonly assetId: string;
  readonly category: string;
  readonly speciesId: string;
  readonly seed: string;
  readonly style: string;
  readonly lod: AssetLod;
  readonly units: 'meters';
  readonly upAxis: 'Y';
  readonly bounds: ManifestBounds;
  readonly collision: ManifestCollisionProxy;
  readonly geometry: {
    readonly meshCount: number;
    readonly drawCalls: number;
    readonly triangles: number;
    readonly vertices: number;
    readonly materialNames: readonly string[];
  };
  readonly lodFiles: readonly ManifestLodEntry[];
  readonly plantGraph?: PlantGraphSummary;
}

export interface BuildAssetManifestOptions {
  readonly assetId: string;
  readonly category: string;
  readonly speciesId: string;
  readonly seed: string;
  readonly style: string;
  readonly lod: AssetLod;
  readonly baseFilename: string;
  readonly formatExtension?: 'glb' | 'obj';
  readonly plantGraph?: PlantGraphSummary;
  readonly capsules?: readonly CapsuleCollider[];
  readonly lodMetrics?: Readonly<Partial<Record<AssetLod, ManifestLodMetrics>>>;
}

function roundCoord(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10_000) / 10_000;
}

function countMeshTriangles(mesh: THREE.Mesh): number {
  const geometry = mesh.geometry;
  const index = geometry.getIndex();
  const baseTris = index
    ? Math.floor(index.count / 3)
    : Math.floor((geometry.getAttribute('position')?.count ?? 0) / 3);
  if (mesh instanceof THREE.InstancedMesh) {
    return baseTris * mesh.count;
  }
  return baseTris;
}

function countMeshVertices(mesh: THREE.Mesh): number {
  const baseVerts = mesh.geometry.getAttribute('position')?.count ?? 0;
  if (mesh instanceof THREE.InstancedMesh) {
    return baseVerts * mesh.count;
  }
  return baseVerts;
}

/**
 * Inspects a generated Three.js Group and emits a deterministic FloraAssetManifest
 * containing exact bounds, collision proxies, material inventory, and LOD hints.
 */
export function buildAssetManifest(
  group: THREE.Group,
  options: BuildAssetManifestOptions,
): FloraAssetManifest {
  group.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(group);
  const hasFiniteBounds =
    Number.isFinite(box.min.x) && Number.isFinite(box.max.x)
    && Number.isFinite(box.min.y) && Number.isFinite(box.max.y)
    && Number.isFinite(box.min.z) && Number.isFinite(box.max.z);

  const minX = hasFiniteBounds ? box.min.x : 0;
  const minY = hasFiniteBounds ? box.min.y : 0;
  const minZ = hasFiniteBounds ? box.min.z : 0;
  const maxX = hasFiniteBounds ? box.max.x : 0;
  const maxY = hasFiniteBounds ? box.max.y : 0;
  const maxZ = hasFiniteBounds ? box.max.z : 0;

  const dimX = Math.max(0, maxX - minX);
  const dimY = Math.max(0, maxY - minY);
  const dimZ = Math.max(0, maxZ - minZ);
  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;

  let meshCount = 0;
  let triangles = 0;
  let vertices = 0;
  const materialNames = new Set<string>();

  group.traverse(node => {
    if (!(node instanceof THREE.Mesh)) return;
    meshCount += 1;
    triangles += countMeshTriangles(node);
    vertices += countMeshVertices(node);

    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if (material && material.name) {
        materialNames.add(material.name);
      } else if (node.name) {
        materialNames.add(node.name);
      }
    }
  });

  const horizontalRadius = Math.max(0.05, Math.hypot(dimX * 0.5, dimZ * 0.5));
  const stemHeight = Math.max(0.05, dimY * 0.45);
  const stemRadius = Math.max(0.03, Math.min(horizontalRadius * 0.32, Math.min(dimX, dimZ) * 0.18 || 0.05));
  const canopyRadius = Math.max(0.08, Math.hypot(dimX * 0.5, dimY * 0.38, dimZ * 0.5));
  const extension = options.formatExtension ?? 'glb';

  const lodFiles: readonly ManifestLodEntry[] = (
    [
      { lod: 0 as AssetLod, targetTriangleRatio: 1.0, screenHeightThreshold: 0.45 },
      { lod: 1 as AssetLod, targetTriangleRatio: 0.55, screenHeightThreshold: 0.18 },
      { lod: 2 as AssetLod, targetTriangleRatio: 0.25, screenHeightThreshold: 0.05 },
    ] as const
  ).map(entry => {
    const measured = options.lodMetrics?.[entry.lod];
    return {
      lod: entry.lod,
      filename: `${options.baseFilename}-lod${entry.lod}.${extension}`,
      targetTriangleRatio: entry.targetTriangleRatio,
      screenHeightThreshold: entry.screenHeightThreshold,
      ...(measured ? { triangles: measured.triangles, meshes: measured.meshes } : {}),
    };
  });

  return {
    schema: ASSET_MANIFEST_SCHEMA,
    schemaVersion: ASSET_MANIFEST_VERSION,
    generator: 'flora-gen',
    assetId: options.assetId,
    category: options.category,
    speciesId: options.speciesId,
    seed: options.seed,
    style: options.style,
    lod: options.lod,
    units: 'meters',
    upAxis: 'Y',
    bounds: {
      min: [roundCoord(minX), roundCoord(minY), roundCoord(minZ)],
      max: [roundCoord(maxX), roundCoord(maxY), roundCoord(maxZ)],
      dimensions: [roundCoord(dimX), roundCoord(dimY), roundCoord(dimZ)],
      pivot: [0, 0, 0],
      groundOffsetY: roundCoord(minY),
    },
    collision: {
      stemCylinder: {
        center: [roundCoord(centerX), roundCoord(minY + stemHeight * 0.5), roundCoord(centerZ)],
        radius: roundCoord(stemRadius),
        height: roundCoord(stemHeight),
      },
      canopySphere: {
        center: [roundCoord(centerX), roundCoord(minY + dimY * 0.58), roundCoord(centerZ)],
        radius: roundCoord(canopyRadius),
      },
      capsules:
        options.capsules && options.capsules.length > 0
          ? options.capsules
          : [generateFallbackCapsuleCollider([minX, minY, minZ], [maxX, maxY, maxZ])],
    },
    geometry: {
      meshCount,
      drawCalls: meshCount,
      triangles,
      vertices,
      materialNames: Array.from(materialNames).sort(),
    },
    lodFiles,
    ...(options.plantGraph ? { plantGraph: options.plantGraph } : {}),
  };
}

export function serializeAssetManifest(manifest: FloraAssetManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
