/**
 * Three.js unified organ materializer consuming PlantGraph + LodOrganPlan (FG-018 / FG-062).
 * Materializes batches as GPU InstancedMesh or fused static BufferGeometry for export.
 */

import * as THREE from 'three';
import {
  planOrganBatchesForLod,
  type LodOrganPlan,
  type OrganBatchPlan,
  type OrganBatchPlanOptions,
  type OrganLodLevel,
} from '../../core/botany/organ-instancing';
import type { PlantGraph, PlantOrganKind } from '../../core/botany/plant-graph';
import { srgbHexToLinear } from '../../core/geometry/vector';

export interface OrganPaletteMap {
  readonly leaf?: string;
  readonly needle?: string;
  readonly flower?: string;
  readonly bud?: string;
  readonly fruit?: string;
  readonly frond?: string;
}

export interface OrganInstancerOptions extends OrganBatchPlanOptions {
  readonly palette?: OrganPaletteMap;
  readonly roughness?: number;
}

export interface InstancedOrganAssembly {
  readonly group: THREE.Group;
  readonly plan: LodOrganPlan;
  readonly drawCalls: number;
  readonly triangles: number;
  readonly instancedMeshCount: number;
  readonly mergedMeshCount: number;
  dispose(): void;
}

const DEFAULT_ORGAN_HEX: Readonly<Record<PlantOrganKind, string>> = {
  leaf: '#4d8c3e',
  needle: '#2f6138',
  flower: '#e8a832',
  bud: '#c97b38',
  fruit: '#c43b2b',
  frond: '#3f7d36',
};

