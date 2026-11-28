import { clamp, lerp, smoothstep01 } from '../../core/geometry/vector';
import { samplePeriodicNoise, wrapGridIndex } from '../../core/noise';
import type { TreeParameters } from '../../model/assets/tree';

export interface BarkPixels {
  size: number;
  albedo: Uint8ClampedArray;
  normal: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
  height: Uint8ClampedArray;
}

interface CellField {
  nx: number;
  ny: number;
  points: Float32Array;
}

function hashCell(x: number, y: number, seed: number): number {
  let hash = Math.imul(x + seed, 374761393) ^ Math.imul(y + seed, 668265263);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967295;
}

function createCellField(nx: number, ny: number, seed: number): CellField {
  const points = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3;
      points[k] = 0.12 + hashCell(i, j, seed) * 0.76;
      points[k + 1] = 0.12 + hashCell(i, j, seed + 19) * 0.76;
      points[k + 2] = hashCell(i, j, seed + 61);
    }
  }
  return { nx, ny, points };
}

/** Periodic elongated cells: nearest/second-nearest distances provide plate boundaries. */
function sampleCellField(u: number, v: number, field: CellField) {
  const x = u * field.nx;
  const y = v * field.ny;
  const cellX = Math.floor(x);
  const cellY = Math.floor(y);
  let closest = Infinity;
  let secondClosest = Infinity;
  let tone = 0;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const xx = cellX + dx;
      const yy = cellY + dy;
      const k = (wrapGridIndex(yy, field.ny) * field.nx + wrapGridIndex(xx, field.nx)) * 3;
      const sx = xx + field.points[k]! - x;
      const sy = yy + field.points[k + 1]! - y;
      const distanceSq = sx * sx + sy * sy;
      if (distanceSq < closest) {
        secondClosest = closest;
        closest = distanceSq;
        tone = field.points[k + 2]!;
      } else if (distanceSq < secondClosest) {
        secondClosest = distanceSq;
      }
    }
  }
  return { edge: Math.max(0, Math.sqrt(secondClosest) - Math.sqrt(closest)), tone };
}

const barkProfiles = {
  oak: { base: [116, 82, 53], nx: 21, ny: 7, rough: 0.82, depth: 1.0 },
  willow: { base: [112, 91, 67], nx: 29, ny: 4, rough: 0.79, depth: 0.85 },
  maple: { base: [126, 110, 91], nx: 17, ny: 13, rough: 0.77, depth: 0.72 },
  birch: { base: [197, 190, 166], nx: 15, ny: 15, rough: 0.68, depth: 0.28 },
  ipe: { base: [120, 109, 90], nx: 24, ny: 8, rough: 0.86, depth: 0.95 },
} as const;

