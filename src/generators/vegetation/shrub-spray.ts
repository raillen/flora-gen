import {
  addVectors,
  clamp,
  crossProduct,
  dotProduct,
  normalizeVector,
  scaleVector,
} from '../../core/geometry/vector';
import { plantMesh } from './cartoon-geometry';
import type { PlantMesh, Vec } from './cartoon-geometry';

export interface SprayGroup {
  axis: Vec;
  parts: PlantMesh[];
}

export interface SprayAtlas {
  width: number;
  height: number;
  albedo: Uint8Array<ArrayBuffer>;
  normal: Uint8Array<ArrayBuffer>;
  cards: number;
}

export interface SprayBakeOptions {
  tileSize: number;
  paletteSteps?: number;
  brushStrength?: number;
  brushScale?: number;
}

interface Projection {
  right: Vec;
  up: Vec;
  normal: Vec;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  depth: number;
}

const vectorAt = (values: readonly number[], index: number): Vec => [
  values[index * 3]!,
  values[index * 3 + 1]!,
  values[index * 3 + 2]!,
];

const toByte = (value: number): number => Math.round(clamp(value) * 255);
const edgeFunction = (ax: number, ay: number, bx: number, by: number, x: number, y: number): number =>
  (bx - ax) * (y - ay) - (by - ay) * (x - ax);

function computeProjection(group: SprayGroup, view: number, size: number): Projection {
  const up = Math.hypot(...group.axis) > 0.000001 ? normalizeVector(group.axis, 1e-9) : ([0, 1, 0] as Vec);
  const firstAxis = normalizeVector(crossProduct(up, Math.abs(up[1]) > 0.94 ? [1, 0, 0] : [0, 1, 0]), 1e-9);
  const right = view === 0 ? firstAxis : normalizeVector(crossProduct(up, firstAxis), 1e-9);
  const normal = normalizeVector(crossProduct(right, up), 1e-9);

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const part of group.parts) {
    for (let i = 0; i < part.positions.length / 3; i++) {
      const point = vectorAt(part.positions, i);
      const x = dotProduct(point, right);
      const y = dotProduct(point, up);
      const z = dotProduct(point, normal);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }

  const padding = Math.max(0.0005, (Math.max(maxX - minX, maxY - minY) * 3) / size);
  return {
    right,
    up,
    normal,
    minX: minX - padding,
    minY: minY - padding,
    maxX: maxX + padding,
    maxY: maxY + padding,
    depth: (minZ + maxZ) * 0.5,
  };
}

function dilateRgbOutsideAlpha(albedo: Uint8Array, size: number): void {
  // Dilate RGB outside coverage without changing alpha so linear filtering avoids black fringes.
  let filled = Uint8Array.from({ length: size * size }, (_, index) => (albedo[index * 4 + 3] === 255 ? 1 : 0));
  for (let pass = 0; pass < 2; pass++) {
    const source = albedo.slice();
    const previous = filled;
    filled = previous.slice();
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const offset = (y * size + x) * 4;
        if (previous[offset / 4]) continue;
        const candidates = [offset - 4, offset + 4, offset - size * 4, offset + size * 4];
        const nearest = candidates.find(candidate => previous[candidate / 4] === 1);
        if (nearest === undefined) continue;
        filled[offset / 4] = 1;
        for (let channel = 0; channel < 3; channel++) {
          albedo[offset + channel] = source[nearest + channel]!;
        }
      }
    }
  }
}