function createUnitOrganGeometry(kind: PlantOrganKind, lod: OrganLodLevel): THREE.BufferGeometry {
  if (kind === 'fruit' || kind === 'bud') {
    const widthSegments = lod === 0 ? 10 : lod === 1 ? 7 : 5;
    const heightSegments = lod === 0 ? 8 : lod === 1 ? 6 : 4;
    const geometry = new THREE.SphereGeometry(0.5, widthSegments, heightSegments);
    if (kind === 'bud') {
      geometry.scale(0.68, 1.15, 0.68);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  if (kind === 'flower') {
    const petalCount = lod === 0 ? 5 : 4;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let index = 0; index < petalCount; index++) {
      const angle = (index / petalCount) * Math.PI * 2;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const perpX = -sin;
      const perpZ = cos;
      const base = positions.length / 3;

      positions.push(
        0, 0, 0,
        cos * 0.24 + perpX * 0.16, 0.12, sin * 0.24 + perpZ * 0.16,
        cos * 0.54, 0.18, sin * 0.54,
        cos * 0.24 - perpX * 0.16, 0.12, sin * 0.24 - perpZ * 0.16,
      );
      normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvs.push(0.5, 0, 0, 0.55, 0.5, 1, 1, 0.55);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  // Leaf, needle, or frond curved botanical blade anchored at origin
  const widthHalf = kind === 'needle' ? 0.11 : kind === 'frond' ? 0.32 : 0.28;
  const length = kind === 'frond' ? 1.35 : 1.0;
  const archY = kind === 'needle' ? 0.04 : 0.14;
  const positions = new Float32Array([
    0, 0, 0,
    -widthHalf, archY, length * 0.44,
    0, archY * 1.15, length * 0.48,
    widthHalf, archY, length * 0.44,
    0, archY * 0.35, length,
  ]);
  const uvs = new Float32Array([
    0.5, 0,
    0, 0.46,
    0.5, 0.48,
    1, 0.46,
    0.5, 1,
  ]);
  const indices = [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3];

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function buildMergedBatchGeometry(
  prototype: THREE.BufferGeometry,
  batch: OrganBatchPlan,
  baseLinearColor: readonly [number, number, number],
): THREE.BufferGeometry {
  const protoPos = prototype.getAttribute('position') as THREE.BufferAttribute;
  const protoNorm = prototype.getAttribute('normal') as THREE.BufferAttribute;
  const protoUv = prototype.getAttribute('uv') as THREE.BufferAttribute | undefined;
  const protoIndex = prototype.getIndex();

  const vertexCountPerProto = protoPos.count;
  const indexCountPerProto = protoIndex ? protoIndex.count : vertexCountPerProto;
  const instanceCount = batch.instances.length;

  const mergedPositions = new Float32Array(vertexCountPerProto * instanceCount * 3);
  const mergedNormals = new Float32Array(vertexCountPerProto * instanceCount * 3);
  const mergedUvs = new Float32Array(vertexCountPerProto * instanceCount * 2);
  const mergedColors = new Float32Array(vertexCountPerProto * instanceCount * 3);
  const mergedIndices = new Uint32Array(indexCountPerProto * instanceCount);

  const matrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let instIndex = 0; instIndex < instanceCount; instIndex++) {
    const inst = batch.instances[instIndex]!;
    position.set(inst.position[0], inst.position[1], inst.position[2]);
    quaternion.set(inst.orientation[0], inst.orientation[1], inst.orientation[2], inst.orientation[3]);
    scaleVec.setScalar(inst.scale);
    matrix.compose(position, quaternion, scaleVec);
    normalMatrix.getNormalMatrix(matrix);

    const tone = 1 + inst.colorJitter * 0.08;
    const r = Math.min(1, Math.max(0, baseLinearColor[0] * tone));
    const g = Math.min(1, Math.max(0, baseLinearColor[1] * tone));
    const b = Math.min(1, Math.max(0, baseLinearColor[2] * tone));

    const vertexOffset = instIndex * vertexCountPerProto;
    for (let v = 0; v < vertexCountPerProto; v++) {
      vertex.fromBufferAttribute(protoPos, v).applyMatrix4(matrix);
      normal.fromBufferAttribute(protoNorm, v).applyMatrix3(normalMatrix).normalize();

      const out3 = (vertexOffset + v) * 3;
      mergedPositions[out3] = vertex.x;
      mergedPositions[out3 + 1] = vertex.y;
      mergedPositions[out3 + 2] = vertex.z;

      mergedNormals[out3] = normal.x;
      mergedNormals[out3 + 1] = normal.y;
      mergedNormals[out3 + 2] = normal.z;

      mergedColors[out3] = r;
      mergedColors[out3 + 1] = g;
      mergedColors[out3 + 2] = b;

      const out2 = (vertexOffset + v) * 2;
      mergedUvs[out2] = protoUv ? protoUv.getX(v) : 0;
      mergedUvs[out2 + 1] = protoUv ? protoUv.getY(v) : 0;
    }

    const indexOffset = instIndex * indexCountPerProto;
    if (protoIndex) {
      for (let i = 0; i < indexCountPerProto; i++) {
        mergedIndices[indexOffset + i] = protoIndex.getX(i) + vertexOffset;
      }
    } else {
      for (let i = 0; i < indexCountPerProto; i++) {
        mergedIndices[indexOffset + i] = vertexOffset + i;
      }
    }
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(mergedPositions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(mergedNormals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(mergedUvs, 2));
  merged.setAttribute('color', new THREE.BufferAttribute(mergedColors, 3));
  merged.setIndex(new THREE.BufferAttribute(mergedIndices, 1));
  return merged;
}

function countGeometryTriangles(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  if (index) return Math.floor(index.count / 3);
  const position = geometry.getAttribute('position');
  return position ? Math.floor(position.count / 3) : 0;
}

/**
 * Materializes all PlantGraph organ anchors at the requested LOD into a Three.js Group using
 * GPU InstancedMesh for large batches and fused static Mesh for small or static-export batches.
 */
export function buildInstancedOrgansFromGraph(
  graph: PlantGraph,
  lod: OrganLodLevel,
  options: OrganInstancerOptions = {},
): InstancedOrganAssembly {
  const plan = planOrganBatchesForLod(graph, lod, options);
  const group = new THREE.Group();
  group.name = `organs-${graph.speciesId}-lod${lod}`;

  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  let triangles = 0;
  let instancedMeshCount = 0;
  let mergedMeshCount = 0;

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scaleVec = new THREE.Vector3();
  const instanceColor = new THREE.Color();

  for (const batch of plan.batches) {
    const hex = options.palette?.[batch.kind] ?? DEFAULT_ORGAN_HEX[batch.kind];
    const linearColor = srgbHexToLinear(hex);
    const prototype = createUnitOrganGeometry(batch.kind, lod);
    const isDoubleSided = batch.kind !== 'fruit' && batch.kind !== 'bud';
    const roughness = options.roughness ?? (batch.kind === 'fruit' ? 0.52 : 0.78);

    if (batch.mode === 'instanced') {
      const material = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness,
        metalness: 0,
        side: isDoubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      const instancedMesh = new THREE.InstancedMesh(prototype, material, batch.keptCount);
      instancedMesh.name = `organ-instanced-${batch.kind}`;
      instancedMesh.castShadow = true;
      instancedMesh.receiveShadow = true;

      for (let i = 0; i < batch.instances.length; i++) {
        const inst = batch.instances[i]!;
        position.set(inst.position[0], inst.position[1], inst.position[2]);
        quaternion.set(inst.orientation[0], inst.orientation[1], inst.orientation[2], inst.orientation[3]);
        scaleVec.setScalar(inst.scale);
        matrix.compose(position, quaternion, scaleVec);
        instancedMesh.setMatrixAt(i, matrix);

        const tone = 1 + inst.colorJitter * 0.08;
        instanceColor.setRGB(
          Math.min(1, Math.max(0, linearColor[0] * tone)),
          Math.min(1, Math.max(0, linearColor[1] * tone)),
          Math.min(1, Math.max(0, linearColor[2] * tone)),
        );
        instancedMesh.setColorAt(i, instanceColor);
      }

      instancedMesh.instanceMatrix.needsUpdate = true;
      if (instancedMesh.instanceColor) {
        instancedMesh.instanceColor.needsUpdate = true;
      }

      group.add(instancedMesh);
      geometriesToDispose.push(prototype);
      materialsToDispose.push(material);
      instancedMeshCount += 1;
      triangles += countGeometryTriangles(prototype) * batch.keptCount;
    } else {
      const mergedGeometry = buildMergedBatchGeometry(prototype, batch, linearColor);
      prototype.dispose();
      const material = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        vertexColors: true,
        roughness,
        metalness: 0,
        side: isDoubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      const mesh = new THREE.Mesh(mergedGeometry, material);
      mesh.name = `organ-merged-${batch.kind}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      group.add(mesh);
      geometriesToDispose.push(mergedGeometry);
      materialsToDispose.push(material);
      mergedMeshCount += 1;
      triangles += countGeometryTriangles(mergedGeometry);
    }
  }

  return {
    group,
    plan,
    drawCalls: instancedMeshCount + mergedMeshCount,
    triangles,
    instancedMeshCount,
    mergedMeshCount,
    dispose() {
      for (const geometry of geometriesToDispose) geometry.dispose();
      for (const material of materialsToDispose) material.dispose();
    },
  };
}
