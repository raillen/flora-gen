import { clamp, dotProduct, linearChannelToSrgbByte } from '../../core/geometry/vector';
import type { Vector } from '../../generators/vegetation/vegetation-v5';
import type { BakeSource } from '../../generators/vegetation/vegetation-v6';

export interface BakedFlowerMaps {
  size: number;
  albedo: Uint8ClampedArray;
  normal: Uint8ClampedArray;
  depth: Uint8ClampedArray;
}

interface ProjectedVertex {
  x: number;
  y: number;
  z: number;
  n: Vector;
  c: Vector;
}

function edgeFunction(a: ProjectedVertex, b: ProjectedVertex, x: number, y: number): number {
  return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
}

/** Deterministic orthographic software rasterizer. No lighting is baked into albedo. */
export function bakeFlowerMaps(sources: readonly BakeSource[], tileSize = 256): BakedFlowerMaps {
  if (!Number.isInteger(tileSize) || tileSize < 64 || tileSize > 512) {
    throw new Error('Resolução de bake inválida.');
  }

  const size = tileSize * 4;
  const albedo = new Uint8ClampedArray(size * size * 4);
  const normal = new Uint8ClampedArray(albedo.length);
  const depth = new Uint8ClampedArray(albedo.length);
  const pad = Math.ceil(tileSize * 0.025);
  const extent = tileSize - 2 * pad;

  for (const source of sources) {
    const zbuffer = new Float32Array(tileSize * tileSize).fill(-Infinity);
    const ox = (source.tile % 4) * tileSize;
    const oy = Math.floor(source.tile / 4) * tileSize;
    const { right, up, forward } = source.view;

    for (const mesh of source.meshes) {
      const projected: ProjectedVertex[] = [];
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const point: Vector = [
          mesh.positions[i]! - source.center[0],
          mesh.positions[i + 1]! - source.center[1],
          mesh.positions[i + 2]! - source.center[2],
        ];
        const vertexNormal: Vector = [mesh.normals[i]!, mesh.normals[i + 1]!, mesh.normals[i + 2]!];
        projected.push({
          x: pad + (0.5 + dotProduct(point, right) / source.width) * extent,
          y: pad + (0.5 - dotProduct(point, up) / source.height) * extent,
          z: dotProduct(point, forward),
          n: [dotProduct(vertexNormal, right), dotProduct(vertexNormal, up), dotProduct(vertexNormal, forward)],
          c: [mesh.colors[i]!, mesh.colors[i + 1]!, mesh.colors[i + 2]!],
        });
      }

      for (let i = 0; i < mesh.indices.length; i += 3) {
        const a = projected[mesh.indices[i]!]!;
        const b = projected[mesh.indices[i + 1]!]!;
        const c = projected[mesh.indices[i + 2]!]!;
        const area = edgeFunction(a, b, c.x, c.y);
        if (Math.abs(area) < 1e-9) continue;

        const minX = Math.max(pad, Math.floor(Math.min(a.x, b.x, c.x)));
        const maxX = Math.min(tileSize - pad - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
        const minY = Math.max(pad, Math.floor(Math.min(a.y, b.y, c.y)));
        const maxY = Math.min(tileSize - pad - 1, Math.ceil(Math.max(a.y, b.y, c.y)));

        for (let y = minY; y <= maxY; y++) {
          for (let x = minX; x <= maxX; x++) {
            const u = edgeFunction(b, c, x + 0.5, y + 0.5) / area;
            const v = edgeFunction(c, a, x + 0.5, y + 0.5) / area;
            const w = 1 - u - v;
            if (Math.min(u, v, w) < -1e-6) continue;

            const z = u * a.z + v * b.z + w * c.z;
            const local = y * tileSize + x;
            if (z <= zbuffer[local]!) continue;
            zbuffer[local] = z;

            const offset = ((oy + y) * size + ox + x) * 4;
            const n: Vector = [
              u * a.n[0] + v * b.n[0] + w * c.n[0],
              u * a.n[1] + v * b.n[1] + w * c.n[1],
              u * a.n[2] + v * b.n[2] + w * c.n[2],
            ];
            const length = Math.max(1e-9, Math.hypot(...n));
            const sign = n[2] < 0 ? -1 : 1;

            for (let k = 0; k < 3; k++) {
              albedo[offset + k] = linearChannelToSrgbByte(u * a.c[k]! + v * b.c[k]! + w * c.c[k]!);
              normal[offset + k] = 127.5 * (1 + (n[k]! * sign) / length);
              depth[offset + k] = 255 * clamp(0.5 + z / source.depth);
            }
            albedo[offset + 3] = normal[offset + 3] = depth[offset + 3] = 255;
          }
        }
      }
    }

    // Dilate RGB into transparent padding without modifying coverage or crossing cells.
    let filled = new Uint8Array(tileSize * tileSize);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        filled[y * tileSize + x] = albedo[((oy + y) * size + ox + x) * 4 + 3] ? 1 : 0;
      }
    }
    for (let pass = 0; pass < 4; pass++) {
      const next = filled.slice();
      for (let y = 1; y < tileSize - 1; y++) {
        for (let x = 1; x < tileSize - 1; x++) {
          const index = y * tileSize + x;
          if (filled[index]) continue;
          const neighbor = [index - 1, index + 1, index - tileSize, index + tileSize].find(candidate => filled[candidate]);
          if (neighbor === undefined) continue;
          const target = ((oy + y) * size + ox + x) * 4;
          const sourceOffset = ((oy + Math.floor(neighbor / tileSize)) * size + ox + (neighbor % tileSize)) * 4;
          for (const map of [albedo, normal, depth]) {
            for (let k = 0; k < 3; k++) map[target + k] = map[sourceOffset + k]!;
          }
          next[index] = 1;
        }
      }
      filled = next;
    }
  }

  return { size, albedo, normal, depth };
}
