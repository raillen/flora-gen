import { clamp } from '../../core/geometry/vector';
import type { StyleOptions, VegetationStyle } from '../../model/assets/vegetation-style';
import { styleValue } from '../../model/assets/vegetation-style';
import { plantMesh } from './cartoon-geometry';
import type { PlantMesh, Vec } from './cartoon-geometry';

interface VoxelCell {
  position: Vec;
  color: Vec;
  name: PlantMesh['name'];
}

const VOXEL_FACES: readonly { normal: Vec; corners: readonly Vec[] }[] = [
  { normal: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { normal: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { normal: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { normal: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

const cellKey = (x: number, y: number, z: number): string => `${x},${y},${z}`;
const quantize = (value: number, steps: number): number => Math.round(clamp(value) * (steps - 1)) / (steps - 1);

function computeMaxExtent(meshes: readonly PlantMesh[]): number {
  const min: Vec = [Infinity, Infinity, Infinity];
  const max: Vec = [-Infinity, -Infinity, -Infinity];
  for (const mesh of meshes) {
    for (let index = 0; index < mesh.positions.length; index++) {
      const axis = index % 3;
      min[axis] = Math.min(min[axis]!, mesh.positions[index]!);
      max[axis] = Math.max(max[axis]!, mesh.positions[index]!);
    }
  }
  return Math.max(0.01, max[0] - min[0], max[1] - min[1], max[2] - min[2]);
}

function voxelizeMeshes(meshes: PlantMesh[], blocks: number, steps: number): PlantMesh[] {
  const cellSize = computeMaxExtent(meshes) / blocks;
  const occupied = new Map<string, VoxelCell>();
  const distance = (first: number[], second: number[]) =>
    Math.hypot(first[0]! - second[0]!, first[1]! - second[1]!, first[2]! - second[2]!);

  for (const mesh of meshes) {
    for (let triangle = 0; triangle < mesh.indices.length; triangle += 3) {
      const a = mesh.indices[triangle]! * 3;
      const b = mesh.indices[triangle + 1]! * 3;
      const c = mesh.indices[triangle + 2]! * 3;
      const pa = mesh.positions.slice(a, a + 3);
      const pb = mesh.positions.slice(b, b + 3);
      const pc = mesh.positions.slice(c, c + 3);
      const samples = Math.max(1, Math.ceil((Math.max(distance(pa, pb), distance(pb, pc), distance(pc, pa)) / cellSize) * 2));

      for (let i = 0; i <= samples; i++) {
        for (let j = 0; j <= samples - i; j++) {
          const u = i / samples;
          const v = j / samples;
          const w = 1 - u - v;
          const pos = [0, 1, 2].map(axis => Math.floor((pa[axis]! * w + pb[axis]! * u + pc[axis]! * v) / cellSize)) as Vec;
          const color = [0, 1, 2].map(axis =>
            quantize(mesh.colors[a + axis]! * w + mesh.colors[b + axis]! * u + mesh.colors[c + axis]! * v, steps),
          ) as Vec;
          occupied.set(cellKey(...pos), { position: pos, color, name: mesh.name });
        }
      }
    }
  }

  const output = {
    bark: plantMesh('bark'),
    foliage: plantMesh('foliage'),
    flowers: plantMesh('flowers'),
  };
  for (const cell of occupied.values()) {
    const mesh = output[cell.name];
    for (const face of VOXEL_FACES) {
      const [x, y, z] = cell.position;
      const [nx, ny, nz] = face.normal;
      if (occupied.has(cellKey(x + nx, y + ny, z + nz))) continue;
      const start = mesh.positions.length / 3;
      for (let corner = 0; corner < 4; corner++) {
        const point = face.corners[corner]!;
        mesh.positions.push((x + point[0]) * cellSize, (y + point[1]) * cellSize, (z + point[2]) * cellSize);
        mesh.normals.push(...face.normal);
        mesh.colors.push(...cell.color);
        mesh.uvs.push(corner === 1 || corner === 2 ? 1 : 0, corner >= 2 ? 1 : 0);
        mesh.weights.push(cell.name === 'bark' ? 0 : 0.28);
      }
      mesh.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }
  return Object.values(output).filter(mesh => mesh.indices.length > 0);
}

function facetMesh(mesh: PlantMesh, variation: number): PlantMesh {
  const result = plantMesh(mesh.name);
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const ids = mesh.indices.slice(i, i + 3);
    const a = ids[0]! * 3;
    const b = ids[1]! * 3;
    const c = ids[2]! * 3;
    const positions = mesh.positions;
    const u = [positions[b]! - positions[a]!, positions[b + 1]! - positions[a + 1]!, positions[b + 2]! - positions[a + 2]!];
    const v = [positions[c]! - positions[a]!, positions[c + 1]! - positions[a + 1]!, positions[c + 2]! - positions[a + 2]!];
    const normal = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    const length = Math.hypot(...normal);
    if (length < 1e-10) continue;

    const tint = 1 + variation * 0.24 * Math.sin(i * 2.39996);
    const start = result.positions.length / 3;
    const color = [0, 1, 2].map(axis => clamp(((mesh.colors[a + axis]! + mesh.colors[b + axis]! + mesh.colors[c + axis]!) / 3) * tint));
    const unitNormal = normal.map(component => component / length);

    for (const vertexId of ids) {
      result.positions.push(...positions.slice(vertexId * 3, vertexId * 3 + 3));
      result.normals.push(...unitNormal);
      result.colors.push(...color);
      result.uvs.push(...mesh.uvs.slice(vertexId * 2, vertexId * 2 + 2));
      result.weights.push(mesh.weights[vertexId]!);
    }
    result.indices.push(start, start + 1, start + 2);
  }
  return result;
}

export function applyStyleGeometry(
  meshes: PlantMesh[],
  style: VegetationStyle,
  options?: StyleOptions,
  lod = 0,
): PlantMesh[] {
  if (style === 'voxel') {
    const lodFactor = lod === 0 ? 1 : lod === 1 ? 0.75 : 0.50;
    const blocks = Math.max(8, Math.round(styleValue(style, options, 'blockCount', 28) * lodFactor));
    return voxelizeMeshes(meshes, blocks, styleValue(style, options, 'paletteSteps', 6));
  }
  if (style === 'low-poly') {
    return meshes.map(mesh => facetMesh(mesh, styleValue(style, options, 'variation', 0.35)));
  }
  if (style === 'retro-ps1') {
    const unit = computeMaxExtent(meshes) / styleValue(style, options, 'vertexGrid', 48);
    const steps = styleValue(style, options, 'paletteSteps', 12);
    return meshes
      .map(mesh =>
        facetMesh(
          {
            ...mesh,
            positions: mesh.positions.map(coordinate => Math.round(coordinate / unit) * unit),
            colors: mesh.colors.map(channel => quantize(channel, steps)),
          },
          0.15,
        ),
      )
      .filter(mesh => mesh.indices.length > 0);
  }
  if (style === 'toon') {
    const saturation = styleValue(style, options, 'saturation', 1.2);
    return meshes.map(mesh => ({
      ...mesh,
      colors: mesh.colors.map((channel, index) => {
        const base = index - (index % 3);
        const luminance = mesh.colors[base]! * 0.2126 + mesh.colors[base + 1]! * 0.7152 + mesh.colors[base + 2]! * 0.0722;
        return clamp(luminance + (channel - luminance) * saturation);
      }),
    }));
  }
  return meshes;
}
