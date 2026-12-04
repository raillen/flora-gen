import { clamp, dotProduct, linearChannelToSrgbByte } from '../../core/geometry/vector';
import type { TreeRecipe } from '../../model/assets/tree';
import type { Vector } from '../../generators/vegetation/vegetation-v5';
import { createBakeSources } from '../../generators/vegetation/vegetation-v6';
import type { BakeSource } from '../../generators/vegetation/vegetation-v6';
import type { PbrPixelSet } from './pbr-engine';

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

const bakedPbrCache = new Map<string, PbrPixelSet>();
const MAX_BAKED_PBR_CACHE = 24;

export function clearBakedFlowerPbrCache(): void {
  bakedPbrCache.clear();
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
  // Pre-fill normal RGB with neutral tangent-space normal (128, 128, 255) while keeping alpha 0
  // so bilinear filtering at alpha edges never pulls black (0,0,0) normals onto petal rims.
  for (let i = 0; i < normal.length; i += 4) {
    normal[i] = 128;
    normal[i + 1] = 128;
    normal[i + 2] = 255;
  }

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

    // 6-pass 8-neighbor RGB dilation strictly confined inside each tile to prevent mipmap haloing
    // without modifying alpha coverage or bleeding across neighbor tiles.
    let filled = new Uint8Array(tileSize * tileSize);
    for (let y = 0; y < tileSize; y++) {
      for (let x = 0; x < tileSize; x++) {
        filled[y * tileSize + x] = albedo[((oy + y) * size + ox + x) * 4 + 3] ? 1 : 0;
      }
    }
    const neighborOffsets = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [1, -1], [-1, 1], [1, 1],
    ] as const;

    for (let pass = 0; pass < 6; pass++) {
      const next = filled.slice();
      for (let y = 1; y < tileSize - 1; y++) {
        for (let x = 1; x < tileSize - 1; x++) {
          const index = y * tileSize + x;
          if (filled[index]) continue;
          let sumAr = 0;
          let sumAg = 0;
          let sumAb = 0;
          let sumNr = 0;
          let sumNg = 0;
          let sumNb = 0;
          let sumD = 0;
          let count = 0;
          for (const [dx, dy] of neighborOffsets) {
            const nx = x + dx;
            const ny = y + dy;
            if (!filled[ny * tileSize + nx]) continue;
            const srcOff = ((oy + ny) * size + ox + nx) * 4;
            sumAr += albedo[srcOff]!;
            sumAg += albedo[srcOff + 1]!;
            sumAb += albedo[srcOff + 2]!;
            sumNr += normal[srcOff]!;
            sumNg += normal[srcOff + 1]!;
            sumNb += normal[srcOff + 2]!;
            sumD += depth[srcOff]!;
            count++;
          }
          if (count === 0) continue;
          const target = ((oy + y) * size + ox + x) * 4;
          albedo[target] = Math.round(sumAr / count);
          albedo[target + 1] = Math.round(sumAg / count);
          albedo[target + 2] = Math.round(sumAb / count);
          normal[target] = Math.round(sumNr / count);
          normal[target + 1] = Math.round(sumNg / count);
          normal[target + 2] = Math.round(sumNb / count);
          const avgD = Math.round(sumD / count);
          depth[target] = depth[target + 1] = depth[target + 2] = avgD;
          next[index] = 1;
        }
      }
      filled = next;
    }
  }

  return { size, albedo, normal, depth };
}

/**
 * Generates the complete 5-channel 4x4 baked floral PBR atlas for V6-V10 trees.
 * Matches bakedUV(tile, u, v) pixel-for-pixel for both baked cluster cards (tiles 0..10)
 * and individual frontal/side/bud cards (tiles 12..15).
 */
