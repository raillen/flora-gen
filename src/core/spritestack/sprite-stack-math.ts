import type { SpriteStackConfig, SpriteStackSheetLayout } from '../../model/assets/spritestack';

export interface SpriteStackSliceRect {
  readonly index: number;
  readonly col: number;
  readonly row: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
  readonly normalizedHeight: number;
}

export interface SpriteStackSheetLayoutResult {
  readonly layout: SpriteStackSheetLayout;
  readonly sliceCount: number;
  readonly sliceResolution: number;
  readonly cols: number;
  readonly rows: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly slices: readonly SpriteStackSliceRect[];
}

export interface SpriteStackHeightSlab {
  readonly index: number;
  readonly yBottom: number;
  readonly yTop: number;
  readonly yCenter: number;
  readonly normalizedHeight: number;
}

export interface SpriteStackLayerTransform {
  readonly index: number;
  readonly offsetY: number;
  readonly scaleY: number;
  readonly rotationRad: number;
  readonly shadeMultiplier: number;
}

export interface SpriteStackManifest {
  readonly schemaVersion: 1;
  readonly generator: 'flora-gen-sprite-stack';
  readonly assetName: string;
  readonly sliceCount: number;
  readonly sliceResolution: number;
  readonly sheetLayout: SpriteStackSheetLayout;
  readonly cols: number;
  readonly rows: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly pixelArtMode: boolean;
  readonly outlinePixels: number;
  readonly heightShading: number;
  readonly recommendedSpacingPx: number;
  readonly recommendedPitchDeg: number;
  readonly worldDimensions: readonly [number, number, number];
  readonly footprintDiameterMeters: number;
  readonly slices: readonly SpriteStackSliceRect[];
}

/**
 * Computes deterministic sheet dimensions and pixel/UV rectangles for all horizontal slices.
 * Slice 0 is always the ground-level base; sliceCount - 1 is the topmost canopy slice.
 */
export function computeSpriteStackSheetLayout(
  sliceCount: number,
  sliceResolution: number,
  layout: SpriteStackSheetLayout,
): SpriteStackSheetLayoutResult {
  const safeCount = Math.max(1, Math.round(sliceCount));
  const safeRes = Math.max(8, Math.round(sliceResolution));

  let cols = safeCount;
  let rows = 1;
  if (layout === 'vertical-strip') {
    cols = 1;
    rows = safeCount;
  } else if (layout === 'compact-grid') {
    cols = Math.max(1, Math.ceil(Math.sqrt(safeCount)));
    rows = Math.max(1, Math.ceil(safeCount / cols));
  }

  const sheetWidth = cols * safeRes;
  const sheetHeight = rows * safeRes;
  const denom = Math.max(1, safeCount - 1);

  const slices: SpriteStackSliceRect[] = [];
  for (let i = 0; i < safeCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * safeRes;
    const y = row * safeRes;
    slices.push({
      index: i,
      col,
      row,
      x,
      y,
      width: safeRes,
      height: safeRes,
      u0: Number((x / sheetWidth).toFixed(6)),
      v0: Number((y / sheetHeight).toFixed(6)),
      u1: Number(((x + safeRes) / sheetWidth).toFixed(6)),
      v1: Number(((y + safeRes) / sheetHeight).toFixed(6)),
      normalizedHeight: Number((i / denom).toFixed(5)),
    });
  }

  return {
    layout,
    sliceCount: safeCount,
    sliceResolution: safeRes,
    cols,
    rows,
    sheetWidth,
    sheetHeight,
    slices,
  };
}

/**
 * Splits a vertical height interval [minY, maxY] into evenly spaced horizontal slabs
 * with optional overlap so thin angled leaves and branches stay solid between slices.
 */
export function computeSpriteStackSlabs(
  minY: number,
  maxY: number,
  sliceCount: number,
  overlap = 1.4,
): SpriteStackHeightSlab[] {
  const safeCount = Math.max(1, Math.round(sliceCount));
  const safeSpan = Math.max(0.01, maxY - minY);
  const step = safeSpan / safeCount;
  const clampedOverlap = Math.max(1.0, Math.min(2.5, overlap));
  const halfThickness = (step * clampedOverlap) * 0.5;
  const denom = Math.max(1, safeCount - 1);

  const slabs: SpriteStackHeightSlab[] = [];
  for (let i = 0; i < safeCount; i++) {
    const yCenter = minY + (i + 0.5) * step;
    const yBottom = Math.max(minY - step * 0.25, yCenter - halfThickness);
    const yTop = Math.min(maxY + step * 0.25, yCenter + halfThickness);
    slabs.push({
      index: i,
      yBottom,
      yTop,
      yCenter,
      normalizedHeight: i / denom,
    });
  }
  return slabs;
}

/**
 * Pure 2.5D projection math for rendering a sprite stack on a 2D canvas (danielwh2/sprite-stacking style).
 * Returns vertical pixel offset (upward is negative Y), foreshortening Y-scale, rotation, and height shade.
 */
