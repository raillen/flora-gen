import { clamp } from '../../core/geometry/vector';
import type { ShrubType } from '../../model/assets/shrub';
import type { OrnamentalPreset, TreeParameters, TreeSeason, TreeSpecies } from '../../model/assets/tree';
import { materialDefaultsV10, vegetationDefaults, woodDefaultsV7 } from '../../model/assets/tree';

export interface PbrPixelSet {
  size: number;
  albedo: Uint8ClampedArray;
  normal: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
  ao: Uint8ClampedArray;
  height: Uint8ClampedArray;
}

export type PbrChannelKey = 'albedo' | 'normal' | 'roughness' | 'ao' | 'height';

type Rgb = [number, number, number];

const MAX_CACHE_ENTRIES = 28;
const pbrCache = new Map<string, PbrPixelSet>();

function getCachedPbr(key: string, build: () => PbrPixelSet): PbrPixelSet {
  const existing = pbrCache.get(key);
  if (existing) {
    // Refresh LRU order
    pbrCache.delete(key);
    pbrCache.set(key, existing);
    return existing;
  }
  const created = build();
  pbrCache.set(key, created);
  if (pbrCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = pbrCache.keys().next().value;
    if (oldestKey !== undefined) pbrCache.delete(oldestKey);
  }
  return created;
}

export function clearPbrEngineCache(): void {
  pbrCache.clear();
}

export function parseHexRgb(hex: string, fallback: Rgb = [0.4, 0.55, 0.28]): Rgb {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  const f = clamp(t);
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f,
  ];
}

function scaleRgb(color: Rgb, factor: number): Rgb {
  return [clamp(color[0] * factor), clamp(color[1] * factor), clamp(color[2] * factor)];
}

function shiftRgb(color: Rgb, dr: number, dg: number, db: number): Rgb {
  return [clamp(color[0] + dr), clamp(color[1] + dg), clamp(color[2] + db)];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Fast deterministic integer hash returning [0, 1). */
function hash2i(x: number, y: number, seed: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Tileable periodic value noise on [0, periodX) x [0, periodY). */
function tileNoise(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const x = ((u % 1) + 1) % 1 * periodX;
  const y = ((v % 1) + 1) % 1 * periodY;
  const x0 = Math.floor(x) % periodX;
  const y0 = Math.floor(y) % periodY;
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;
  const fx = x - Math.floor(x);
  const fy = y - Math.floor(y);
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = hash2i(x0, y0, seed);
  const n10 = hash2i(x1, y0, seed);
  const n01 = hash2i(x0, y1, seed);
  const n11 = hash2i(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u: number, v: number, px: number, py: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = px;
  let fy = py;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, fx, fy, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

function tileRidged(u: number, v: number, px: number, py: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.55;
  let norm = 0;
  let fx = px;
  let fy = py;
  for (let i = 0; i < octaves; i++) {
    const n = tileNoise(u, v, fx, fy, seed + i * 53);
    const ridge = 1 - Math.abs(2 * n - 1);
    sum += ridge * ridge * amp;
    norm += amp;
    amp *= 0.48;
    fx *= 2;
    fy *= 2;
  }
  return sum / norm;
}

/** Deterministic PRNG for procedural botanical drawing. */
function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build tangent-space normal map from a scalar height field via Sobel filter. */
function buildNormalFromHeight(
  heights: Float32Array,
  size: number,
  strength: number,
  wrap: boolean,
): Uint8ClampedArray {
  const normal = new Uint8ClampedArray(size * size * 4);
  const sample = (x: number, y: number): number => {
    const sx = wrap ? ((x % size) + size) % size : Math.max(0, Math.min(size - 1, x));
    const sy = wrap ? ((y % size) + size) % size : Math.max(0, Math.min(size - 1, y));
    return heights[sy * size + sx]!;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const offset = (y * size + x) * 4;
      normal[offset] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      normal[offset + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      normal[offset + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      normal[offset + 3] = 255;
    }
  }
  return normal;
}

/** Encode scalar [0,1] Float32Array to RGBA grayscale Uint8ClampedArray. */
function scalarFieldToRgba(field: Float32Array, size: number): Uint8ClampedArray {
  const output = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const byte = Math.round(clamp(field[i]!) * 255);
    const offset = i * 4;
    output[offset] = byte;
    output[offset + 1] = byte;
    output[offset + 2] = byte;
    output[offset + 3] = 255;
  }
  return output;
}

/** Fast multi-pass RGB dilation into transparent pixels to prevent dark halos on alpha cutouts. */
function dilateAlphaCutout(albedo: Uint8ClampedArray, size: number, passes = 5): void {
  const next = new Uint8ClampedArray(albedo.length);
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ] as const;

  let src: Uint8ClampedArray = albedo;
  let dst: Uint8ClampedArray = next;
  for (let pass = 0; pass < passes; pass++) {
    dst.set(src);
    let changed = false;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4;
        if (src[offset + 3]! >= 24) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
          const no = (ny * size + nx) * 4;
          if (src[no + 3]! >= 24) {
            r += src[no]!;
            g += src[no + 1]!;
            b += src[no + 2]!;
            count++;
          }
        }
        if (count > 0) {
          dst[offset] = Math.round(r / count);
          dst[offset + 1] = Math.round(g / count);
          dst[offset + 2] = Math.round(b / count);
          // Mark temporarily filled in alpha channel only for subsequent passes, restore 0 at end
          dst[offset + 3] = 24;
          changed = true;
        }
      }
    }
    const tmp = src;
    src = dst;
    dst = tmp;
    if (!changed) break;
  }

  // Restore exact original alpha channel while keeping dilated RGB
  for (let i = 0; i < albedo.length; i += 4) {
    if (albedo[i + 3]! < 24 && src[i + 3]! >= 24) {
      albedo[i] = src[i]!;
      albedo[i + 1] = src[i + 1]!;
      albedo[i + 2] = src[i + 2]!;
    }
  }
}

interface TileClipRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Jointly dilates Albedo RGB, Height, Roughness, and AO from opaque pixels into transparent
 * cutout padding while respecting atlas tile boundaries. Eliminates dark mipmap halos AND
 * normal-map cliff rings around alpha-cutout leaves.
 */
function dilatePbrAlphaCutout(buffers: CanvasPbrBuffers, passes = 8, tileGrid = 1): void {
  const size = buffers.size;
  const pixelCount = size * size;
  const tileSize = tileGrid > 1 ? Math.floor(size / tileGrid) : size;
  const dirs = [
    [-1, 0], [1, 0], [0, -1], [0, 1],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ] as const;

  let srcMask = new Uint8Array(pixelCount);
  let dstMask = new Uint8Array(pixelCount);
  const origAlpha = new Uint8Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const a = buffers.albedo[i * 4 + 3]!;
    origAlpha[i] = a;
    srcMask[i] = a >= 110 ? 1 : 0;
  }

  let srcRgb = new Uint8ClampedArray(buffers.albedo);
  let dstRgb = new Uint8ClampedArray(buffers.albedo);
  let srcH = new Float32Array(buffers.heights);
  let dstH = new Float32Array(buffers.heights);
  let srcR = new Float32Array(buffers.roughness);
  let dstR = new Float32Array(buffers.roughness);
  let srcA = new Float32Array(buffers.ao);
  let dstA = new Float32Array(buffers.ao);

  for (let pass = 0; pass < passes; pass++) {
    dstMask.set(srcMask);
    dstRgb.set(srcRgb);
    dstH.set(srcH);
    dstR.set(srcR);
    dstA.set(srcA);
    let changed = false;

    for (let y = 0; y < size; y++) {
      const tileY = tileGrid > 1 ? Math.floor(y / tileSize) : 0;
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        if (srcMask[idx]) continue;
        const tileX = tileGrid > 1 ? Math.floor(x / tileSize) : 0;
        let r = 0;
        let g = 0;
        let b = 0;
        let h = 0;
        let rough = 0;
        let ao = 0;
        let count = 0;

        for (const [dx, dy] of dirs) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= size || ny < 0 || ny >= size) continue;
          if (tileGrid > 1 && (Math.floor(nx / tileSize) !== tileX || Math.floor(ny / tileSize) !== tileY)) continue;
          const nIdx = ny * size + nx;
          if (!srcMask[nIdx]) continue;
          const no = nIdx * 4;
          r += srcRgb[no]!;
          g += srcRgb[no + 1]!;
          b += srcRgb[no + 2]!;
          h += srcH[nIdx]!;
          rough += srcR[nIdx]!;
          ao += srcA[nIdx]!;
          count++;
        }

        if (count > 0) {
          const offset = idx * 4;
          dstRgb[offset] = Math.round(r / count);
          dstRgb[offset + 1] = Math.round(g / count);
          dstRgb[offset + 2] = Math.round(b / count);
          dstH[idx] = h / count;
          dstR[idx] = rough / count;
          dstA[idx] = ao / count;
          dstMask[idx] = 1;
          changed = true;
        }
      }
    }

    [srcMask, dstMask] = [dstMask, srcMask];
    [srcRgb, dstRgb] = [dstRgb, srcRgb];
    [srcH, dstH] = [dstH, srcH];
    [srcR, dstR] = [dstR, srcR];
    [srcA, dstA] = [dstA, srcA];
    if (!changed) break;
  }

  for (let i = 0; i < pixelCount; i++) {
    const offset = i * 4;
    if (origAlpha[i]! < 110 && srcMask[i]) {
      buffers.albedo[offset] = srcRgb[offset]!;
      buffers.albedo[offset + 1] = srcRgb[offset + 1]!;
      buffers.albedo[offset + 2] = srcRgb[offset + 2]!;
      buffers.heights[i] = srcH[i]!;
      buffers.roughness[i] = srcR[i]!;
      buffers.ao[i] = srcA[i]!;
    }
    buffers.albedo[offset + 3] = origAlpha[i]!;
  }
}

/* -------------------------------------------------------------------------- */
/*  1. PROCEDURAL BARK PBR ENGINE (Trees & Shrubs)                            */
/* -------------------------------------------------------------------------- */

interface BarkSpeciesPalette {
  ridge: Rgb;
  mid: Rgb;
  crevice: Rgb;
  weather: Rgb;
  baseRoughness: number;
  ridgeScaleX: number;
  ridgeScaleY: number;
  birchLenticels?: boolean;
  diagonalBraids?: boolean;
  ringedPalm?: boolean;
  horizontalRings?: boolean;
  peelingStrips?: boolean;
  smoothBarrel?: boolean;
}

export type BarkSpeciesId = TreeSpecies | 'ipe' | 'shrub' | 'cherry' | 'paineira';