function rasterizeTile(group: SprayGroup, proj: Projection, size: number, options: SprayBakeOptions) {
  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(albedo.length);
  const depth = new Float32Array(size * size).fill(-Infinity);

  for (let i = 0; i < normal.length; i += 4) {
    normal[i] = 128;
    normal[i + 1] = 128;
    normal[i + 2] = 255;
    normal[i + 3] = 255;
  }

  for (const part of group.parts) {
    const projected = Array.from({ length: part.positions.length / 3 }, (_, index) => {
      const point = vectorAt(part.positions, index);
      return [
        ((dotProduct(point, proj.right) - proj.minX) / (proj.maxX - proj.minX)) * (size - 1),
        ((dotProduct(point, proj.up) - proj.minY) / (proj.maxY - proj.minY)) * (size - 1),
        dotProduct(point, proj.normal),
      ] as Vec;
    });

    for (let i = 0; i < part.indices.length; i += 3) {
      const ia = part.indices[i]!;
      const ib = part.indices[i + 1]!;
      const ic = part.indices[i + 2]!;
      const a = projected[ia]!;
      const b = projected[ib]!;
      const c = projected[ic]!;
      const area = edgeFunction(a[0], a[1], b[0], b[1], c[0], c[1]);
      if (Math.abs(area) < 1e-8) continue;

      const left = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const right = Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const bottom = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const top = Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      const na = vectorAt(part.normals, ia);
      const nb = vectorAt(part.normals, ib);
      const nc = vectorAt(part.normals, ic);
      const ca = vectorAt(part.colors, ia);
      const cb = vectorAt(part.colors, ib);
      const cc = vectorAt(part.colors, ic);

      for (let y = bottom; y <= top; y++) {
        for (let x = left; x <= right; x++) {
          const wa = edgeFunction(b[0], b[1], c[0], c[1], x, y) / area;
          const wb = edgeFunction(c[0], c[1], a[0], a[1], x, y) / area;
          const wc = 1 - wa - wb;
          if (Math.min(wa, wb, wc) < -1e-6) continue;

          const z = a[2] * wa + b[2] * wb + c[2] * wc;
          const pixel = y * size + x;
          if (z < depth[pixel]!) continue;
          depth[pixel] = z;

          const u = part.uvs[ia * 2]! * wa + part.uvs[ib * 2]! * wb + part.uvs[ic * 2]! * wc;
          const v = part.uvs[ia * 2 + 1]! * wa + part.uvs[ib * 2 + 1]! * wb + part.uvs[ic * 2 + 1]! * wc;
          const vein = part.name === 'foliage' ? Math.exp(-Math.pow((u - 0.5) / 0.055, 2)) * 0.12 : 0;
          const stroke = (options.brushStrength ?? 0) * 0.12 * Math.sin(v * (options.brushScale ?? 3) * 20 + u * 5);
          const color = addVectors(addVectors(scaleVector(ca, wa), scaleVector(cb, wb)), scaleVector(cc, wc));
          const offset = pixel * 4;

          for (let channel = 0; channel < 3; channel++) {
            let value = clamp(color[channel]! * (0.92 + vein + stroke));
            if (options.paletteSteps) {
              const steps = options.paletteSteps - 1;
              value = Math.pow(Math.round(Math.pow(value, 1 / 2.2) * steps) / steps, 2.2);
            }
            albedo[offset + channel] = toByte(value);
          }
          albedo[offset + 3] = 255;

          let interpolatedNormal = normalizeVector(
            addVectors(addVectors(scaleVector(na, wa), scaleVector(nb, wb)), scaleVector(nc, wc)),
            1e-9,
          );
          if (dotProduct(interpolatedNormal, proj.normal) < 0) {
            interpolatedNormal = scaleVector(interpolatedNormal, -1);
          }
          normal[offset] = toByte(dotProduct(interpolatedNormal, proj.right) * 0.5 + 0.5);
          normal[offset + 1] = toByte(dotProduct(interpolatedNormal, proj.up) * 0.5 + 0.5);
          normal[offset + 2] = toByte(dotProduct(interpolatedNormal, proj.normal) * 0.5 + 0.5);
        }
      }
    }
  }

  dilateRgbOutsideAlpha(albedo, size);
  return { albedo, normal };
}

function appendSprayCard(
  mesh: PlantMesh,
  proj: Projection,
  tileX: number,
  tileY: number,
  size: number,
  atlasSize: number,
): void {
  const base = mesh.positions.length / 3;
  for (const [u, v] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const) {
    const point = addVectors(
      addVectors(
        scaleVector(proj.right, proj.minX + (proj.maxX - proj.minX) * u),
        scaleVector(proj.up, proj.minY + (proj.maxY - proj.minY) * v),
      ),
      scaleVector(proj.normal, proj.depth),
    );
    mesh.positions.push(...point);
    mesh.normals.push(...proj.normal);
    mesh.colors.push(1, 1, 1);
    mesh.uvs.push((tileX + 0.5 + u * (size - 1)) / atlasSize, (tileY + 0.5 + v * (size - 1)) / atlasSize);
    // Use coherent bend across each card instead of independent leaf flutter.
    mesh.weights.push(0);
  }
  mesh.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

/** Bake two orthogonal views of each actual branch group. The CPU rasterizer is deterministic and DOM-free. */
export function bakeShrubSprays(
  groups: SprayGroup[],
  options: SprayBakeOptions,
): { mesh: PlantMesh; atlas: SprayAtlas } | undefined {
  const validGroups = groups.filter(group => group.parts.some(part => part.name !== 'bark' && part.indices.length > 0));
  if (!validGroups.length) return undefined;

  const columns = Math.ceil(Math.sqrt(validGroups.length * 2));
  const tileSize = Math.max(16, Math.min(options.tileSize, Math.floor(2048 / columns)));
  const atlasSize = columns * tileSize;
  const albedo = new Uint8Array(atlasSize * atlasSize * 4);
  const normal = new Uint8Array(albedo.length);
  const mesh = plantMesh('foliage');

  for (const [index, group] of validGroups.entries()) {
    for (let view = 0; view < 2; view++) {
      const tile = index * 2 + view;
      const tileX = (tile % columns) * tileSize;
      const tileY = Math.floor(tile / columns) * tileSize;
      const proj = computeProjection(group, view, tileSize);
      const pixels = rasterizeTile(group, proj, tileSize, options);
      for (let y = 0; y < tileSize; y++) {
        const sourceOffset = y * tileSize * 4;
        const targetOffset = ((tileY + y) * atlasSize + tileX) * 4;
        albedo.set(pixels.albedo.subarray(sourceOffset, sourceOffset + tileSize * 4), targetOffset);
        normal.set(pixels.normal.subarray(sourceOffset, sourceOffset + tileSize * 4), targetOffset);
      }
      appendSprayCard(mesh, proj, tileX, tileY, tileSize, atlasSize);
    }
  }

  return {
    mesh,
    atlas: { width: atlasSize, height: atlasSize, albedo, normal, cards: validGroups.length * 2 },
  };
}
