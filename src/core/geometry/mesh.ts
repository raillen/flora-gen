import type { ReadonlyVector3Tuple } from './vector';

export interface MeshBuffers {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  weights: number[];
  indices: number[];
}

export interface PlantMeshBuffers<Name extends string = string> extends MeshBuffers {
  name: Name;
}

export function createPlantMeshBuffers<Name extends string>(name: Name): PlantMeshBuffers<Name> {
  return { name, positions: [], normals: [], uvs: [], colors: [], weights: [], indices: [] };
}

export function appendMeshVertex(
  mesh: MeshBuffers,
  position: ReadonlyVector3Tuple,
  normal: ReadonlyVector3Tuple,
  u: number,
  v: number,
  color: ReadonlyVector3Tuple,
  weight: number,
): number {
  const index = mesh.positions.length / 3;
  mesh.positions.push(...position);
  mesh.normals.push(...normal);
  mesh.uvs.push(u, v);
  mesh.colors.push(...color);
  mesh.weights.push(weight);
  return index;
}

export function appendQuadGridIndices(mesh: MeshBuffers, startVertex: number, rows: number, columns: number): void {
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const first = startVertex + row * (columns + 1) + column;
      const nextRow = first + columns + 1;
      mesh.indices.push(first, first + 1, nextRow, first + 1, nextRow + 1, nextRow);
    }
  }
}

export function alignMeshesToGround(
  meshes: readonly { positions: number[] }[],
  referenceMeshes: readonly { positions: number[] }[] = meshes,
): number {
  let lowestY = Infinity;
  for (const mesh of referenceMeshes) {
    for (let index = 1; index < mesh.positions.length; index += 3) {
      lowestY = Math.min(lowestY, mesh.positions[index]!);
    }
  }
  if (!Number.isFinite(lowestY)) return 0;
  for (const mesh of meshes) {
    for (let index = 1; index < mesh.positions.length; index += 3) {
      mesh.positions[index] = mesh.positions[index]! - lowestY;
    }
  }
  return lowestY;
}
