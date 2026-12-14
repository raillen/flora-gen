/**
 * Coverage-preserving alpha mipmap pyramid generator for cutout foliage textures.
 *
 * Pure pixel-buffer module (zero DOM, zero Three.js dependencies).
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/foliage-mips.js`),
 * rewritten in strict TypeScript for Flora Gen's procedural PBR texture pipeline.
 *
 * Standard box-filtered mipmaps average alpha linearly across transparent gaps, causing
 * alpha-tested canopies to thin out and vanish at mid-to-far distances. This generator:
 * 1. Downsamples RGB in linear light weighted by each texel's alpha (zero dark halo bleed).
 * 2. Computes per-quadrant alpha coverage at mip 0 for a reference cutoff (`0.43`).
 * 3. Rescales each coarser mip level's alpha channel via an exact 256-bin histogram so every
 *    atlas quadrant preserves its reference visual coverage across distances.
 */

export interface MipmapLevel {
  readonly data: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export interface CoverageMipmapOptions {
  /** Reference alphaTest threshold in [0.05, 0.95]. Defaults to 0.43. */
  readonly alphaCutoff?: number;
  /** Atlas grid subdivision per axis (e.g. 2 for 2x2 leaf atlas, 4 for 4x4 flower atlas). Defaults to 2. */
  readonly tileGrid?: number;
  /** Whether RGB channels are encoded in sRGB (true for albedo, false for linear data). Defaults to true. */
  readonly isSrgb?: boolean;
  /** Maximum alpha rescale multiplier to avoid blocky expansion on tiny mip levels. Defaults to 4.0. */
  readonly maxAlphaBoost?: number;
}

const SRGB_TO_LINEAR_LUT = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  SRGB_TO_LINEAR_LUT[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgbByte(linear: number): number {
  const clamped = linear <= 0 ? 0 : linear >= 1 ? 1 : linear;
  const encoded = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(encoded * 255)));
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Measures the fraction of pixels with alpha >= cutoffByte inside a rectangular tile region. */
export function measureRegionAlphaCoverage(
  rgba: ArrayLike<number>,
  width: number,
  x0: number,
  y0: number,
  regionWidth: number,
  regionHeight: number,
  cutoffByte: number,
): number {
  let covered = 0;
  let total = 0;
  for (let y = y0; y < y0 + regionHeight; y++) {
    const rowOffset = y * width;
    for (let x = x0; x < x0 + regionWidth; x++) {
      const alpha = rgba[(rowOffset + x) * 4 + 3] ?? 0;
      if (alpha >= cutoffByte) covered++;
      total++;
    }
  }
  return total > 0 ? covered / total : 0;
}

/**
 * Finds a multiplicative alpha scale in [0.5, maxBoost] via exact 256-bin histogram search
 * so the region's coverage at `cutoffByte` matches `targetCoverage`.
 */
function findAlphaScaleForRegion(
  rgba: Uint8Array,
  width: number,
  x0: number,
  y0: number,
  regionWidth: number,
  regionHeight: number,
  cutoffByte: number,
  targetCoverage: number,
  maxBoost: number,
): number {
  const totalPixels = regionWidth * regionHeight;
  if (totalPixels <= 0 || targetCoverage <= 0) return 1;

  const histogram = new Uint32Array(256);
  for (let y = y0; y < y0 + regionHeight; y++) {
    const rowOffset = y * width;
    for (let x = x0; x < x0 + regionWidth; x++) {
      const a = rgba[(rowOffset + x) * 4 + 3] ?? 0;
      histogram[a] = (histogram[a] ?? 0) + 1;
    }
  }

  const desiredCount = Math.round(targetCoverage * totalPixels);
  if (desiredCount <= 0) return 1;

  // Walk down from 255 to find the alpha bin that accumulates `desiredCount` opaque pixels.
  let accum = 0;
  let pivotAlpha = 255;
  for (let bin = 255; bin >= 1; bin--) {
    accum += histogram[bin] ?? 0;
    pivotAlpha = bin;
    if (accum >= desiredCount) break;
  }

  if (pivotAlpha <= 0) return 1;
  const rawScale = cutoffByte / pivotAlpha;
  return Math.max(0.5, Math.min(maxBoost, rawScale));
}

function rescaleRegionAlpha(
  rgba: Uint8Array,
  width: number,
  x0: number,
  y0: number,
  regionWidth: number,
  regionHeight: number,
  scale: number,
): void {
  if (Math.abs(scale - 1) < 0.015) return;
  for (let y = y0; y < y0 + regionHeight; y++) {
    const rowOffset = y * width;
    for (let x = x0; x < x0 + regionWidth; x++) {
      const idx = (rowOffset + x) * 4 + 3;
      const a = rgba[idx] ?? 0;
      if (a > 0) {
        rgba[idx] = clampByte(a * scale);
      }
    }
  }
}

/** Downsamples one mip level by 2x using alpha-weighted linear RGB averaging. */
function downsampleLevel(
  src: Uint8Array,
  srcWidth: number,
  srcHeight: number,
  isSrgb: boolean,
): MipmapLevel {
  const dstWidth = Math.max(1, srcWidth >> 1);
  const dstHeight = Math.max(1, srcHeight >> 1);
  const dst = new Uint8Array(dstWidth * dstHeight * 4);

  for (let dy = 0; dy < dstHeight; dy++) {
    const sy0 = Math.min(srcHeight - 1, dy * 2);
    const sy1 = Math.min(srcHeight - 1, sy0 + 1);
    for (let dx = 0; dx < dstWidth; dx++) {
      const sx0 = Math.min(srcWidth - 1, dx * 2);
      const sx1 = Math.min(srcWidth - 1, sx0 + 1);

      const offsets = [
        (sy0 * srcWidth + sx0) * 4,
        (sy0 * srcWidth + sx1) * 4,
        (sy1 * srcWidth + sx0) * 4,
        (sy1 * srcWidth + sx1) * 4,
      ] as const;

      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let weightSum = 0;
      let alphaSum = 0;
      let rFallback = 0;
      let gFallback = 0;
      let bFallback = 0;

      for (const offset of offsets) {
        const rb = src[offset] ?? 0;
        const gb = src[offset + 1] ?? 0;
        const bb = src[offset + 2] ?? 0;
        const ab = src[offset + 3] ?? 0;

        const rLin = isSrgb ? (SRGB_TO_LINEAR_LUT[rb] ?? 0) : rb / 255;
        const gLin = isSrgb ? (SRGB_TO_LINEAR_LUT[gb] ?? 0) : gb / 255;
        const bLin = isSrgb ? (SRGB_TO_LINEAR_LUT[bb] ?? 0) : bb / 255;
        const aNorm = ab / 255;

        alphaSum += aNorm;
        rFallback += rLin;
        gFallback += gLin;
        bFallback += bLin;

        // Weight RGB strictly by alpha so transparent padding never darkens or bleeds foliage edges.
        if (aNorm > 0.01) {
          rSum += rLin * aNorm;
          gSum += gLin * aNorm;
          bSum += bLin * aNorm;
          weightSum += aNorm;
        }
      }

      const rOut = weightSum > 1e-4 ? rSum / weightSum : rFallback * 0.25;
      const gOut = weightSum > 1e-4 ? gSum / weightSum : gFallback * 0.25;
      const bOut = weightSum > 1e-4 ? bSum / weightSum : bFallback * 0.25;
      const aOut = alphaSum * 0.25;

      const dstOffset = (dy * dstWidth + dx) * 4;
      dst[dstOffset] = isSrgb ? linearToSrgbByte(rOut) : clampByte(rOut * 255);
      dst[dstOffset + 1] = isSrgb ? linearToSrgbByte(gOut) : clampByte(gOut * 255);
      dst[dstOffset + 2] = isSrgb ? linearToSrgbByte(bOut) : clampByte(bOut * 255);
      dst[dstOffset + 3] = clampByte(aOut * 255);
    }
  }

  return { data: dst, width: dstWidth, height: dstHeight };
}

/**
 * Generates a full power-of-two mipmap chain (including level 0) with per-tile
 * coverage preservation for alpha-tested foliage and flower atlases.
 */
export function buildCoveragePreservingMipmaps(
  baseRgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  options: CoverageMipmapOptions = {},
): MipmapLevel[] {
  const cutoff = Math.max(0.05, Math.min(0.95, options.alphaCutoff ?? 0.43));
  const cutoffByte = Math.round(cutoff * 255);
  const tileGrid = Math.max(1, Math.min(8, Math.round(options.tileGrid ?? 2)));
  const isSrgb = options.isSrgb ?? true;
  const maxBoost = Math.max(1, Math.min(8, options.maxAlphaBoost ?? 4.0));

  const level0 = new Uint8Array(width * height * 4);
  level0.set(baseRgba);

  const levels: MipmapLevel[] = [{ data: level0, width, height }];

  // Record mip-0 reference coverage for every atlas tile (and whole-image fallback for tiny mips).
  const wholeTargetCoverage = measureRegionAlphaCoverage(level0, width, 0, 0, width, height, cutoffByte);
  const tileCoverages: number[] = [];
  const baseTileW = Math.floor(width / tileGrid);
  const baseTileH = Math.floor(height / tileGrid);
  for (let ty = 0; ty < tileGrid; ty++) {
    for (let tx = 0; tx < tileGrid; tx++) {
      tileCoverages.push(
        measureRegionAlphaCoverage(
          level0,
          width,
          tx * baseTileW,
          ty * baseTileH,
          baseTileW,
          baseTileH,
          cutoffByte,
        ),
      );
    }
  }

  let current = levels[0]!;
  while (current.width > 1 || current.height > 1) {
    const next = downsampleLevel(current.data, current.width, current.height, isSrgb);

    // Apply per-tile histogram alpha normalization while tiles remain at least 4x4 texels.
    const tileW = Math.floor(next.width / tileGrid);
    const tileH = Math.floor(next.height / tileGrid);
    if (tileW >= 4 && tileH >= 4) {
      for (let ty = 0; ty < tileGrid; ty++) {
        for (let tx = 0; tx < tileGrid; tx++) {
          const target = tileCoverages[ty * tileGrid + tx] ?? wholeTargetCoverage;
          const scale = findAlphaScaleForRegion(
            next.data,
            next.width,
            tx * tileW,
            ty * tileH,
            tileW,
            tileH,
            cutoffByte,
            target,
            maxBoost,
          );
          rescaleRegionAlpha(next.data, next.width, tx * tileW, ty * tileH, tileW, tileH, scale);
        }
      }
    } else if (next.width >= 2 && next.height >= 2) {
      const scale = findAlphaScaleForRegion(
        next.data,
        next.width,
        0,
        0,
        next.width,
        next.height,
        cutoffByte,
        wholeTargetCoverage,
        maxBoost,
      );
      rescaleRegionAlpha(next.data, next.width, 0, 0, next.width, next.height, scale);
    }

    levels.push(next);
    current = next;
  }

  return levels;
}