const BARK_SPECIES_PALETTES: Record<BarkSpeciesId, BarkSpeciesPalette> = {
  oak: {
    ridge: [0.39, 0.31, 0.24],
    mid: [0.27, 0.21, 0.16],
    crevice: [0.12, 0.09, 0.07],
    weather: [0.47, 0.44, 0.39],
    baseRoughness: 0.86,
    ridgeScaleX: 12,
    ridgeScaleY: 3,
  },
  ipe: {
    ridge: [0.36, 0.30, 0.25],
    mid: [0.24, 0.20, 0.16],
    crevice: [0.11, 0.09, 0.08],
    weather: [0.51, 0.48, 0.43],
    baseRoughness: 0.88,
    ridgeScaleX: 14,
    ridgeScaleY: 4,
  },
  cherry: {
    ridge: [0.34, 0.19, 0.16],
    mid: [0.24, 0.13, 0.11],
    crevice: [0.56, 0.38, 0.28],
    weather: [0.38, 0.24, 0.20],
    baseRoughness: 0.56,
    ridgeScaleX: 6,
    ridgeScaleY: 16,
    birchLenticels: true,
  },
  paineira: {
    ridge: [0.44, 0.46, 0.36],
    mid: [0.32, 0.34, 0.25],
    crevice: [0.16, 0.17, 0.13],
    weather: [0.52, 0.52, 0.44],
    baseRoughness: 0.80,
    ridgeScaleX: 12,
    ridgeScaleY: 3,
  },
  willow: {
    ridge: [0.40, 0.35, 0.27],
    mid: [0.28, 0.24, 0.18],
    crevice: [0.14, 0.12, 0.09],
    weather: [0.46, 0.45, 0.38],
    baseRoughness: 0.84,
    ridgeScaleX: 14,
    ridgeScaleY: 3,
    diagonalBraids: true,
  },
  maple: {
    ridge: [0.46, 0.42, 0.38],
    mid: [0.34, 0.31, 0.27],
    crevice: [0.18, 0.16, 0.14],
    weather: [0.56, 0.54, 0.50],
    baseRoughness: 0.78,
    ridgeScaleX: 10,
    ridgeScaleY: 4,
  },
  birch: {
    ridge: [0.90, 0.87, 0.82],
    mid: [0.78, 0.74, 0.67],
    crevice: [0.22, 0.19, 0.16],
    weather: [0.85, 0.81, 0.74],
    baseRoughness: 0.64,
    ridgeScaleX: 6,
    ridgeScaleY: 16,
    birchLenticels: true,
  },
  pine: {
    ridge: [0.54, 0.32, 0.21],
    mid: [0.36, 0.20, 0.14],
    crevice: [0.14, 0.08, 0.06],
    weather: [0.58, 0.44, 0.34],
    baseRoughness: 0.88,
    ridgeScaleX: 10,
    ridgeScaleY: 5,
  },
  spruce: {
    ridge: [0.34, 0.25, 0.22],
    mid: [0.22, 0.16, 0.14],
    crevice: [0.09, 0.07, 0.06],
    weather: [0.44, 0.38, 0.35],
    baseRoughness: 0.90,
    ridgeScaleX: 14,
    ridgeScaleY: 6,
  },
  cypress: {
    ridge: [0.46, 0.40, 0.34],
    mid: [0.31, 0.27, 0.23],
    crevice: [0.14, 0.12, 0.10],
    weather: [0.54, 0.50, 0.44],
    baseRoughness: 0.86,
    ridgeScaleX: 18,
    ridgeScaleY: 2,
  },
  araucaria: {
    ridge: [0.42, 0.27, 0.21],
    mid: [0.27, 0.18, 0.14],
    crevice: [0.10, 0.07, 0.06],
    weather: [0.50, 0.42, 0.37],
    baseRoughness: 0.88,
    ridgeScaleX: 8,
    ridgeScaleY: 10,
    horizontalRings: true,
  },
  sequoia: {
    ridge: [0.56, 0.25, 0.14],
    mid: [0.39, 0.16, 0.09],
    crevice: [0.16, 0.06, 0.04],
    weather: [0.58, 0.36, 0.24],
    baseRoughness: 0.90,
    ridgeScaleX: 16,
    ridgeScaleY: 2,
  },
  palm: {
    ridge: [0.58, 0.53, 0.46],
    mid: [0.45, 0.41, 0.35],
    crevice: [0.22, 0.19, 0.16],
    weather: [0.66, 0.63, 0.58],
    baseRoughness: 0.80,
    ridgeScaleX: 6,
    ridgeScaleY: 14,
    ringedPalm: true,
  },
  coconut: {
    ridge: [0.50, 0.43, 0.35],
    mid: [0.37, 0.31, 0.25],
    crevice: [0.17, 0.14, 0.11],
    weather: [0.58, 0.53, 0.46],
    baseRoughness: 0.84,
    ridgeScaleX: 8,
    ridgeScaleY: 16,
    ringedPalm: true,
  },
  baobab: {
    ridge: [0.64, 0.59, 0.54],
    mid: [0.52, 0.47, 0.43],
    crevice: [0.32, 0.29, 0.26],
    weather: [0.72, 0.68, 0.63],
    baseRoughness: 0.72,
    ridgeScaleX: 6,
    ridgeScaleY: 6,
    smoothBarrel: true,
  },
  banyan: {
    ridge: [0.52, 0.48, 0.43],
    mid: [0.38, 0.34, 0.30],
    crevice: [0.18, 0.16, 0.14],
    weather: [0.60, 0.57, 0.51],
    baseRoughness: 0.82,
    ridgeScaleX: 14,
    ridgeScaleY: 3,
    diagonalBraids: true,
  },
  eucalyptus: {
    ridge: [0.80, 0.78, 0.70],
    mid: [0.56, 0.60, 0.50],
    crevice: [0.46, 0.28, 0.18],
    weather: [0.84, 0.82, 0.76],
    baseRoughness: 0.68,
    ridgeScaleX: 6,
    ridgeScaleY: 2,
    peelingStrips: true,
  },
  jatoba: {
    ridge: [0.36, 0.30, 0.25],
    mid: [0.24, 0.20, 0.16],
    crevice: [0.10, 0.08, 0.07],
    weather: [0.48, 0.45, 0.39],
    baseRoughness: 0.88,
    ridgeScaleX: 14,
    ridgeScaleY: 3,
  },
  bonsai: {
    ridge: [0.46, 0.40, 0.34],
    mid: [0.32, 0.27, 0.23],
    crevice: [0.14, 0.12, 0.10],
    weather: [0.56, 0.52, 0.46],
    baseRoughness: 0.84,
    ridgeScaleX: 14,
    ridgeScaleY: 4,
  },
  apple: {
    ridge: [0.43, 0.36, 0.30],
    mid: [0.31, 0.25, 0.21],
    crevice: [0.15, 0.12, 0.10],
    weather: [0.53, 0.49, 0.43],
    baseRoughness: 0.84,
    ridgeScaleX: 12,
    ridgeScaleY: 4,
  },
  orange: {
    ridge: [0.45, 0.42, 0.35],
    mid: [0.33, 0.31, 0.25],
    crevice: [0.18, 0.16, 0.13],
    weather: [0.54, 0.53, 0.45],
    baseRoughness: 0.76,
    ridgeScaleX: 10,
    ridgeScaleY: 4,
  },
  lemon: {
    ridge: [0.48, 0.45, 0.37],
    mid: [0.36, 0.34, 0.27],
    crevice: [0.19, 0.18, 0.14],
    weather: [0.56, 0.55, 0.47],
    baseRoughness: 0.74,
    ridgeScaleX: 10,
    ridgeScaleY: 4,
  },
  mango: {
    ridge: [0.38, 0.32, 0.26],
    mid: [0.26, 0.22, 0.18],
    crevice: [0.12, 0.10, 0.08],
    weather: [0.48, 0.45, 0.39],
    baseRoughness: 0.86,
    ridgeScaleX: 14,
    ridgeScaleY: 4,
  },
  jabuticaba: {
    ridge: [0.72, 0.54, 0.42],
    mid: [0.50, 0.46, 0.36],
    crevice: [0.28, 0.24, 0.20],
    weather: [0.76, 0.64, 0.52],
    baseRoughness: 0.66,
    ridgeScaleX: 5,
    ridgeScaleY: 3,
    peelingStrips: true,
  },
  peach: {
    ridge: [0.40, 0.30, 0.25],
    mid: [0.28, 0.20, 0.17],
    crevice: [0.15, 0.10, 0.09],
    weather: [0.50, 0.42, 0.37],
    baseRoughness: 0.78,
    ridgeScaleX: 10,
    ridgeScaleY: 6,
  },
  shrub: {
    ridge: [0.41, 0.32, 0.24],
    mid: [0.29, 0.22, 0.16],
    crevice: [0.16, 0.11, 0.08],
    weather: [0.45, 0.42, 0.34],
    baseRoughness: 0.82,
    ridgeScaleX: 10,
    ridgeScaleY: 2,
  },
};

export interface BarkPbrInput {
  species: BarkSpeciesId;
  barkRelief?: number;
  barkFissures?: number;
  barkFibers?: number;
  barkWeathering?: number;
  moss?: number;
  lichen?: number;
  barkColor?: string;
  surfaceRoughness?: number;
  health?: TreeParameters['health'];
  enhancedV10?: boolean;
}