/** Original PBR data, tiled in both axes. Albedo contains pigment, not baked directional lighting. */
export function generateBarkPixelsV7(parameters: TreeParameters, size = 1024, artistic = false): BarkPixels {
  if (!Number.isInteger(size) || size < 64 || size > 2048) {
    throw new Error('Resolução de casca inválida.');
  }

  const species = parameters.ornamental ? 'ipe' : parameters.species;
  const profile = barkProfiles[species];
  const isBirch = species === 'birch';
  const seed = species.split('').reduce((sum, ch) => Math.imul(sum, 31) + ch.charCodeAt(0), 27);
  const coarseCells = createCellField(profile.nx, profile.ny, seed);
  const fineCells = createCellField(profile.nx * 2, profile.ny * 2 + 3, seed + 43);

  const albedo = new Uint8ClampedArray(size * size * 4);
  const normal = new Uint8ClampedArray(albedo.length);
  const roughness = new Uint8ClampedArray(albedo.length);
  const height = new Uint8ClampedArray(albedo.length);
  const heightField = new Float32Array(size * size);

  const fissures = parameters.barkFissures ?? 0.75;
  const relief = parameters.barkRelief ?? 0.8;
  const moss = parameters.moss ?? 0.15;
  const lichen = parameters.lichen ?? 0.15;
  const fibers = artistic ? (parameters.barkFibers ?? 0.65) : 0;
  const weathering = artistic ? (parameters.barkWeathering ?? 0.45) : 0;
  const ageFactor = parameters.age === 'old' ? 1.2 : parameters.age === 'young' ? 0.65 : 1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const cellIndex = y * size + x;
      const pixelOffset = cellIndex * 4;

      const warp = (samplePeriodicNoise(u, v, 5, 6, seed + 5) - 0.5) * 0.075 + (samplePeriodicNoise(u, v, 17, 19, seed + 9) - 0.5) * 0.017;
      const along = (samplePeriodicNoise(u, v, 9, 5, seed + 13) - 0.5) * 0.035;
      const fiberWarp = artistic ? (samplePeriodicNoise(u, v, 8, 17, seed + 203) - 0.5) * 0.05 * fibers : 0;

      const plate = sampleCellField(u + warp + fiberWarp, v + along, coarseCells);
      const small = sampleCellField(u + warp * 0.5 + fiberWarp, v + along, fineCells);
      const border = 1 - smoothstep01(plate.edge / (0.07 + 0.12 * fissures));
      const minor = 1 - smoothstep01(small.edge / 0.12);

      const grain = samplePeriodicNoise(u + warp, v, 94, 22, seed + 71);
      const micro = samplePeriodicNoise(u, v, 191, 167, seed + 79);
      const broad = samplePeriodicNoise(u, v, 7, 12, seed + 83);
      const lenticel = isBirch ? smoothstep01((samplePeriodicNoise(u, v, 19, 176, seed + 101) - 0.68) * 5) : 0;
      const peeling = isBirch ? smoothstep01((samplePeriodicNoise(u, v, 9, 36, seed + 109) - 0.55) * 3) : 0;
      const fiberNoise = artistic ? samplePeriodicNoise(u + warp + fiberWarp, v, isBirch ? 36 : 140, isBirch ? 120 : 14, seed + 213) : 0.5;
      const fiberRidge = artistic ? Math.pow(Math.abs(fiberNoise - 0.5) * 2, 1.6) : 0;
      const weatherMask = artistic
        ? smoothstep01((samplePeriodicNoise(u, v, 8, 12, seed + 221) * 0.75 + samplePeriodicNoise(u, v, 31, 43, seed + 223) * 0.25 - 0.30) * 2.0) * weathering
        : 0;

      const crack = isBirch ? lenticel * 0.2 * fissures : border * fissures * 0.45 + minor * fissures * 0.09;
      const plateHeight = isBirch ? 0.16 * peeling : 0.19 * plate.tone + 0.13 * smoothstep01(plate.edge / 0.34);
      heightField[cellIndex] = (0.42 + plateHeight + 0.13 * grain + 0.035 * micro - crack + fiberRidge * fibers * 0.13) * profile.depth * relief * ageFactor;

      const pigment = (broad - 0.5) * 28 + (plate.tone - 0.5) * (isBirch ? 9 : 28) + (grain - 0.5) * 17 + (micro - 0.5) * 9 + (fiberNoise - 0.5) * fibers * 29;
      const dark = isBirch ? lenticel * 112 * fissures + peeling * 12 : border * fissures * 52 * (1 - 0.38 * fibers) + minor * fissures * 13;

      const mossNoise = samplePeriodicNoise(u, v, 11, 8, seed + 151) * 0.7 + samplePeriodicNoise(u, v, 47, 35, seed + 157) * 0.3;
      const mossMask = smoothstep01((mossNoise - (0.79 - moss * 0.43)) * 6) * moss;
      const lichenNoise = samplePeriodicNoise(u, v, 33, 27, seed + 171) * 0.75 + samplePeriodicNoise(u, v, 93, 83, seed + 179) * 0.25;
      const lichenMask = smoothstep01((lichenNoise - (0.81 - lichen * 0.34)) * 9) * lichen * (1 - mossMask);

      const mossColor = [63, 88, 45];
      const lichenColor = [158, 164, 130];
      const weatheredTone = [151, 145, 127];

      for (let channel = 0; channel < 3; channel++) {
        const base =
          profile.base[channel]! + pigment - dark - (parameters.health === 'dead' ? 13 : 0) + (parameters.health === 'dry' && channel === 0 ? 9 : 0);
        const weathered = lerp(base, weatheredTone[channel]!, weatherMask * 0.62);
        albedo[pixelOffset + channel] = lerp(lerp(weathered, mossColor[channel]!, mossMask), lichenColor[channel]!, lichenMask);
      }
      albedo[pixelOffset + 3] = 255;

      const rough = clamp(profile.rough + border * 0.09 + (micro - 0.5) * 0.12 + mossMask * 0.08 - lichenMask * 0.07 + weatherMask * 0.06);
      for (let channel = 0; channel < 3; channel++) roughness[pixelOffset + channel] = rough * 255;
      roughness[pixelOffset + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const cellIndex = y * size + x;
      const pixelOffset = cellIndex * 4;
      const dx = ((heightField[y * size + ((x + 1) % size)]! - heightField[y * size + ((x + size - 1) % size)]!) * size) / 105;
      const dy = ((heightField[((y + 1) % size) * size + x]! - heightField[((y + size - 1) % size) * size + x]!) * size) / 105;
      const length = Math.hypot(dx, dy, 1);

      normal[pixelOffset] = 127.5 * (1 - dx / length);
      normal[pixelOffset + 1] = 127.5 * (1 + dy / length);
      normal[pixelOffset + 2] = 127.5 * (1 + 1 / length);
      normal[pixelOffset + 3] = 255;

      const heightByte = 255 * clamp(heightField[cellIndex]!);
      for (let channel = 0; channel < 3; channel++) height[pixelOffset + channel] = heightByte;
      height[pixelOffset + 3] = 255;
    }
  }

  return { size, albedo, normal, roughness, height };
}