export function computeStackedLayerTransform(
  sliceIndex: number,
  sliceCount: number,
  yawRad: number,
  pitchDeg: number,
  layerSpacingPx: number,
  heightShading: number,
): SpriteStackLayerTransform {
  const clampedPitch = Math.max(10, Math.min(85, pitchDeg));
  const pitchRad = (clampedPitch * Math.PI) / 180;
  // Viewed from pitch above horizon: flat slices foreshorten by sin(pitch), vertical height projects by cos(pitch)
  const scaleY = Math.max(0.18, Math.sin(pitchRad));
  const verticalFactor = Math.max(0.25, Math.cos(pitchRad));
  const offsetY = sliceIndex === 0 ? 0 : -sliceIndex * layerSpacingPx * verticalFactor;

  const t = sliceCount > 1 ? sliceIndex / (sliceCount - 1) : 1;
  const clampedShade = Math.max(0, Math.min(0.65, heightShading));
  // Subtle non-linear ambient occlusion: base slices darker, upper canopy brightly lit
  const shadeMultiplier = 1 - clampedShade * (1 - Math.pow(t, 0.72));

  return {
    index: sliceIndex,
    offsetY,
    scaleY,
    rotationRad: yawRad,
    shadeMultiplier,
  };
}

/**
 * Post-processes a single RGBA slice buffer in pure JS (no DOM/WebGL):
 * - Applies crisp alpha cutoff, height-based ambient shading, optional retro color quantization,
 *   and an optional dark silhouette outline (1–2 px) for authentic pixel-art sprite stacking.
 */
export function processSpriteStackSliceRgba(
  rgba: Uint8ClampedArray,
  size: number,
  options: {
    normalizedHeight: number;
    pixelArtMode: boolean;
    colorLevels: number;
    outlinePixels: number;
    heightShading: number;
    alphaCutoff?: number;
  },
): Uint8ClampedArray {
  const totalPixels = size * size;
  const out = new Uint8ClampedArray(totalPixels * 4);
  const cutoff = Math.round(Math.max(0.05, Math.min(0.95, options.alphaCutoff ?? 0.32)) * 255);
  const levels = Math.max(4, Math.min(32, Math.round(options.colorLevels)));
  const step = 255 / (levels - 1);
  const shade = 1 - Math.max(0, Math.min(0.65, options.heightShading)) * (1 - Math.pow(options.normalizedHeight, 0.72));

  const opaqueMask = new Uint8Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const o = i * 4;
    const a = rgba[o + 3] ?? 0;
    if (a < cutoff) {
      out[o] = 0;
      out[o + 1] = 0;
      out[o + 2] = 0;
      out[o + 3] = 0;
      continue;
    }

    opaqueMask[i] = 1;
    let r = (rgba[o] ?? 0) * shade;
    let g = (rgba[o + 1] ?? 0) * shade;
    let b = (rgba[o + 2] ?? 0) * shade;

    if (options.pixelArtMode) {
      r = Math.round(r / step) * step;
      g = Math.round(g / step) * step;
      b = Math.round(b / step) * step;
    }

    out[o] = Math.max(0, Math.min(255, Math.round(r)));
    out[o + 1] = Math.max(0, Math.min(255, Math.round(g)));
    out[o + 2] = Math.max(0, Math.min(255, Math.round(b)));
    out[o + 3] = options.pixelArtMode ? 255 : a;
  }

  const outlineRadius = options.pixelArtMode ? Math.max(0, Math.min(2, Math.round(options.outlinePixels))) : 0;
  if (outlineRadius > 0) {
    // Paint a deep botanical charcoal outline around opaque pixels on transparent border neighbors
    const outlineR = Math.round(22 * shade);
    const outlineG = Math.round(28 * shade);
    const outlineB = Math.round(24 * shade);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = y * size + x;
        if (opaqueMask[idx] === 1) continue;

        let touchesOpaque = false;
        for (let dy = -outlineRadius; dy <= outlineRadius && !touchesOpaque; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= size) continue;
          for (let dx = -outlineRadius; dx <= outlineRadius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= size) continue;
            if (dx * dx + dy * dy > outlineRadius * outlineRadius + 1) continue;
            if (opaqueMask[ny * size + nx] === 1) {
              touchesOpaque = true;
              break;
            }
          }
        }

        if (touchesOpaque) {
          const o = idx * 4;
          out[o] = outlineR;
          out[o + 1] = outlineG;
          out[o + 2] = outlineB;
          out[o + 3] = 255;
        }
      }
    }
  }

  return out;
}

export function buildSpriteStackManifest(
  assetName: string,
  config: SpriteStackConfig,
  worldDimensions: readonly [number, number, number],
  footprintDiameterMeters: number,
): SpriteStackManifest {
  const layout = computeSpriteStackSheetLayout(
    config.sliceCount,
    config.sliceResolution,
    config.sheetLayout,
  );
  return {
    schemaVersion: 1,
    generator: 'flora-gen-sprite-stack',
    assetName,
    sliceCount: layout.sliceCount,
    sliceResolution: layout.sliceResolution,
    sheetLayout: layout.layout,
    cols: layout.cols,
    rows: layout.rows,
    sheetWidth: layout.sheetWidth,
    sheetHeight: layout.sheetHeight,
    pixelArtMode: config.pixelArtMode,
    outlinePixels: config.outlinePixels,
    heightShading: config.heightShading,
    recommendedSpacingPx: config.layerSpacingPx,
    recommendedPitchDeg: config.pitchDeg,
    worldDimensions: [
      Number(worldDimensions[0].toFixed(3)),
      Number(worldDimensions[1].toFixed(3)),
      Number(worldDimensions[2].toFixed(3)),
    ],
    footprintDiameterMeters: Number(footprintDiameterMeters.toFixed(3)),
    slices: layout.slices,
  };
}