export function generateBarkPbrPixels(input: BarkPbrInput, size = 512): PbrPixelSet {
  const relief = input.barkRelief ?? vegetationDefaults.barkRelief;
  const fissures = input.barkFissures ?? woodDefaultsV7.barkFissures;
  const fibers = input.barkFibers ?? materialDefaultsV10.barkFibers;
  const weathering = input.barkWeathering ?? materialDefaultsV10.barkWeathering;
  const moss = input.moss ?? vegetationDefaults.moss;
  const lichen = input.lichen ?? woodDefaultsV7.lichen;
  const health = input.health ?? 'healthy';
  const enhanced = input.enhancedV10 ?? true;
  const cacheKey = `bark:${size}:${input.species}:${relief.toFixed(2)}:${fissures.toFixed(2)}:${fibers.toFixed(2)}:${weathering.toFixed(2)}:${moss.toFixed(2)}:${lichen.toFixed(2)}:${input.barkColor ?? ''}:${input.surfaceRoughness?.toFixed(2) ?? ''}:${health}:${enhanced ? 1 : 0}`;

  return getCachedPbr(cacheKey, () => {
    const basePalette = BARK_SPECIES_PALETTES[input.species];
    let ridgeColor = basePalette.ridge;
    let midColor = basePalette.mid;
    let creviceColor = basePalette.crevice;
    let weatherColor = basePalette.weather;

    if (input.barkColor) {
      const tint = parseHexRgb(input.barkColor, ridgeColor);
      ridgeColor = mixRgb(ridgeColor, shiftRgb(tint, 0.08, 0.07, 0.05), 0.78);
      midColor = mixRgb(midColor, scaleRgb(tint, 0.72), 0.78);
      creviceColor = mixRgb(creviceColor, scaleRgb(tint, 0.36), 0.78);
    }

    if (health === 'dead') {
      ridgeColor = mixRgb(ridgeColor, [0.42, 0.40, 0.37], 0.55);
      midColor = mixRgb(midColor, [0.28, 0.27, 0.25], 0.55);
    } else if (health === 'dry') {
      ridgeColor = mixRgb(ridgeColor, [0.46, 0.38, 0.29], 0.25);
    }

    const mossColor: Rgb = [0.22, 0.36, 0.16];
    const mossDeep: Rgb = [0.13, 0.24, 0.09];
    const lichenColor: Rgb = [0.64, 0.69, 0.56];

    const pixelCount = size * size;
    const albedo = new Uint8ClampedArray(pixelCount * 4);
    const heights = new Float32Array(pixelCount);
    const roughField = new Float32Array(pixelCount);
    const aoField = new Float32Array(pixelCount);

    const seedOffset = input.species === 'birch' ? 11 : input.species === 'willow' ? 23 : input.species === 'maple' ? 37 : input.species === 'ipe' ? 51 : input.species === 'shrub' ? 71 : 7;

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;

        // Domain warp for natural organic curvature of bark plates
        const warpU = (tileFbm(u, v, 4, 4, 3, 101 + seedOffset) - 0.5) * 0.13;
        const warpV = (tileFbm(u, v, 4, 4, 3, 211 + seedOffset) - 0.5) * 0.09;
        const wu = basePalette.diagonalBraids ? u + v * 0.22 + warpU : u + warpU;
        const wv = v + warpV;

        let h: number;
        let creviceMask: number;
        let color: Rgb;
        let rough = basePalette.baseRoughness;

        if (basePalette.birchLenticels) {
          // Papery birch or glossy cherry bark with crisp horizontal lenticels and peeling strips
          const paperGrain = tileFbm(wu, wv, 8, 28, 3, 307 + seedOffset);
          const peelBand = tileRidged(u, v + warpV * 0.4, 4, 14, 2, 409 + seedOffset);
          const lenticelRaw = tileNoise(u + warpU * 0.35, v, 10, 52, 503 + seedOffset);
          const lenticel = smoothstep(0.76 - fissures * 0.16, 0.90 - fissures * 0.10, lenticelRaw);
          const darkScars = smoothstep(0.74 - fissures * 0.18, 0.92, tileFbm(u, v, 5, 6, 3, 613 + seedOffset));
          const fineFibers = enhanced ? tileNoise(u, v, 32, 84, 719 + seedOffset) * 0.08 * fibers : 0;

          h = clamp(0.74 + (paperGrain - 0.5) * 0.16 + peelBand * 0.12 - lenticel * (0.36 + fissures * 0.26) - darkScars * (0.28 + fissures * 0.2) + fineFibers);
          creviceMask = clamp(lenticel * 0.85 + darkScars * 0.72);
          color = mixRgb(midColor, ridgeColor, smoothstep(0.45, 0.86, h));
          if (input.species === 'birch') {
            color = mixRgb(color, [0.76, 0.65, 0.50], smoothstep(0.68, 0.92, peelBand) * 0.42);
          }
          color = mixRgb(color, creviceColor, creviceMask * 0.86);
          rough = clamp(basePalette.baseRoughness - (1 - creviceMask) * 0.14 + darkScars * 0.24);
        } else if (basePalette.ringedPalm) {
          // Tropical palm & coconut trunk with horizontal annular leaf-scar rings and fibrous vertical grain
          const ringFreq = input.species === 'coconut' ? 14 : 11;
          const ringWave = Math.sin((v + warpV * 0.18) * Math.PI * 2 * ringFreq);
          const ringCrease = smoothstep(0.42, 0.96, -ringWave);
          const fibrous = tileFbm(wu, wv, 22, 6, 3, 353 + seedOffset);
          const micro = tileNoise(u, v, 48, 16, 467 + seedOffset);
          h = clamp(0.68 - ringCrease * (0.36 + fissures * 0.24) + (fibrous - 0.5) * 0.22 + (micro - 0.5) * 0.10 * fibers);
          creviceMask = clamp(ringCrease * 0.85 + (1 - fibrous) * 0.20);
          color = mixRgb(creviceColor, midColor, smoothstep(0.15, 0.55, h));
          color = mixRgb(color, ridgeColor, smoothstep(0.55, 0.88, h));
          if (enhanced && weathering > 0.01) {
            const wNoise = tileFbm(u, v, 6, 10, 3, 739 + seedOffset);
            color = mixRgb(color, weatherColor, smoothstep(0.45, 0.85, wNoise) * weathering * 0.44);
          }
          rough = clamp(basePalette.baseRoughness + ringCrease * 0.10 - (fibrous - 0.5) * 0.08);
        } else if (basePalette.peelingStrips) {
          // Mottled exfoliating bark plates & ribbons (Eucalyptus cream/sage/russet, Jabuticaba salmon/olive)
          const patchA = tileFbm(wu, wv, basePalette.ridgeScaleX, basePalette.ridgeScaleY, 4, 389 + seedOffset);
          const patchB = tileFbm(wu + 0.37, wv + 0.21, basePalette.ridgeScaleX * 2, basePalette.ridgeScaleY * 2, 3, 509 + seedOffset);
          const edgeMask = smoothstep(0.46, 0.54, patchA);
          const stripEdge = smoothstep(0.0, 0.06, Math.abs(patchA - 0.5));
          const fineGrain = tileNoise(u, v, 36, 14, 617 + seedOffset);
          h = clamp(0.48 + edgeMask * 0.26 + (patchB - 0.5) * 0.14 - (1 - stripEdge) * 0.18 + (fineGrain - 0.5) * 0.06 * fibers);
          creviceMask = clamp((1 - stripEdge) * 0.65 + (1 - edgeMask) * 0.20);
          color = mixRgb(midColor, ridgeColor, edgeMask);
          color = mixRgb(color, creviceColor, smoothstep(0.64, 0.88, patchB) * 0.68 + (1 - stripEdge) * 0.35);
          if (enhanced && weathering > 0.01) {
            const wNoise = tileFbm(u, v, 6, 6, 3, 743 + seedOffset);
            color = mixRgb(color, weatherColor, smoothstep(0.55, 0.88, wNoise) * weathering * 0.34);
          }
          rough = clamp(basePalette.baseRoughness + (1 - stripEdge) * 0.14 - edgeMask * 0.08);
        } else if (basePalette.smoothBarrel) {
          // Smooth elephant-skin African Baobab trunk with gentle horizontal folds and mineral sheen
          const folds = Math.sin((v + warpV * 0.35) * Math.PI * 2 * 7) * 0.5 + 0.5;
          const broad = tileFbm(wu, wv, 5, 5, 4, 397 + seedOffset);
          const micro = tileNoise(u, v, 32, 32, 541 + seedOffset);
          h = clamp(0.56 + (broad - 0.5) * 0.28 + (folds - 0.5) * 0.14 + (micro - 0.5) * 0.06 * fibers);
          creviceMask = clamp((1 - broad) * 0.40 + (1 - folds) * 0.22);
          color = mixRgb(creviceColor, midColor, smoothstep(0.18, 0.54, h));
          color = mixRgb(color, ridgeColor, smoothstep(0.52, 0.88, h));
          if (enhanced && weathering > 0.01) {
            color = mixRgb(color, weatherColor, smoothstep(0.52, 0.86, broad) * weathering * 0.40);
          }
          rough = clamp(basePalette.baseRoughness - (h - 0.5) * 0.14 + (micro - 0.5) * 0.06);
        } else {
          // Deep furrowed ridged plates + cross-cracks + fibrous vertical micro-grain
          const primaryRidge = tileRidged(wu, wv, basePalette.ridgeScaleX, basePalette.ridgeScaleY, 4, 311 + seedOffset);
          const secondaryPlate = tileFbm(wu, wv, basePalette.ridgeScaleX * 2, basePalette.ridgeScaleY * 2, 3, 419 + seedOffset);
          const crossCrack = tileRidged(wu, wv, basePalette.ridgeScaleX, basePalette.ridgeScaleY * 5, 2, 521 + seedOffset);
          const microFiber = tileNoise(wu, wv, 48, 12, 631 + seedOffset);
          const horizBand = basePalette.horizontalRings
            ? 0.82 + 0.18 * (0.5 + 0.5 * Math.sin((v + warpV * 0.22) * Math.PI * 2 * 10))
            : 1;

          const fissureDepth = 0.35 + fissures * 0.65;
          const plate = Math.pow(clamp(primaryRidge), 0.72 + fissureDepth * 0.88);
          const cracks = smoothstep(0.16, 0.55, crossCrack);
          const fiberDetail = enhanced ? (microFiber - 0.5) * 0.18 * fibers : (microFiber - 0.5) * 0.06;

          h = clamp(plate * (0.76 + 0.24 * secondaryPlate) * (0.78 + 0.22 * cracks) * horizBand + fiberDetail);
          creviceMask = clamp(1 - smoothstep(0.14, 0.62, h));

          color = mixRgb(creviceColor, midColor, smoothstep(0.08, 0.44, h));
          color = mixRgb(color, ridgeColor, smoothstep(0.42, 0.86, h));

          // Organic weathering on raised bark ridges
          if (enhanced && weathering > 0.01) {
            const weatherNoise = tileFbm(u, v, 8, 8, 3, 733 + seedOffset);
            const weatherMask = smoothstep(0.45, 0.88, h) * smoothstep(0.40, 0.82, weatherNoise) * weathering;
            color = mixRgb(color, weatherColor, weatherMask * 0.52);
          }

          // Subtle micro color grain
          const microTone = 0.91 + secondaryPlate * 0.18 + (microFiber - 0.5) * 0.09;
          color = scaleRgb(color, microTone);
          rough = clamp(basePalette.baseRoughness + creviceMask * 0.12 - smoothstep(0.7, 0.96, h) * 0.08);
        }

        // Velvety organic moss settling into damp crevices
        if (moss > 0.01 && health !== 'dead') {
          const mossField = tileFbm(u, v, 6, 6, 4, 827 + seedOffset);
          const mossMask = smoothstep(0.68 - moss * 0.36, 0.84 - moss * 0.24, mossField + creviceMask * 0.24) * clamp(moss * 1.15);
          if (mossMask > 0.01) {
            const mossDetail = tileNoise(u, v, 36, 36, 911);
            const mossTone = mixRgb(mossDeep, mossColor, mossDetail);
            color = mixRgb(color, mossTone, mossMask * 0.88);
            h = clamp(h + mossMask * 0.09);
            rough = clamp(rough * (1 - mossMask * 0.15) + 0.92 * mossMask * 0.15);
          }
        }

        // Pale crusty lichen rosettes on exposed plates
        if (lichen > 0.01) {
          const lichenField = tileFbm(u, v, 10, 10, 3, 977 + seedOffset);
          const lichenSpot = smoothstep(0.77 - lichen * 0.26, 0.87 - lichen * 0.22, lichenField) * smoothstep(0.32, 0.72, h);
          if (lichenSpot > 0.01) {
            color = mixRgb(color, lichenColor, lichenSpot * 0.82);
            h = clamp(h + lichenSpot * 0.04);
            rough = clamp(rough + lichenSpot * 0.08);
          }
        }

        if (input.surfaceRoughness !== undefined) {
          rough = clamp(rough * 0.35 + input.surfaceRoughness * 0.65, 0.18, 0.98);
        }

        // Ambient occlusion darkens deep bark fissures
        const ao = clamp(0.32 + 0.68 * smoothstep(0.05, 0.78, h));

        heights[idx] = h;
        roughField[idx] = rough;
        aoField[idx] = ao;

        const offset = idx * 4;
        albedo[offset] = Math.round(clamp(color[0]) * 255);
        albedo[offset + 1] = Math.round(clamp(color[1]) * 255);
        albedo[offset + 2] = Math.round(clamp(color[2]) * 255);
        albedo[offset + 3] = 255;
      }
    }

    const normalStrength = (1.6 + relief * 3.4) * (size / 512);
    return {
      size,
      albedo,
      normal: buildNormalFromHeight(heights, size, normalStrength, true),
      roughness: scalarFieldToRgba(roughField, size),
      ao: scalarFieldToRgba(aoField, size),
      height: scalarFieldToRgba(heights, size),
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  2. BOTANICAL FOLIAGE & FLOWER MULTI-CHANNEL PBR PAINTER                   */
/* -------------------------------------------------------------------------- */

interface CanvasPbrBuffers {
  size: number;
  albedo: Uint8ClampedArray;
  heights: Float32Array;
  roughness: Float32Array;
  ao: Float32Array;
  depth: Float32Array;
}

function createCanvasPbrBuffers(size: number, defaultRoughness = 0.56): CanvasPbrBuffers {
  const count = size * size;
  const ao = new Float32Array(count);
  ao.fill(1);
  const roughness = new Float32Array(count);
  roughness.fill(defaultRoughness);
  const depth = new Float32Array(count);
  depth.fill(-1);
  return {
    size,
    albedo: new Uint8ClampedArray(count * 4),
    heights: new Float32Array(count),
    roughness,
    ao,
    depth,
  };
}

type LeafSilhouetteShape =
  | 'oak'
  | 'maple'
  | 'birch'
  | 'willow'
  | 'boxwood'
  | 'azalea'
  | 'hydrangea'
  | 'oval'
  | 'apple'
  | 'citrus'
  | 'mango'
  | 'eucalyptus'
  | 'jabuticaba';

/** Evaluates botanical leaf blade half-width at normalized length t in [0, 1]. */
function leafHalfWidthAt(shape: LeafSilhouetteShape, t: number): number {
  if (t <= 0 || t >= 1) return 0;
  if (shape === 'oak') {
    const base = Math.sin(Math.PI * Math.pow(t, 0.85)) * (0.62 + 0.38 * Math.sin(Math.PI * t));
    const lobes = 0.72 + 0.34 * Math.pow(Math.abs(Math.sin(t * Math.PI * 3.8)), 0.75);
    return clamp(base * lobes, 0, 1.05);
  }
  if (shape === 'maple') {
    const star = Math.sin(Math.PI * Math.pow(t, 0.78));
    const teeth = 0.65 + 0.45 * Math.pow(Math.sin(t * Math.PI * 2.9), 2);
    return clamp(star * teeth * 1.12, 0, 1.15);
  }
  if (shape === 'birch') {
    const diamond = Math.sin(Math.PI * Math.pow(t, 0.68)) * (1.12 - 0.35 * t);
    const serration = 0.92 + 0.08 * Math.sin(t * Math.PI * 18);
    return clamp(diamond * serration, 0, 1);
  }
  if (shape === 'willow') {
    return Math.sin(Math.PI * Math.pow(t, 0.72)) * 0.42;
  }
  if (shape === 'eucalyptus') {
    // Graceful slender lanceolate-falcate blade tapering to a long acuminate point
    return Math.sin(Math.PI * Math.pow(t, 0.68)) * (0.48 - 0.14 * t);
  }
  if (shape === 'mango') {
    // Long leathery oblong-lanceolate tropical mango leaf tapering gracefully at both ends
    return Math.sin(Math.PI * Math.pow(t, 0.78)) * (0.58 + 0.08 * Math.sin(Math.PI * t));
  }
  if (shape === 'citrus') {
    // Glossy elliptical orange/lemon blade with crisp pointed apex
    return Math.sin(Math.PI * Math.pow(t, 0.84)) * 0.90;
  }
  if (shape === 'apple') {
    // Broadly ovate orchard leaf with fine crenulate-serrate edge and soft pointed tip
    const ovate = Math.sin(Math.PI * Math.pow(t, 0.76)) * (1.02 - 0.12 * t);
    const serration = 0.95 + 0.05 * Math.sin(t * Math.PI * 20);
    return clamp(ovate * serration, 0, 1.04);
  }
  if (shape === 'jabuticaba') {
    // Delicate small opposite elliptical-lanceolate myrtle leaf
    return Math.sin(Math.PI * Math.pow(t, 0.80)) * 0.74;
  }
  if (shape === 'boxwood') {
    return Math.sin(Math.PI * Math.pow(t, 0.92)) * 0.86;
  }
  if (shape === 'hydrangea') {
    const broad = Math.sin(Math.PI * Math.pow(t, 0.72)) * 1.04;
    const serration = 0.93 + 0.07 * Math.sin(t * Math.PI * 16);
    return clamp(broad * serration, 0, 1.06);
  }
  // azalea / oval
  return Math.sin(Math.PI * Math.pow(t, 0.82)) * (0.86 + 0.05 * Math.sin(t * Math.PI * 12));
}

/** Paints a curved, veined, 3D-domed botanical leaf directly into all 5 PBR buffers within optional tile clip bounds. */
function paintBotanicalLeaf(
  buffers: CanvasPbrBuffers,
  cx: number,
  cy: number,
  angle: number,
  lengthPx: number,
  widthPx: number,
  shape: LeafSilhouetteShape,
  baseColor: Rgb,
  tipColor: Rgb,
  veinColor: Rgb,
  layerDepth: number,
  roughBase: number,
  clip?: TileClipRect,
  falcateBend = 0,
): void {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const pad = Math.ceil(Math.max(lengthPx, widthPx) * 1.18 + Math.abs(falcateBend) + 2);
  const boundMinX = clip ? clip.minX : 0;
  const boundMaxX = clip ? clip.maxX : buffers.size - 1;
  const boundMinY = clip ? clip.minY : 0;
  const boundMaxY = clip ? clip.maxY : buffers.size - 1;
  const minX = Math.max(boundMinX, Math.floor(cx - pad));
  const maxX = Math.min(boundMaxX, Math.ceil(cx + pad));
  const minY = Math.max(boundMinY, Math.floor(cy - pad));
  const maxY = Math.min(boundMaxY, Math.ceil(cy + pad));
  const invSize = 1 / buffers.size;

  for (let py = minY; py <= maxY; py++) {
    const dy = py - cy;
    for (let px = minX; px <= maxX; px++) {
      const dx = px - cx;
      const localL = dx * cosA + dy * sinA;
      const t = localL / Math.max(1, lengthPx);
      if (t < 0 || t > 1) continue;

      const localW = -dx * sinA + dy * cosA - falcateBend * t * t;
      const halfWidth = leafHalfWidthAt(shape, t) * (widthPx * 0.5);
      if (halfWidth < 0.6) continue;
      const absW = Math.abs(localW);
      if (absW > halfWidth + 1.1) continue;

      const edgeAlpha = clamp((halfWidth + 0.75 - absW) / 1.45);
      if (edgeAlpha <= 0.02) continue;

      const idx = py * buffers.size + px;
      if (buffers.depth[idx]! > layerDepth + 0.008 && buffers.albedo[idx * 4 + 3]! > 220) {
        continue;
      }

      const normV = absW / Math.max(1e-4, halfWidth); // 0 at midrib, 1 at margin

      // Botanical venation: crisp tapering midrib + arcuate lateral ribs
      const midrib = Math.exp(-Math.pow(normV * (7.2 + t * 5.5), 2)) * (1 - 0.58 * t);
      const veinFreq = shape === 'mango' || shape === 'eucalyptus' ? 11.5 : 7.5;
      const veinPhase = (t * veinFreq - normV * 2.1) * Math.PI;
      const lateralVein =
        Math.pow(Math.max(0, Math.cos(veinPhase)), 12) * (1 - normV * 0.78) * Math.sin(Math.PI * t);
      const veinStrength = clamp(midrib * 0.82 + lateralVein * 0.44);

      // Smooth 3D V-fold + gentle cushion height for clean directional Normal map shading
      const vFold = (1 - Math.abs(normV - 0.16) * 0.72) * Math.sin(Math.PI * t);
      const bladeCup = (1 - normV * normV) * Math.sin(Math.PI * t);
      const pixelHeight = clamp(0.28 + layerDepth * 0.24 + vFold * 0.24 + midrib * 0.10 - lateralVein * 0.04);

      // Continuous organic surface variation (zero blocky pixel squares)
      const smoothMottle = (tileNoise(px * invSize, py * invSize, 24, 24, 919) - 0.5) * 0.055;
      const sideLight = localW >= 0 ? 1.035 : 0.965;
      let col = mixRgb(baseColor, tipColor, smoothstep(0.08, 0.92, t) * 0.68 + (1 - normV) * 0.16);
      col = mixRgb(col, veinColor, veinStrength * 0.42);
      col = scaleRgb(col, (0.93 + bladeCup * 0.12 + smoothMottle) * sideLight);

      const pixelAo = clamp(0.60 + layerDepth * 0.36 - (1 - bladeCup) * 0.07);
      const pixelRough = clamp(roughBase - bladeCup * 0.09 + veinStrength * 0.14 + smoothMottle * 0.16, 0.22, 0.92);

      const offset = idx * 4;
      const existingAlpha = buffers.albedo[offset + 3]! / 255;
      const alpha = edgeAlpha;
      const outAlpha = Math.max(existingAlpha, alpha);

      if (existingAlpha > 0.05 && alpha < 0.96) {
        const blend = alpha;
        buffers.albedo[offset] = Math.round(buffers.albedo[offset]! * (1 - blend) + clamp(col[0]) * 255 * blend);
        buffers.albedo[offset + 1] = Math.round(buffers.albedo[offset + 1]! * (1 - blend) + clamp(col[1]) * 255 * blend);
        buffers.albedo[offset + 2] = Math.round(buffers.albedo[offset + 2]! * (1 - blend) + clamp(col[2]) * 255 * blend);
        buffers.albedo[offset + 3] = Math.round(outAlpha * 255);
      } else {
        buffers.albedo[offset] = Math.round(clamp(col[0]) * 255);
        buffers.albedo[offset + 1] = Math.round(clamp(col[1]) * 255);
        buffers.albedo[offset + 2] = Math.round(clamp(col[2]) * 255);
        buffers.albedo[offset + 3] = Math.round(outAlpha * 255);
      }

      if (alpha >= 0.38) {
        buffers.heights[idx] = pixelHeight;
        buffers.roughness[idx] = pixelRough;
        buffers.ao[idx] = pixelAo;
        buffers.depth[idx] = layerDepth;
      }
    }
  }
}

/** Paints a tapered woody twig/petiole segment into the PBR buffers within optional tile clip bounds. */
function paintTwigSegment(
  buffers: CanvasPbrBuffers,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r0: number,
  r1: number,
  color: Rgb,
  layerDepth: number,
  clip?: TileClipRect,
): void {
  const pad = Math.ceil(Math.max(r0, r1) + 2);
  const boundMinX = clip ? clip.minX : 0;
  const boundMaxX = clip ? clip.maxX : buffers.size - 1;
  const boundMinY = clip ? clip.minY : 0;
  const boundMaxY = clip ? clip.maxY : buffers.size - 1;
  const minX = Math.max(boundMinX, Math.floor(Math.min(x0, x1) - pad));
  const maxX = Math.min(boundMaxX, Math.ceil(Math.max(x0, x1) + pad));
  const minY = Math.max(boundMinY, Math.floor(Math.min(y0, y1) - pad));
  const maxY = Math.min(boundMaxY, Math.ceil(Math.max(y0, y1) + pad));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = Math.max(1e-4, dx * dx + dy * dy);

  for (let py = minY; py <= maxY; py++) {
    for (let px = minX; px <= maxX; px++) {
      const t = clamp(((px - x0) * dx + (py - y0) * dy) / lenSq);
      const cx = x0 + dx * t;
      const cy = y0 + dy * t;
      const radius = r0 + (r1 - r0) * t;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > radius + 0.85) continue;
      const alpha = clamp((radius + 0.55 - dist) / 1.15);
      const idx = py * buffers.size + px;
      if (buffers.depth[idx]! > layerDepth + 0.008 && buffers.albedo[idx * 4 + 3]! > 220) continue;
      const offset = idx * 4;
      const cylinderHeight = Math.sqrt(Math.max(0, 1 - (dist / Math.max(0.5, radius)) ** 2));
      const shade = 0.74 + cylinderHeight * 0.30;
      const col = scaleRgb(color, shade);

      if (alpha >= 0.38 || buffers.albedo[offset + 3]! < 128) {
        buffers.albedo[offset] = Math.round(clamp(col[0]) * 255);
        buffers.albedo[offset + 1] = Math.round(clamp(col[1]) * 255);
        buffers.albedo[offset + 2] = Math.round(clamp(col[2]) * 255);
        buffers.albedo[offset + 3] = Math.max(buffers.albedo[offset + 3]!, Math.round(alpha * 255));
        buffers.heights[idx] = clamp(0.24 + layerDepth * 0.20 + cylinderHeight * 0.18);
        buffers.roughness[idx] = 0.84;
        buffers.ao[idx] = 0.70;
        buffers.depth[idx] = Math.max(buffers.depth[idx]!, layerDepth);
      }
    }
  }
}

function getTreeFoliageColors(
  species: TreeSpecies,
  season: TreeSeason,
  health: TreeParameters['health'],
  leafColorOverride?: string,
): { base: Rgb; tip: Rgb; vein: Rgb; twig: Rgb } {
  let base: Rgb = [0.17, 0.35, 0.13];
  let tip: Rgb = [0.36, 0.56, 0.20];
  let vein: Rgb = [0.43, 0.61, 0.26];
  const twig: Rgb = [0.32, 0.23, 0.15];

  const isEvergreen =
    species === 'pine'
    || species === 'spruce'
    || species === 'cypress'
    || species === 'araucaria'
    || species === 'sequoia'
    || species === 'palm'
    || species === 'coconut'
    || species === 'banyan'
    || species === 'eucalyptus'
    || species === 'jatoba'
    || species === 'bonsai'
    || species === 'orange'
    || species === 'lemon'
    || species === 'mango'
    || species === 'jabuticaba';

  if (species === 'willow') {
    base = [0.22, 0.41, 0.19];
    tip = [0.43, 0.61, 0.28];
    vein = [0.49, 0.66, 0.34];
  } else if (species === 'maple') {
    base = [0.19, 0.38, 0.15];
    tip = [0.39, 0.58, 0.22];
  } else if (species === 'birch') {
    base = [0.24, 0.44, 0.17];
    tip = [0.47, 0.66, 0.25];
    vein = [0.53, 0.71, 0.32];
  } else if (species === 'pine') {
    base = [0.12, 0.29, 0.13];
    tip = [0.27, 0.49, 0.21];
    vein = [0.34, 0.54, 0.24];
  } else if (species === 'spruce') {
    base = [0.10, 0.27, 0.21];
    tip = [0.22, 0.45, 0.34];
    vein = [0.30, 0.52, 0.40];
  } else if (species === 'cypress') {
    base = [0.11, 0.26, 0.13];
    tip = [0.24, 0.43, 0.20];
    vein = [0.30, 0.49, 0.24];
  } else if (species === 'araucaria') {
    base = [0.09, 0.24, 0.11];
    tip = [0.20, 0.42, 0.17];
    vein = [0.28, 0.48, 0.22];
  } else if (species === 'sequoia') {
    base = [0.10, 0.27, 0.12];
    tip = [0.24, 0.46, 0.19];
    vein = [0.34, 0.52, 0.24];
  } else if (species === 'palm') {
    base = [0.14, 0.38, 0.13];
    tip = [0.34, 0.62, 0.20];
    vein = [0.46, 0.66, 0.25];
  } else if (species === 'coconut') {
    base = [0.18, 0.42, 0.14];
    tip = [0.46, 0.68, 0.21];
    vein = [0.56, 0.72, 0.28];
  } else if (species === 'baobab') {
    base = [0.20, 0.39, 0.14];
    tip = [0.42, 0.58, 0.22];
    vein = [0.50, 0.64, 0.28];
  } else if (species === 'banyan') {
    base = [0.13, 0.32, 0.13];
    tip = [0.30, 0.52, 0.20];
    vein = [0.40, 0.58, 0.26];
  } else if (species === 'eucalyptus') {
    base = [0.18, 0.38, 0.34];
    tip = [0.36, 0.58, 0.52];
    vein = [0.48, 0.66, 0.58];
  } else if (species === 'jatoba') {
    base = [0.11, 0.30, 0.12];
    tip = [0.28, 0.50, 0.18];
    vein = [0.38, 0.57, 0.24];
  } else if (species === 'bonsai') {
    base = [0.12, 0.32, 0.14];
    tip = [0.28, 0.53, 0.22];
    vein = [0.38, 0.60, 0.28];
  } else if (species === 'orange' || species === 'lemon') {
    base = [0.10, 0.32, 0.11];
    tip = [0.25, 0.52, 0.17];
    vein = [0.36, 0.60, 0.24];
  } else if (species === 'mango') {
    base = [0.11, 0.30, 0.12];
    tip = [0.30, 0.52, 0.17];
    vein = [0.42, 0.58, 0.23];
  } else if (species === 'jabuticaba') {
    base = [0.14, 0.35, 0.13];
    tip = [0.36, 0.56, 0.20];
    vein = [0.46, 0.62, 0.25];
  } else if (species === 'apple' || species === 'peach') {
    base = [0.17, 0.37, 0.14];
    tip = [0.38, 0.58, 0.22];
    vein = [0.46, 0.64, 0.29];
  }

  if (!isEvergreen) {
    if (season === 'spring') {
      base = [0.27, 0.48, 0.17];
      tip = [0.52, 0.72, 0.26];
      vein = [0.58, 0.76, 0.34];
    } else if (season === 'autumn') {
      if (species === 'maple') {
        base = [0.60, 0.16, 0.07];
        tip = [0.87, 0.43, 0.11];
        vein = [0.92, 0.62, 0.22];
      } else if (species === 'birch') {
        base = [0.72, 0.50, 0.11];
        tip = [0.92, 0.76, 0.20];
        vein = [0.95, 0.83, 0.38];
      } else {
        base = [0.56, 0.31, 0.10];
        tip = [0.81, 0.54, 0.17];
        vein = [0.86, 0.64, 0.28];
      }
    } else if (season === 'winter') {
      base = [0.38, 0.32, 0.22];
      tip = [0.51, 0.43, 0.29];
    }
  } else if (season === 'winter' && (species === 'pine' || species === 'spruce' || species === 'cypress' || species === 'sequoia')) {
    // Subtle frosty cool evergreen winter shift
    base = mixRgb(base, [0.16, 0.30, 0.28], 0.28);
    tip = mixRgb(tip, [0.34, 0.48, 0.44], 0.24);
  } else if (season === 'autumn' && species === 'bonsai') {
    base = [0.56, 0.26, 0.10];
    tip = [0.84, 0.48, 0.16];
    vein = [0.90, 0.62, 0.24];
  }

  if (health === 'dry') {
    base = mixRgb(base, [0.52, 0.40, 0.18], 0.55);
    tip = mixRgb(tip, [0.68, 0.54, 0.25], 0.55);
  } else if (health === 'dead') {
    base = [0.36, 0.30, 0.22];
    tip = [0.46, 0.40, 0.30];
  }

  if (leafColorOverride) {
    const custom = parseHexRgb(leafColorOverride, base);
    base = scaleRgb(custom, 0.76);
    tip = shiftRgb(scaleRgb(custom, 1.18), 0.05, 0.06, 0.01);
    vein = shiftRgb(scaleRgb(custom, 1.24), 0.08, 0.09, 0.04);
  }

  return { base, tip, vein, twig };
}

/** Paints a tapered crisp botanical needle or pinnate leaflet blade into all 5 PBR buffers. */
function paintNeedleBlade(
  buffers: CanvasPbrBuffers,
  x0: number,
  y0: number,
  angle: number,
  lengthPx: number,
  halfWidthPx: number,
  baseColor: Rgb,
  tipColor: Rgb,
  layerDepth: number,
  roughBase: number,
  curveBend = 0,
  clip?: TileClipRect,
): void {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const pad = Math.ceil(lengthPx + halfWidthPx * 2 + Math.abs(curveBend) + 2);
  const boundMinX = clip ? clip.minX : 0;
  const boundMaxX = clip ? clip.maxX : buffers.size - 1;
  const boundMinY = clip ? clip.minY : 0;
  const boundMaxY = clip ? clip.maxY : buffers.size - 1;
  const minX = Math.max(boundMinX, Math.floor(x0 - pad));
  const maxX = Math.min(boundMaxX, Math.ceil(x0 + pad));
  const minY = Math.max(boundMinY, Math.floor(y0 - pad));
  const maxY = Math.min(boundMaxY, Math.ceil(y0 + pad));

  for (let py = minY; py <= maxY; py++) {
    const dy = py - y0;
    for (let px = minX; px <= maxX; px++) {
      const dx = px - x0;
      const localL = dx * cosA + dy * sinA;
      const t = localL / Math.max(1, lengthPx);
      if (t < 0 || t > 1) continue;
      const localW = -dx * sinA + dy * cosA - curveBend * t * t;
      const widthAtT = halfWidthPx * (0.28 + 0.72 * Math.sin(Math.PI * Math.pow(t, 0.68))) * (1 - 0.65 * Math.pow(t, 2.2));
      const absW = Math.abs(localW);
      if (absW > widthAtT + 0.9) continue;

      const alpha = clamp((widthAtT + 0.65 - absW) / 1.35);
      if (alpha <= 0.02) continue;

      const idx = py * buffers.size + px;
      if (buffers.depth[idx]! > layerDepth + 0.01 && buffers.albedo[idx * 4 + 3]! > 220) continue;

      const normW = absW / Math.max(0.25, widthAtT);
      const ridge = Math.max(0, 1 - normW * normW);
      let col = mixRgb(baseColor, tipColor, smoothstep(0.12, 0.92, t));
      col = scaleRgb(col, 0.88 + 0.20 * ridge);

      const offset = idx * 4;
      const prevA = buffers.albedo[offset + 3]! / 255;
      const outA = Math.max(prevA, alpha);
      if (prevA > 0.05 && alpha < 0.96) {
        buffers.albedo[offset] = Math.round(buffers.albedo[offset]! * (1 - alpha) + col[0] * 255 * alpha);
        buffers.albedo[offset + 1] = Math.round(buffers.albedo[offset + 1]! * (1 - alpha) + col[1] * 255 * alpha);
        buffers.albedo[offset + 2] = Math.round(buffers.albedo[offset + 2]! * (1 - alpha) + col[2] * 255 * alpha);
        buffers.albedo[offset + 3] = Math.round(outA * 255);
      } else {
        buffers.albedo[offset] = Math.round(clamp(col[0]) * 255);
        buffers.albedo[offset + 1] = Math.round(clamp(col[1]) * 255);
        buffers.albedo[offset + 2] = Math.round(clamp(col[2]) * 255);
        buffers.albedo[offset + 3] = Math.round(outA * 255);
      }
      if (alpha >= 0.35) {
        buffers.heights[idx] = clamp(0.18 + layerDepth * 0.42 + ridge * 0.32);
        buffers.roughness[idx] = clamp(roughBase - ridge * 0.08, 0.24, 0.94);
        buffers.ao[idx] = clamp(0.54 + layerDepth * 0.46);
        buffers.depth[idx] = layerDepth;
      }
    }
  }
}

/** Paints a 2x2 conifer needle spray atlas tailored to Pine, Spruce, Cypress, Araucaria, or Sequoia. */
function paintConiferFoliageAtlas(
  buffers: CanvasPbrBuffers,
  species: 'pine' | 'spruce' | 'cypress' | 'araucaria' | 'sequoia',
  palette: { base: Rgb; tip: Rgb; vein: Rgb; twig: Rgb },
  roughBase: number,
): void {
  const half = buffers.size / 2;
  const gutter = Math.max(4, Math.round(half * 0.045));

  for (let tile = 0; tile < 4; tile++) {
    const ox = (tile % 2) * half;
    const oy = Math.floor(tile / 2) * half;
    const clip: TileClipRect = {
      minX: ox + gutter,
      maxX: ox + half - 1 - gutter,
      minY: oy + gutter,
      maxY: oy + half - 1 - gutter,
    };
    const rng = makeRng(2111 + tile * 149 + species.charCodeAt(0) * 53);

    const baseX = ox + half * 0.50;
    const baseY = oy + half * 0.92;
    const tipX = ox + half * (0.50 + (rng() - 0.5) * 0.08);
    const tipY = oy + half * 0.16;

    paintTwigSegment(buffers, baseX, baseY, tipX, tipY, half * 0.018, half * 0.005, palette.twig, 0.10, clip);

    if (species === 'pine') {
      // Branching shoots with radiating dense pine needle tufts
      const tufts: Array<[number, number, number]> = [
        [tipX, tipY + half * 0.10, -Math.PI / 2],
        [ox + half * 0.30, oy + half * 0.46, -Math.PI * 0.68],
        [ox + half * 0.70, oy + half * 0.46, -Math.PI * 0.32],
        [ox + half * 0.34, oy + half * 0.68, -Math.PI * 0.74],
        [ox + half * 0.66, oy + half * 0.68, -Math.PI * 0.26],
        [ox + half * 0.50, oy + half * 0.50, -Math.PI / 2],
      ];
      tufts.forEach(([tx, ty, dir], idx) => {
        paintTwigSegment(buffers, baseX, baseY - half * 0.12 * (idx % 3), tx, ty, half * 0.011, half * 0.004, palette.twig, 0.12, clip);
        const needles = 22;
        for (let n = 0; n < needles; n++) {
          const frac = n / (needles - 1);
          const a = dir + (frac - 0.5) * 2.5 + (rng() - 0.5) * 0.16;
          const len = half * (0.18 + rng() * 0.09);
          const shade = 0.78 + frac * 0.30;
          paintNeedleBlade(
            buffers,
            tx + (rng() - 0.5) * half * 0.04,
            ty + (rng() - 0.5) * half * 0.04,
            a,
            len,
            Math.max(1.2, half * 0.016),
            scaleRgb(palette.base, shade),
            scaleRgb(palette.tip, shade),
            0.22 + (idx / tufts.length) * 0.45 + frac * 0.28,
            roughBase,
            (rng() - 0.5) * half * 0.025,
            clip,
          );
        }
      });
    } else if (species === 'spruce' || species === 'sequoia') {
      // Feathered alpine spruce or lush redwood shoot + paired lateral twigs with dense chevron needles
      const shoots: Array<[number, number, number, number]> = [
        [baseX, baseY, tipX, tipY],
        [baseX, oy + half * 0.74, ox + half * 0.16, oy + half * 0.44],
        [baseX, oy + half * 0.74, ox + half * 0.84, oy + half * 0.44],
        [baseX, oy + half * 0.52, ox + half * 0.20, oy + half * 0.24],
        [baseX, oy + half * 0.52, ox + half * 0.80, oy + half * 0.24],
      ];
      shoots.forEach(([sx, sy, ex, ey], sIdx) => {
        paintTwigSegment(buffers, sx, sy, ex, ey, half * 0.012, half * 0.004, palette.twig, 0.14, clip);
        const shootAngle = Math.atan2(ey - sy, ex - sx);
        const steps = sIdx === 0 ? 28 : 18;
        for (let k = 0; k < steps; k++) {
          const t = 0.08 + (k / (steps - 1)) * 0.90;
          const px = sx + (ex - sx) * t;
          const py = sy + (ey - sy) * t;
          for (const side of [-1, 1] as const) {
            const na = shootAngle + side * (0.58 + rng() * 0.34);
            const len = half * (0.10 + (1 - t * 0.35) * 0.06) * (0.85 + rng() * 0.28);
            const shade = 0.76 + t * 0.32 + (rng() - 0.5) * 0.08;
            paintNeedleBlade(
              buffers,
              px,
              py,
              na,
              len,
              Math.max(1.3, half * 0.018),
              scaleRgb(palette.base, shade),
              scaleRgb(palette.tip, shade),
              0.22 + (sIdx / shoots.length) * 0.25 + t * 0.48,
              roughBase,
              0,
              clip,
            );
          }
        }
      });
    } else if (species === 'cypress') {
      // Dense ascending feathery Tuscan cypress scale-leaf plumes
      const stems = 5;
      for (let s = 0; s < stems; s++) {
        const sOffset = (s - 2) * 0.14;
        const sx = baseX + sOffset * half * 0.42;
        const ex = ox + half * (0.50 + sOffset * 1.25 + (rng() - 0.5) * 0.06);
        const ey = oy + half * (0.16 + Math.abs(sOffset) * 0.60);
        paintTwigSegment(buffers, sx, baseY, ex, ey, half * 0.010, half * 0.003, palette.twig, 0.12, clip);
        const stemAngle = Math.atan2(ey - baseY, ex - sx);
        for (let k = 0; k < 20; k++) {
          const t = 0.10 + (k / 19) * 0.88;
          const px = sx + (ex - sx) * t;
          const py = baseY + (ey - baseY) * t;
          for (const side of [-1, 0, 1] as const) {
            const na = stemAngle + side * (0.34 + rng() * 0.22);
            const len = half * (0.10 + (1 - Math.abs(t - 0.45)) * 0.065);
            const shade = 0.76 + t * 0.28 + (rng() - 0.5) * 0.08;
            paintNeedleBlade(
              buffers,
              px,
              py,
              na,
              len,
              Math.max(1.8, half * 0.030),
              scaleRgb(palette.base, shade),
              scaleRgb(palette.tip, shade),
              0.24 + t * 0.68,
              roughBase,
              0,
              clip,
            );
          }
        }
      }
    } else {
      // Araucaria: radiating starburst clusters of thick pointed triangular dark-green needles
      const clusters: Array<[number, number]> = [
        [ox + half * 0.50, oy + half * 0.32],
        [ox + half * 0.32, oy + half * 0.50],
        [ox + half * 0.68, oy + half * 0.50],
        [ox + half * 0.50, oy + half * 0.68],
      ];
      clusters.forEach(([cx, cy], cIdx) => {
        paintTwigSegment(buffers, baseX, baseY, cx, cy, half * 0.014, half * 0.006, palette.twig, 0.14, clip);
        const spikes = 22;
        for (let k = 0; k < spikes; k++) {
          const a = (k / spikes) * Math.PI * 2 + rng() * 0.22;
          const len = half * (0.17 + rng() * 0.07);
          const shade = 0.78 + (cIdx / clusters.length) * 0.14 + (rng() - 0.5) * 0.14;
          paintNeedleBlade(
            buffers,
            cx,
            cy,
            a,
            len,
            Math.max(2.0, half * 0.032),
            scaleRgb(palette.base, shade),
            scaleRgb(palette.tip, shade),
            0.25 + (cIdx / clusters.length) * 0.35 + (k / spikes) * 0.35,
            roughBase,
            0,
            clip,
          );
        }
      });
    }
  }
}

/** Paints a full-resolution pinnate tropical palm frond atlas (u = across wings, v = base to arched tip). */
function paintPalmFrondAtlas(
  buffers: CanvasPbrBuffers,
  isCoconut: boolean,
  palette: { base: Rgb; tip: Rgb; vein: Rgb; twig: Rgb },
  roughBase: number,
): void {
  const size = buffers.size;
  const midX = size * 0.5;
  const rng = makeRng(isCoconut ? 8803 : 7703);

  // Central woody-green rachis running vertically from bottom (v=0) to top (v=1)
  const rachisColor = mixRgb(palette.base, [0.46, 0.52, 0.22], 0.45);
  paintTwigSegment(buffers, midX, size * 0.99, midX, size * 0.03, size * 0.016, size * 0.003, rachisColor, 0.85);

  // 42 pairs of long, slender tapering pinnate feather leaflets radiating gracefully along both sides
  const pairCount = isCoconut ? 42 : 46;
  for (let i = 0; i < pairCount; i++) {
    const v = 0.07 + (i / (pairCount - 1)) * 0.88; // 0 = base, 1 = tip
    const py = size * (1 - v);
    const env = Math.sin(Math.PI * Math.pow(clamp((v - 0.03) / 0.95), 0.76));
    const maxReach = size * (0.47 * (0.18 + 0.82 * env));

    for (const side of [-1, 1] as const) {
      // Leaflets angle forward toward the frond apex (steeper near tip)
      const forwardTilt = 0.36 + 0.52 * v + (rng() - 0.5) * 0.07;
      const angle = side === 1 ? -forwardTilt : Math.PI + forwardTilt;
      const len = maxReach * (0.90 + rng() * 0.14);
      const halfW = Math.max(1.4, size * (isCoconut ? 0.0105 : 0.0115) * (0.65 + 0.45 * env));
      const shade = 0.84 + 0.22 * v + (rng() - 0.5) * 0.10;
      const bend = side * size * (isCoconut ? 0.022 : 0.014) * env;
      paintNeedleBlade(
        buffers,
        midX + side * size * 0.004,
        py + (rng() - 0.5) * size * 0.005,
        angle,
        len,
        halfW,
        scaleRgb(palette.base, shade),
        scaleRgb(palette.tip, shade),
        0.24 + v * 0.55 + (i % 2) * 0.04,
        roughBase,
        bend,
      );
    }
  }
}

/**
 * Generates a rich botanical foliage PBR atlas with complete PBR maps:
 * Albedo+Alpha, Normal (veined & 3D-domed), Roughness, AO, and Height.
 */
export function generateTreeFoliagePbrPixels(
  species: TreeSpecies,
  season: TreeSeason,
  health: TreeParameters['health'],
  leafColorOverride?: string,
  surfaceRoughness?: number,
  size = 512,
): PbrPixelSet {
  const key = `tree-foliage:${size}:${species}:${season}:${health}:${leafColorOverride ?? ''}:${surfaceRoughness?.toFixed(2) ?? ''}`;
  return getCachedPbr(key, () => {
    const buffers = createCanvasPbrBuffers(size, surfaceRoughness ?? 0.68);
    const palette = getTreeFoliageColors(species, season, health, leafColorOverride);
    const roughBase =
      surfaceRoughness
      ?? (species === 'palm' || species === 'coconut' || species === 'orange' || species === 'lemon' || species === 'mango'
        ? 0.66
        : species === 'oak'
          ? 0.72
          : 0.74);

    if (
      species === 'pine'
      || species === 'spruce'
      || species === 'cypress'
      || species === 'araucaria'
      || species === 'sequoia'
    ) {
      paintConiferFoliageAtlas(buffers, species, palette, roughBase);
      dilatePbrAlphaCutout(buffers, 8, 2);
      const normal = buildNormalFromHeight(buffers.heights, size, 2.8 * (size / 512), false);
      return {
        size,
        albedo: buffers.albedo,
        normal,
        roughness: scalarFieldToRgba(buffers.roughness, size),
        ao: scalarFieldToRgba(buffers.ao, size),
        height: scalarFieldToRgba(buffers.heights, size),
      };
    }

    if (species === 'palm' || species === 'coconut') {
      paintPalmFrondAtlas(buffers, species === 'coconut', palette, roughBase);
      dilatePbrAlphaCutout(buffers, 8, 1);
      const normal = buildNormalFromHeight(buffers.heights, size, 2.6 * (size / 512), false);
      return {
        size,
        albedo: buffers.albedo,
        normal,
        roughness: scalarFieldToRgba(buffers.roughness, size),
        ao: scalarFieldToRgba(buffers.ao, size),
        height: scalarFieldToRgba(buffers.heights, size),
      };
    }

    const half = size / 2;
    const gutter = Math.max(5, Math.round(half * 0.055));
    const shape: LeafSilhouetteShape =
      species === 'oak' || species === 'maple' || species === 'birch' || species === 'willow'
        ? species
        : species === 'eucalyptus'
          ? 'eucalyptus'
          : species === 'mango'
            ? 'mango'
            : species === 'orange' || species === 'lemon'
              ? 'citrus'
              : species === 'apple' || species === 'peach'
                ? 'apple'
                : species === 'jabuticaba'
                  ? 'jabuticaba'
                  : species === 'bonsai'
                    ? 'boxwood'
                    : species === 'banyan' || species === 'jatoba'
                      ? 'hydrangea'
                      : 'oval';

    const leafDims = (() => {
      switch (species) {
        case 'willow':
          return { len: 0.25, aspect: 0.28, subPairs: 4, perSub: 4, bend: 0.03 };
        case 'eucalyptus':
          return { len: 0.25, aspect: 0.34, subPairs: 4, perSub: 4, bend: 0.048 };
        case 'mango':
          return { len: 0.28, aspect: 0.38, subPairs: 3, perSub: 4, bend: 0.022 };
        case 'peach':
          return { len: 0.23, aspect: 0.42, subPairs: 4, perSub: 4, bend: 0.018 };
        case 'orange':
        case 'lemon':
          return { len: 0.22, aspect: 0.56, subPairs: 4, perSub: 4, bend: 0.01 };
        case 'apple':
          return { len: 0.22, aspect: 0.62, subPairs: 4, perSub: 4, bend: 0.01 };
        case 'jabuticaba':
        case 'bonsai':
          return { len: 0.16, aspect: 0.56, subPairs: 5, perSub: 5, bend: 0.008 };
        case 'maple':
          return { len: 0.24, aspect: 0.86, subPairs: 3, perSub: 3, bend: 0 };
        case 'oak':
        case 'banyan':
        case 'jatoba':
          return { len: 0.23, aspect: 0.66, subPairs: 4, perSub: 3, bend: 0.01 };
        default:
          return { len: 0.21, aspect: 0.60, subPairs: 4, perSub: 4, bend: 0.01 };
      }
    })();

    // Helper: attach a botanical leaf with a visible petiole stalk strictly inside the padded tile
    const paintAttachedLeaf = (
      anchorX: number,
      anchorY: number,
      angle: number,
      lenPx: number,
      aspect: number,
      layerDepth: number,
      shadeBoost: number,
      rng: () => number,
      clip: TileClipRect,
      petioleColor: Rgb,
    ) => {
      const petioleLen = Math.max(2, lenPx * 0.14);
      const bladeX = anchorX + Math.cos(angle) * petioleLen;
      const bladeY = anchorY + Math.sin(angle) * petioleLen;
      paintTwigSegment(
        buffers,
        anchorX,
        anchorY,
        bladeX,
        bladeY,
        Math.max(1.0, half * 0.006),
        Math.max(0.7, half * 0.0035),
        petioleColor,
        layerDepth - 0.02,
        clip,
      );
      const hueJitter = (rng() - 0.5) * 0.11;
      const leafBase = scaleRgb(
        shiftRgb(palette.base, hueJitter * 0.30, hueJitter * 0.48, -hueJitter * 0.18),
        shadeBoost,
      );
      const leafTip = scaleRgb(
        shiftRgb(palette.tip, hueJitter * 0.38, hueJitter * 0.34, -hueJitter * 0.12),
        shadeBoost,
      );
      const falcate = (rng() < 0.5 ? -1 : 1) * half * leafDims.bend;
      paintBotanicalLeaf(
        buffers,
        bladeX,
        bladeY,
        angle,
        lenPx,
        lenPx * aspect,
        shape,
        leafBase,
        leafTip,
        palette.vein,
        layerDepth,
        roughBase,
        clip,
        falcate,
      );
    };

    for (let tile = 0; tile < 4; tile++) {
      const col = tile % 2;
      const row = Math.floor(tile / 2);
      const originX = col * half;
      const originY = row * half;
      const clip: TileClipRect = {
        minX: originX + gutter,
        maxX: originX + half - 1 - gutter,
        minY: originY + gutter,
        maxY: originY + half - 1 - gutter,
      };
      const rng = makeRng(1337 + tile * 97 + species.charCodeAt(0) * 31);
      const petioleColor = mixRgb(palette.twig, palette.base, 0.42);

      // Gracefully curved central shoot strictly inside the padded tile
      const curveSign = tile % 2 === 0 ? 1 : -1;
      const baseX = originX + half * 0.50;
      const baseY = originY + half * 0.90;
      const midX = originX + half * (0.50 + curveSign * (0.03 + rng() * 0.03));
      const midY = originY + half * 0.56;
      const tipX = originX + half * (0.50 - curveSign * (0.02 + rng() * 0.04));
      const tipY = originY + half * 0.24;

      const sampleMain = (t: number): [number, number] => {
        const omt = 1 - t;
        return [
          omt * omt * baseX + 2 * omt * t * midX + t * t * tipX,
          omt * omt * baseY + 2 * omt * t * midY + t * t * tipY,
        ];
      };

      // Paint segmented arched central stem
      const stemSegs = 6;
      for (let s = 0; s < stemSegs; s++) {
        const [ax, ay] = sampleMain(s / stemSegs);
        const [bx, by] = sampleMain((s + 1) / stemSegs);
        const r0 = half * (0.014 - 0.009 * (s / stemSegs));
        const r1 = half * (0.014 - 0.009 * ((s + 1) / stemSegs));
        paintTwigSegment(buffers, ax, ay, bx, by, r0, r1, palette.twig, 0.12, clip);
      }

      // Alternating lateral sub-twigs with physically attached botanical leaf clusters
      for (let b = 0; b < leafDims.subPairs; b++) {
        const bt = 0.20 + (b / Math.max(1, leafDims.subPairs - 1)) * 0.62;
        const [sx, sy] = sampleMain(bt);
        const side = (b + tile) % 2 === 0 ? -1 : 1;
        const subLen = half * (0.20 + (1 - bt) * 0.09) * (0.88 + rng() * 0.22);
        const subAngle = -Math.PI / 2 + side * (0.64 + rng() * 0.28);
        const ex = sx + Math.cos(subAngle) * subLen;
        const ey = sy + Math.sin(subAngle) * subLen;
        paintTwigSegment(buffers, sx, sy, ex, ey, half * 0.008, half * 0.003, palette.twig, 0.14 + bt * 0.08, clip);

        // Leaves sprouting along the sub-twig + terminal rosette at the sub-twig tip
        for (let l = 0; l < leafDims.perSub; l++) {
          const lt = 0.34 + (l / Math.max(1, leafDims.perSub - 1)) * 0.66;
          const ax = sx + (ex - sx) * lt;
          const ay = sy + (ey - sy) * lt;
          const lSide = l === leafDims.perSub - 1 ? 0 : l % 2 === 0 ? -1 : 1;
          const leafAngle =
            lSide === 0
              ? subAngle + (rng() - 0.5) * 0.26
              : subAngle + lSide * (0.48 + rng() * 0.38);
          const scaleVar = (0.82 + rng() * 0.30) * (0.84 + 0.22 * (1 - bt * 0.35));
          const lenPx = half * leafDims.len * scaleVar;
          const layerDepth = 0.24 + bt * 0.36 + lt * 0.26 + (l % 2) * 0.04;
          const shadeBoost = 0.80 + bt * 0.14 + lt * 0.16;
          paintAttachedLeaf(ax, ay, leafAngle, lenPx, leafDims.aspect, layerDepth, shadeBoost, rng, clip, petioleColor);
        }
      }

      // Direct alternating leaves along the upper central shoot + crisp apical terminal crown
      const mainLeaves = 6;
      for (let m = 0; m < mainLeaves; m++) {
        const mt = 0.22 + (m / (mainLeaves - 1)) * 0.78;
        const [ax, ay] = sampleMain(mt);
        const side = m === mainLeaves - 1 ? 0 : m % 2 === 0 ? 1 : -1;
        const leafAngle =
          side === 0
            ? -Math.PI / 2 + (rng() - 0.5) * 0.24
            : -Math.PI / 2 + side * (0.42 + rng() * 0.42);
        const lenPx = half * leafDims.len * (0.84 + rng() * 0.28) * (side === 0 ? 0.94 : 1);
        const layerDepth = 0.42 + mt * 0.52;
        const shadeBoost = 0.86 + mt * 0.20;
        paintAttachedLeaf(ax, ay, leafAngle, lenPx, leafDims.aspect, layerDepth, shadeBoost, rng, clip, petioleColor);
      }
    }

    dilatePbrAlphaCutout(buffers, 8, 2);
    const normal = buildNormalFromHeight(buffers.heights, size, 2.5 * (size / 512), false);
    return {
      size,
      albedo: buffers.albedo,
      normal,
      roughness: scalarFieldToRgba(buffers.roughness, size),
      ao: scalarFieldToRgba(buffers.ao, size),
      height: scalarFieldToRgba(buffers.heights, size),
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  3. BOTANICAL FLOWER CLUSTER ATLAS PBR (Trees / Ornamentals)               */
/* -------------------------------------------------------------------------- */

function getOrnamentalFlowerPalette(
  ornamental: OrnamentalPreset | undefined,
  flowerColorOverride?: string,
): { outer: Rgb; inner: Rgb; throat: Rgb } {
  let outer: Rgb = [0.97, 0.80, 0.12];
  let inner: Rgb = [1.0, 0.89, 0.32];
  let throat: Rgb = [0.76, 0.42, 0.04];

  if (ornamental === 'ipe-pink') {
    outer = [0.92, 0.46, 0.69];
    inner = [0.98, 0.68, 0.82];
    throat = [0.96, 0.82, 0.28];
  } else if (ornamental === 'ipe-purple') {
    outer = [0.58, 0.34, 0.79];
    inner = [0.75, 0.54, 0.90];
    throat = [0.94, 0.78, 0.26];
  } else if (ornamental === 'ipe-white') {
    outer = [0.96, 0.95, 0.91];
    inner = [1.0, 0.99, 0.96];
    throat = [0.92, 0.78, 0.24];
  } else if (ornamental === 'jacaranda') {
    outer = [0.48, 0.41, 0.92];
    inner = [0.68, 0.60, 0.98];
    throat = [0.28, 0.18, 0.64];
  } else if (ornamental === 'flamboyant') {
    outer = [0.94, 0.22, 0.08];
    inner = [0.99, 0.48, 0.14];
    throat = [0.98, 0.84, 0.18];
  } else if (ornamental === 'cherry') {
    outer = [0.98, 0.78, 0.86];
    inner = [1.0, 0.93, 0.96];
    throat = [0.84, 0.32, 0.50];
  } else if (ornamental === 'quaresmeira') {
    outer = [0.54, 0.16, 0.78];
    inner = [0.74, 0.32, 0.92];
    throat = [0.30, 0.08, 0.48];
  } else if (ornamental === 'manaca') {
    outer = [0.68, 0.38, 0.88];
    inner = [0.95, 0.72, 0.90];
    throat = [0.42, 0.12, 0.66];
  } else if (ornamental === 'magnolia') {
    outer = [0.98, 0.95, 0.91];
    inner = [0.96, 0.84, 0.88];
    throat = [0.70, 0.28, 0.44];
  } else if (ornamental === 'paineira') {
    outer = [0.94, 0.34, 0.60];
    inner = [0.99, 0.64, 0.80];
    throat = [0.97, 0.91, 0.62];
  } else if (ornamental === 'acacia') {
    outer = [0.98, 0.76, 0.06];
    inner = [1.0, 0.90, 0.24];
    throat = [0.78, 0.46, 0.03];
  }

  if (flowerColorOverride) {
    const custom = parseHexRgb(flowerColorOverride, outer);
    outer = custom;
    inner = shiftRgb(scaleRgb(custom, 1.16), 0.08, 0.08, 0.08);
    throat = mixRgb(scaleRgb(custom, 0.55), [0.92, 0.74, 0.20], 0.45);
  }

  return { outer, inner, throat };
}

function paintBlossom(
  buffers: CanvasPbrBuffers,
  cx: number,
  cy: number,
  radiusPx: number,
  rotation: number,
  outer: Rgb,
  inner: Rgb,
  throat: Rgb,
  layerDepth: number,
  roughBase: number,
): void {
  const pad = Math.ceil(radiusPx * 1.2);
  const minX = Math.max(0, Math.floor(cx - pad));
  const maxX = Math.min(buffers.size - 1, Math.ceil(cx + pad));
  const minY = Math.max(0, Math.floor(cy - pad));
  const maxY = Math.min(buffers.size - 1, Math.ceil(cy + pad));

  for (let py = minY; py <= maxY; py++) {
    const dy = py - cy;
    for (let px = minX; px <= maxX; px++) {
      const dx = px - cx;
      const dist = Math.hypot(dx, dy);
      if (dist > radiusPx * 1.12) continue;

      const theta = Math.atan2(dy, dx) - rotation;
      // 5-lobed ruffled trumpet flower silhouette
      const petalWave = 0.70 + 0.30 * Math.pow(Math.abs(Math.cos(theta * 2.5)), 0.72) + 0.05 * Math.sin(theta * 15);
      const maxR = radiusPx * petalWave;
      if (dist > maxR + 1.0) continue;

      const alpha = clamp((maxR + 0.7 - dist) / 1.4);
      if (alpha <= 0.02) continue;

      const idx = py * buffers.size + px;
      if (buffers.depth[idx]! > layerDepth + 0.01 && buffers.albedo[idx * 4 + 3]! > 220) continue;

      const rNorm = dist / Math.max(1e-4, maxR);
      const petalFold = Math.abs(Math.sin(theta * 2.5));
      const throatMask = 1 - smoothstep(0.08, 0.36, rNorm);
      const centerDot = 1 - smoothstep(0.0, 0.14, rNorm);

      let col = mixRgb(inner, outer, smoothstep(0.28, 0.92, rNorm));
      col = mixRgb(col, throat, throatMask * 0.85);
      col = mixRgb(col, [0.98, 0.88, 0.36], centerDot * 0.55);
      // Soft velvety petal crease shading
      col = scaleRgb(col, 0.88 + (1 - petalFold) * 0.18);

      // Trumpet cup 3D height: depressed throat, raised curving petals
      const cupHeight = Math.sin(Math.PI * clamp(rNorm * 0.85)) * (1 - petalFold * 0.25);
      const pixelHeight = clamp(0.16 + layerDepth * 0.36 + cupHeight * 0.38 - throatMask * 0.16);
      const pixelAo = clamp(0.45 + layerDepth * 0.45 + rNorm * 0.15 - throatMask * 0.22);
      const pixelRough = clamp(roughBase + throatMask * 0.15 - cupHeight * 0.06, 0.28, 0.92);

      const offset = idx * 4;
      buffers.albedo[offset] = Math.round(clamp(col[0]) * 255);
      buffers.albedo[offset + 1] = Math.round(clamp(col[1]) * 255);
      buffers.albedo[offset + 2] = Math.round(clamp(col[2]) * 255);
      buffers.albedo[offset + 3] = Math.max(buffers.albedo[offset + 3]!, Math.round(alpha * 255));

      if (alpha >= 0.35) {
        buffers.heights[idx] = pixelHeight;
        buffers.roughness[idx] = pixelRough;
        buffers.ao[idx] = pixelAo;
        buffers.depth[idx] = layerDepth;
      }
    }
  }
}

export function generateFlowerPbrPixels(
  ornamental: OrnamentalPreset | undefined,
  flowerColorOverride?: string,
  surfaceRoughness?: number,
  size = 512,
): PbrPixelSet {
  const key = `tree-flowers:${size}:${ornamental ?? 'default'}:${flowerColorOverride ?? ''}:${surfaceRoughness?.toFixed(2) ?? ''}`;
  return getCachedPbr(key, () => {
    const buffers = createCanvasPbrBuffers(size, surfaceRoughness ?? 0.58);
    const palette = getOrnamentalFlowerPalette(ornamental, flowerColorOverride);
    const half = size / 2;
    const roughBase = surfaceRoughness ?? 0.56;

    for (let tile = 0; tile < 4; tile++) {
      const col = tile % 2;
      const row = Math.floor(tile / 2);
      const ox = col * half;
      const oy = row * half;
      const rng = makeRng(4099 + tile * 131);

      const centerX = ox + half * 0.5;
      const centerY = oy + half * 0.52;
      paintTwigSegment(buffers, centerX, oy + half * 0.94, centerX, centerY, half * 0.015, half * 0.006, [0.34, 0.29, 0.19], 0.1);

      const count = 13;
      for (let i = 0; i < count; i++) {
        const layerT = i / (count - 1);
        const angle = i * 2.39996 + rng() * 0.55;
        const dist = Math.sqrt(layerT) * half * 0.31;
        const bx = centerX + Math.cos(angle) * dist;
        const by = centerY + Math.sin(angle) * dist * 0.92;
        const rad = half * (0.145 + rng() * 0.055) * (1.08 - 0.18 * layerT);
        const shade = 0.80 + layerT * 0.26;
        paintBlossom(
          buffers,
          bx,
          by,
          rad,
          rng() * Math.PI * 2,
          scaleRgb(palette.outer, shade),
          scaleRgb(palette.inner, shade),
          palette.throat,
          0.22 + layerT * 0.74,
          roughBase,
        );
      }
    }

    dilateAlphaCutout(buffers.albedo, size, 6);
    const normal = buildNormalFromHeight(buffers.heights, size, 3.2 * (size / 512), false);
    return {
      size,
      albedo: buffers.albedo,
      normal,
      roughness: scalarFieldToRgba(buffers.roughness, size),
      ao: scalarFieldToRgba(buffers.ao, size),
      height: scalarFieldToRgba(buffers.heights, size),
    };
  });
}

/**
 * Generates the V5 2x2 individual flower PBR atlas (tiles 0 & 1 = frontal 5-lobed blossoms,
 * tile 2 = side trumpet profile, tile 3 = closed teardrop bud) matching V5 defaultCardUV.
 */
export function generateSingleFlowerPbrPixels(
  ornamental: OrnamentalPreset | undefined,
  flowerColorOverride?: string,
  surfaceRoughness?: number,
  size = 512,
): PbrPixelSet {
  const key = `tree-single-flowers:${size}:${ornamental ?? 'default'}:${flowerColorOverride ?? ''}:${surfaceRoughness?.toFixed(2) ?? ''}`;
  return getCachedPbr(key, () => {
    const buffers = createCanvasPbrBuffers(size, surfaceRoughness ?? 0.58);
    const palette = getOrnamentalFlowerPalette(ornamental, flowerColorOverride);
    const half = size / 2;
    const roughBase = surfaceRoughness ?? 0.58;

    // Tiles 0 & 1: Frontal 5-lobed ruffled blossoms
    for (let tile = 0; tile < 2; tile++) {
      const cx = tile * half + half * 0.5;
      const cy = half * 0.5;
      paintBlossom(
        buffers,
        cx,
        cy,
        half * 0.41,
        tile * 0.42,
        palette.outer,
        palette.inner,
        palette.throat,
        0.72,
        roughBase,
      );
    }

    // Tiles 2 & 3 (bottom row): Side trumpet profile (tile 2) and closed bud (tile 3)
    for (let col = 0; col < 2; col++) {
      const isBud = col === 1;
      const ox = col * half;
      const oy = half;
      for (let ly = 0; ly < half; ly++) {
        // v = 0 at receptacle base (bottom of tile), v = 1 at blossom mouth/tip (top of tile)
        const v = 1 - ly / Math.max(1, half - 1);
        const yPx = oy + ly;
        for (let lx = 0; lx < half; lx++) {
          const u = lx / Math.max(1, half - 1);
          const xNorm = (u - 0.5) * 2;
          const xPx = ox + lx;

          let halfWidth: number;
          if (isBud) {
            halfWidth = v < 0.04 || v > 0.96
              ? 0
              : 0.08 + 0.34 * Math.sin(Math.PI * Math.pow(v, 0.72)) * (1 - 0.35 * Math.pow(v, 3));
          } else {
            const flare = 0.08 + 0.14 * v + 0.64 * Math.pow(v, 2.3);
            const rimRuffle = 1 + (v > 0.75 ? 0.09 * Math.cos(xNorm * Math.PI * 5) * smoothstep(0.75, 0.96, v) : 0);
            halfWidth = v < 0.03 || v > 0.97 ? 0 : Math.min(0.88, flare * rimRuffle);
          }

          const absX = Math.abs(xNorm);
          if (absX > halfWidth + 0.025) continue;
          const edgeAlpha = clamp((halfWidth + 0.012 - absX) / 0.03);
          const topFade = isBud ? 1 : 1 - smoothstep(0.92, 0.98, v + 0.04 * Math.sin(xNorm * Math.PI * 4));
          const alpha = clamp(edgeAlpha * topFade);
          if (alpha <= 0.02) continue;

          const radial = absX / Math.max(1e-4, halfWidth);
          const cylHeight = Math.sqrt(Math.max(0, 1 - radial * radial));
          const flute = Math.sin(xNorm * Math.PI * 4.5) * 0.5 + 0.5;
          let colRgb = mixRgb(palette.throat, palette.inner, smoothstep(0.08, 0.55, v));
          colRgb = mixRgb(colRgb, palette.outer, smoothstep(0.50, 0.92, v));
          colRgb = scaleRgb(colRgb, 0.80 + cylHeight * 0.24 + flute * 0.04);

          const idx = yPx * size + xPx;
          const offset = idx * 4;
          buffers.albedo[offset] = Math.round(clamp(colRgb[0]) * 255);
          buffers.albedo[offset + 1] = Math.round(clamp(colRgb[1]) * 255);
          buffers.albedo[offset + 2] = Math.round(clamp(colRgb[2]) * 255);
          buffers.albedo[offset + 3] = Math.round(alpha * 255);
          if (alpha >= 0.35) {
            buffers.heights[idx] = clamp(0.18 + cylHeight * 0.58 + flute * 0.08);
            buffers.roughness[idx] = clamp(roughBase + (1 - v) * 0.14, 0.30, 0.92);
            buffers.ao[idx] = clamp(0.50 + cylHeight * 0.35 + v * 0.15);
          }
        }
      }
    }

    dilateAlphaCutout(buffers.albedo, size, 6);
    const normal = buildNormalFromHeight(buffers.heights, size, 3.0 * (size / 512), false);
    return {
      size,
      albedo: buffers.albedo,
      normal,
      roughness: scalarFieldToRgba(buffers.roughness, size),
      ao: scalarFieldToRgba(buffers.ao, size),
      height: scalarFieldToRgba(buffers.heights, size),
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  4. SHRUB LEAF & SHRUB FLOWER PBR SETS                                     */
/* -------------------------------------------------------------------------- */

export function generateShrubLeafPbrPixels(
  shrubType: ShrubType,
  leafColorHex: string,
  gloss = 0.35,
  surfaceRoughness?: number,
  size = 256,
): PbrPixelSet {
  const key = `shrub-leaf:${size}:${shrubType}:${leafColorHex}:${gloss.toFixed(2)}:${surfaceRoughness?.toFixed(2) ?? ''}`;
  return getCachedPbr(key, () => {
    const buffers = createCanvasPbrBuffers(size, surfaceRoughness ?? clamp(0.68 - gloss * 0.32, 0.25, 0.9));
    const base = parseHexRgb(leafColorHex, [0.36, 0.54, 0.24]);
    const deep = scaleRgb(base, 0.78);
    const tip = shiftRgb(scaleRgb(base, 1.18), 0.05, 0.07, 0.01);
    const vein = shiftRgb(scaleRgb(base, 1.25), 0.08, 0.09, 0.04);
    const roughBase = surfaceRoughness ?? clamp(0.66 - gloss * 0.32, 0.24, 0.9);

    const shape: LeafSilhouetteShape =
      shrubType === 'hydrangea'
        ? 'hydrangea'
        : shrubType === 'azalea'
          ? 'azalea'
          : shrubType === 'round' || shrubType === 'hedge'
            ? 'boxwood'
            : 'oval';

    // Fill the UV square cleanly so single-leaf 3D meshes map full blade richness with zero edge artifacts
    for (let y = 0; y < size; y++) {
      const v = 1 - y / Math.max(1, size - 1); // 0 at petiole base, 1 at leaf apex
      for (let x = 0; x < size; x++) {
        const u = x / Math.max(1, size - 1);
        const idx = y * size + x;
        const absCenter = Math.abs(u * 2 - 1);

        // Venation + micro cellular surface
        const midrib = Math.exp(-Math.pow(absCenter * (9 + v * 5), 2)) * (1 - 0.55 * v);
        const veinAngle = (v * (shrubType === 'hydrangea' ? 10 : 7) - absCenter * 2.6) * Math.PI;
        const lateralVein = Math.pow(Math.max(0, Math.cos(veinAngle)), 9) * (1 - absCenter * 0.65) * Math.sin(Math.PI * v);
        const cellNoise = tileFbm(u, v, 12, 12, 3, 541 + shrubType.length * 19);
        const veinMask = clamp(midrib * 0.85 + lateralVein * 0.58);

        const bladeDoming = (1 - absCenter * absCenter) * Math.sin(Math.PI * clamp(v, 0.05, 0.95));
        const h = clamp(0.28 + bladeDoming * 0.42 + midrib * 0.20 - lateralVein * 0.09 + (cellNoise - 0.5) * 0.06);

        let col = mixRgb(deep, tip, smoothstep(0.08, 0.92, v) * 0.72 + (1 - absCenter) * 0.16);
        col = mixRgb(col, vein, veinMask * 0.42);
        // Subtle serrated margin highlight
        const marginGlow = smoothstep(0.74, 0.98, absCenter) * (shape === 'hydrangea' ? 0.12 : 0.06);
        col = scaleRgb(col, 0.90 + bladeDoming * 0.14 + (cellNoise - 0.5) * 0.08 + marginGlow);

        const rough = clamp(roughBase - bladeDoming * 0.10 + veinMask * 0.20 + (cellNoise - 0.5) * 0.08, 0.22, 0.94);
        const ao = clamp(0.62 + 0.38 * smoothstep(0.0, 0.65, v) - lateralVein * 0.08);

        buffers.heights[idx] = h;
        buffers.roughness[idx] = rough;
        buffers.ao[idx] = ao;

        const offset = idx * 4;
        buffers.albedo[offset] = Math.round(clamp(col[0]) * 255);
        buffers.albedo[offset + 1] = Math.round(clamp(col[1]) * 255);
        buffers.albedo[offset + 2] = Math.round(clamp(col[2]) * 255);
        buffers.albedo[offset + 3] = 255;
      }
    }

    const normal = buildNormalFromHeight(buffers.heights, size, 3.2 * (size / 256), false);
    return {
      size,
      albedo: buffers.albedo,
      normal,
      roughness: scalarFieldToRgba(buffers.roughness, size),
      ao: scalarFieldToRgba(buffers.ao, size),
      height: scalarFieldToRgba(buffers.heights, size),
    };
  });
}

export function generateShrubFlowerPbrPixels(
  shrubType: ShrubType,
  flowerColorHex: string,
  surfaceRoughness?: number,
  size = 256,
): PbrPixelSet {
  const key = `shrub-flower:${size}:${shrubType}:${flowerColorHex}:${surfaceRoughness?.toFixed(2) ?? ''}`;
  return getCachedPbr(key, () => {
    const buffers = createCanvasPbrBuffers(size, surfaceRoughness ?? 0.54);
    const outer = parseHexRgb(flowerColorHex, [0.90, 0.45, 0.64]);
    const inner = shiftRgb(scaleRgb(outer, 1.18), 0.10, 0.09, 0.09);
    const throat = shrubType === 'azalea' ? mixRgb(scaleRgb(outer, 0.52), [0.85, 0.15, 0.35], 0.45) : shiftRgb(scaleRgb(outer, 0.82), 0.05, 0.08, 0.05);
    const roughBase = surfaceRoughness ?? 0.54;

    for (let y = 0; y < size; y++) {
      const v = 1 - y / Math.max(1, size - 1);
      for (let x = 0; x < size; x++) {
        const u = x / Math.max(1, size - 1);
        const idx = y * size + x;
        const absCenter = Math.abs(u * 2 - 1);

        // Fine radial petal striations
        const striation = Math.sin((u * 14 + v * 1.5) * Math.PI) * 0.5 + 0.5;
        const velvet = tileFbm(u, v, 16, 16, 2, 709);
        const h = clamp(0.35 + (1 - absCenter * absCenter) * 0.35 + striation * 0.14 + (velvet - 0.5) * 0.06);

        let col = mixRgb(throat, inner, smoothstep(0.05, 0.42, v));
        col = mixRgb(col, outer, smoothstep(0.38, 0.92, v));
        // Subtle speckled throat dots on azaleas
        if (shrubType === 'azalea' && v < 0.45 && absCenter < 0.5) {
          const speck = smoothstep(0.84, 0.94, tileNoise(u, v, 24, 24, 883));
          col = mixRgb(col, [0.55, 0.08, 0.22], speck * 0.72);
        }
        col = scaleRgb(col, 0.92 + striation * 0.10 + (velvet - 0.5) * 0.06);

        buffers.heights[idx] = h;
        buffers.roughness[idx] = clamp(roughBase + (1 - v) * 0.12 + (velvet - 0.5) * 0.08, 0.25, 0.92);
        buffers.ao[idx] = clamp(0.55 + 0.45 * smoothstep(0.0, 0.55, v));

        const offset = idx * 4;
        buffers.albedo[offset] = Math.round(clamp(col[0]) * 255);
        buffers.albedo[offset + 1] = Math.round(clamp(col[1]) * 255);
        buffers.albedo[offset + 2] = Math.round(clamp(col[2]) * 255);
        buffers.albedo[offset + 3] = 255;
      }
    }

    const normal = buildNormalFromHeight(buffers.heights, size, 2.4 * (size / 256), false);
    return {
      size,
      albedo: buffers.albedo,
      normal,
      roughness: scalarFieldToRgba(buffers.roughness, size),
      ao: scalarFieldToRgba(buffers.ao, size),
      height: scalarFieldToRgba(buffers.heights, size),
    };
  });
}

/* -------------------------------------------------------------------------- */
/*  5. PAINTERLY BRUSHSTROKE PBR TEXTURE (Hand Painted Style)                 */
/* -------------------------------------------------------------------------- */

export function generatePainterlyPbrPixels(scale = 4, strength = 0.65, size = 256): PbrPixelSet {
  const key = `painterly:${size}:${scale.toFixed(2)}:${strength.toFixed(2)}`;
  return getCachedPbr(key, () => {
    const count = size * size;
    const albedo = new Uint8ClampedArray(count * 4);
    const heights = new Float32Array(count);
    const rough = new Float32Array(count);
    const ao = new Float32Array(count);

    const sx = Math.max(2, Math.round(scale * 3));
    const sy = Math.max(2, Math.round(scale));

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const idx = y * size + x;

        // Directional painterly brushstroke field + canvas weave
        const warp = (tileFbm(u, v, sx, sy, 3, 331) - 0.5) * 0.16;
        const stroke = tileFbm(u + warp, v + warp * 0.45, sx * 2, sy, 3, 443);
        const bristle = tileNoise(u + warp, v, sx * 8, sy * 2, 557);
        const canvasWeave = (Math.sin(u * size * 0.78) * Math.sin(v * size * 0.78)) * 0.03;

        const pigment = 1 + ((stroke - 0.5) * 0.34 + (bristle - 0.5) * 0.16) * strength;
        const warmShift = (stroke - 0.5) * 0.08 * strength;
        const r = clamp(pigment + warmShift);
        const g = clamp(pigment + warmShift * 0.25);
        const b = clamp(pigment - warmShift * 0.55);

        const h = clamp(0.5 + (stroke - 0.5) * 0.45 * strength + (bristle - 0.5) * 0.22 * strength + canvasWeave);
        heights[idx] = h;
        rough[idx] = clamp(0.76 - (stroke - 0.5) * 0.14 * strength, 0.45, 0.96);
        ao[idx] = clamp(0.84 + h * 0.16);

        const offset = idx * 4;
        albedo[offset] = Math.round(r * 255);
        albedo[offset + 1] = Math.round(g * 255);
        albedo[offset + 2] = Math.round(b * 255);
        albedo[offset + 3] = 255;
      }
    }

    return {
      size,
      albedo,
      normal: buildNormalFromHeight(heights, size, 2.2 * strength, true),
      roughness: scalarFieldToRgba(rough, size),
      ao: scalarFieldToRgba(ao, size),
      height: scalarFieldToRgba(heights, size),
    };
  });
}