export function createBakedFlowerPbrPixels(recipe: TreeRecipe, resolution = 512): PbrPixelSet {
  const tileSize = Math.max(64, Math.min(512, Math.round(resolution / 4)));
  const p = recipe.parameters;
  const key = [
    tileSize,
    recipe.seed,
    p.ornamental ?? 'default',
    p.flowerColor ?? '',
    p.bloomStage ?? '',
    (p.flowerDiameter ?? 0.14).toFixed(3),
    (p.flowerScale ?? 1).toFixed(2),
    (p.flowersPerCluster ?? 11),
    (p.clusterSpread ?? 0.28).toFixed(2),
    (p.clusterDepth ?? 0.72).toFixed(2),
    (p.bloomOpening ?? 0.92).toFixed(2),
    (p.tubeRatio ?? 1).toFixed(2),
    (p.petalRuffle ?? 0.14).toFixed(2),
    (p.surfaceRoughness ?? 0.62).toFixed(2),
  ].join('|');

  const cached = bakedPbrCache.get(key);
  if (cached) {
    bakedPbrCache.delete(key);
    bakedPbrCache.set(key, cached);
    return cached;
  }

  const sources = createBakeSources(recipe);
  const baked = bakeFlowerMaps(sources, tileSize);
  const size = baked.size;
  const totalPixels = size * size;

  const albedo = new Uint8ClampedArray(baked.albedo);
  const normal = new Uint8ClampedArray(baked.normal);
  const roughness = new Uint8ClampedArray(totalPixels * 4);
  const ao = new Uint8ClampedArray(totalPixels * 4);
  const height = new Uint8ClampedArray(totalPixels * 4);

  const roughBase = p.surfaceRoughness ?? 0.60;

  for (let i = 0; i < totalPixels; i++) {
    const off = i * 4;
    const isCovered = baked.albedo[off + 3]! > 0;
    const depthNorm = baked.depth[off]! / 255;

    // Force full alpha on non-albedo PBR channels so previews & GPU uploads are clean opaque maps.
    normal[off + 3] = 255;

    if (isCovered) {
      // Subtle depth-based volumetric AO + rich micro-shading inside deep cluster pockets.
      const aoVal = clamp(0.48 + 0.54 * depthNorm, 0.42, 1.0);
      const shade = 0.86 + 0.16 * depthNorm;
      albedo[off] = Math.min(255, Math.round(albedo[off]! * shade));
      albedo[off + 1] = Math.min(255, Math.round(albedo[off + 1]! * shade));
      albedo[off + 2] = Math.min(255, Math.round(albedo[off + 2]! * shade));

      // Velvety petal roughness: slightly softer on exposed outer petals, rougher deep in throats.
      const roughVal = clamp(roughBase + (1 - depthNorm) * 0.16 - 0.04, 0.34, 0.92);
      const rByte = Math.round(roughVal * 255);
      const aoByte = Math.round(aoVal * 255);
      const hByte = baked.depth[off]!;

      roughness[off] = roughness[off + 1] = roughness[off + 2] = rByte;
      roughness[off + 3] = 255;
      ao[off] = ao[off + 1] = ao[off + 2] = aoByte;
      ao[off + 3] = 255;
      height[off] = height[off + 1] = height[off + 2] = hByte;
      height[off + 3] = 255;
    } else {
      const rByte = Math.round(clamp(roughBase, 0.34, 0.92) * 255);
      roughness[off] = roughness[off + 1] = roughness[off + 2] = rByte;
      roughness[off + 3] = 255;
      ao[off] = ao[off + 1] = ao[off + 2] = 225;
      ao[off + 3] = 255;
      height[off] = height[off + 1] = height[off + 2] = 0;
      height[off + 3] = 255;
    }
  }

  const result: PbrPixelSet = { size, albedo, normal, roughness, ao, height };
  if (bakedPbrCache.size >= MAX_BAKED_PBR_CACHE) {
    const oldest = bakedPbrCache.keys().next().value;
    if (oldest !== undefined) bakedPbrCache.delete(oldest);
  }
  bakedPbrCache.set(key, result);
  return result;
}
