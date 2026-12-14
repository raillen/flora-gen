import type { SpriteStackBakeConfig, SpriteStackSourceMode } from '../../model/assets/sprite-stack';

export interface SpriteStackSliceSlab {
  readonly index: number;
  readonly yBottom: number;
  readonly yTop: number;
  readonly yCenter: number;
  readonly normalizedHeight: number;
}

export interface SpriteStackManifest {
  readonly schemaVersion: 1;
  readonly generator: 'flora-gen-sprite-stack';
  readonly assetName: string;
  readonly sourceMode: SpriteStackSourceMode;
  readonly orientation: 'horizontal-ground-first';
  readonly sliceWidth: number;
  readonly sliceHeight: number;
  readonly sliceCount: number;
  readonly stripWidth: number;
  readonly stripHeight: number;
  readonly worldDimensions: readonly [number, number, number];
  readonly recommendedPitchDeg: number;
  readonly recommendedLayerSpread: number;
  readonly paletteColors: number;
  readonly outlinePixels: number;
  readonly channels: {
    readonly albedo: string;
    readonly normal: string;
  };
}

export interface SlicePostProcessOptions {
  readonly alphaCutoff?: number;
  readonly dilatePixels?: number;
  readonly paletteColors?: number;
  readonly outlinePixels?: number;
}

export interface FourViewCarveResult {
  readonly sliceWidth: number;
  readonly sliceHeight: number;
  readonly sliceCount: number;
  readonly stripWidth: number;
  readonly stripHeight: number;
  readonly albedoStripRgba: Uint8ClampedArray;
  readonly normalStripRgba: Uint8ClampedArray;
  readonly occupiedVoxels: number;
}

/**
 * Computes ground-first horizontal slab bounds [yBottom, yTop] along Y for slicing a 3D mesh.
 * Slight slab overlap prevents thin leaves or horizontal branches from disappearing between layers.
 */
export function computeSlicePlanes(
  minY: number,
  maxY: number,
  sliceCount: number,
  overlap = 0.5,
): SpriteStackSliceSlab[] {
  const safeCount = Math.max(1, Math.round(sliceCount));
  const safeSpan = Math.max(1e-4, maxY - minY);
  const step = safeSpan / safeCount;
  const pad = step * Math.max(0, Math.min(1.25, overlap)) * 0.5;

  const slabs: SpriteStackSliceSlab[] = [];
  for (let i = 0; i < safeCount; i++) {
    const rawBottom = minY + i * step;
    const rawTop = rawBottom + step;
    slabs.push({
      index: i,
      yBottom: rawBottom - pad,
      yTop: rawTop + pad,
      yCenter: (rawBottom + rawTop) * 0.5,
      normalizedHeight: safeCount === 1 ? 0.5 : i / (safeCount - 1),
    });
  }
  return slabs;
}

/**
 * Deterministic vertical screen offset (in CSS pixels) for layer `layerIndex` (0 = ground).
 * Matches classic sprite-stacking projection: lower pitch tilts slices vertically taller.
 */
export function computeStackLayerOffsetPx(
  layerIndex: number,
  pitchDeg: number,
  layerSpread: number,
  pixelScale: number,
): number {
  const clampedPitch = Math.max(15, Math.min(75, pitchDeg));
  const pitchRad = (clampedPitch * Math.PI) / 180;
  // At 90deg top-down, vertical shift approaches 0; at lower pitch angles, layers separate vertically.
  const pitchFactor = Math.cos(pitchRad);
  return layerIndex * pitchFactor * layerSpread * pixelScale * 1.15;
}

/**
 * Computes vertical squash factor applied to each rotated horizontal slice for the given pitch angle.
 */
export function computeStackPitchSquash(pitchDeg: number): number {
  const clampedPitch = Math.max(15, Math.min(75, pitchDeg));
  return Math.sin((clampedPitch * Math.PI) / 180);
}

/**
 * Quantizes an 8-bit color channel smoothly into a retro palette bucket count.
 */
function quantizeChannel(value: number, levelsPerChannel: number): number {
  if (levelsPerChannel <= 1) return value;
  const step = 255 / (levelsPerChannel - 1);
  return Math.max(0, Math.min(255, Math.round(Math.round(value / step) * step)));
}

/**
 * Applies pixel-art cleanup to a single slice buffer (albedo + optional synchronized normal):
 * 1) Hard alpha thresholding for crisp pixel edges
 * 2) Optional 1px neighbor dilation (fills 1px gaps on thin foliage/stems)
 * 3) Optional retro color quantization
 * 4) Optional 1px dark silhouette outline on outer border pixels
 */
export function postProcessSliceBuffers(
  albedoInput: Uint8ClampedArray,
  normalInput: Uint8ClampedArray | null,
  width: number,
  height: number,
  options: SlicePostProcessOptions = {},
): { albedo: Uint8ClampedArray; normal: Uint8ClampedArray } {
  const count = width * height;
  const alphaThreshold = Math.round(Math.max(0.05, Math.min(0.95, options.alphaCutoff ?? 0.35)) * 255);
  const albedo = new Uint8ClampedArray(count * 4);
  const normal = new Uint8ClampedArray(count * 4);

  // Pass 1: hard alpha cutoff
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    if (albedoInput[o + 3]! >= alphaThreshold) {
      albedo[o] = albedoInput[o]!;
      albedo[o + 1] = albedoInput[o + 1]!;
      albedo[o + 2] = albedoInput[o + 2]!;
      albedo[o + 3] = 255;

      if (normalInput) {
        normal[o] = normalInput[o]!;
        normal[o + 1] = normalInput[o + 1]!;
        normal[o + 2] = normalInput[o + 2]!;
        normal[o + 3] = 255;
      } else {
        normal[o] = 128;
        normal[o + 1] = 255;
        normal[o + 2] = 128;
        normal[o + 3] = 255;
      }
    }
  }

  // Pass 2: optional 1px dilation for delicate stems & leaf cards
  const dilatePasses = Math.max(0, Math.min(1, Math.round(options.dilatePixels ?? 0)));
  if (dilatePasses > 0) {
    const srcA = new Uint8ClampedArray(albedo);
    const srcN = new Uint8ClampedArray(normal);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        if (srcA[idx + 3]! > 0) continue;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let nxSum = 0;
        let nySum = 0;
        let nzSum = 0;
        let hits = 0;

        // 4-connected neighbor check keeps silhouettes crisp without over-bloating corners
        const neighbors: readonly [number, number][] = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const nIdx = (ny * width + nx) * 4;
          if (srcA[nIdx + 3]! === 0) continue;
          rSum += srcA[nIdx]!;
          gSum += srcA[nIdx + 1]!;
          bSum += srcA[nIdx + 2]!;
          nxSum += srcN[nIdx]!;
          nySum += srcN[nIdx + 1]!;
          nzSum += srcN[nIdx + 2]!;
          hits++;
        }

        // Only fill concave/bridge gaps (>= 2 neighbors) to avoid fattening the outer perimeter too aggressively
        if (hits >= 2) {
          albedo[idx] = Math.round(rSum / hits);
          albedo[idx + 1] = Math.round(gSum / hits);
          albedo[idx + 2] = Math.round(bSum / hits);
          albedo[idx + 3] = 255;

          normal[idx] = Math.round(nxSum / hits);
          normal[idx + 1] = Math.round(nySum / hits);
          normal[idx + 2] = Math.round(nzSum / hits);
          normal[idx + 3] = 255;
        }
      }
    }
  }

  // Pass 3: optional retro palette quantization
  const paletteColors = Math.max(0, Math.round(options.paletteColors ?? 0));
  if (paletteColors > 0) {
    // Derive per-channel bucket count (e.g., 16 colors -> ~4 levels/ch, 24 -> ~5, 32 -> ~6)
    const levels = Math.max(3, Math.min(12, Math.round(Math.cbrt(paletteColors) * 1.45)));
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      if (albedo[o + 3]! === 0) continue;
      albedo[o] = quantizeChannel(albedo[o]!, levels);
      albedo[o + 1] = quantizeChannel(albedo[o + 1]!, levels);
      albedo[o + 2] = quantizeChannel(albedo[o + 2]!, levels);
    }
  }

  // Pass 4: optional 1px dark silhouette outline (tints outer edge pixels softly darker rather than expanding)
  const outlinePx = Math.max(0, Math.min(1, Math.round(options.outlinePixels ?? 0)));
  if (outlinePx > 0) {
    const srcA = new Uint8ClampedArray(albedo);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        if (srcA[idx + 3]! === 0) continue;
        const hasEmptyNeighbor =
          x === 0 ||
          x === width - 1 ||
          y === 0 ||
          y === height - 1 ||
          srcA[(y * width + (x - 1)) * 4 + 3]! === 0 ||
          srcA[(y * width + (x + 1)) * 4 + 3]! === 0 ||
          srcA[((y - 1) * width + x) * 4 + 3]! === 0 ||
          srcA[((y + 1) * width + x) * 4 + 3]! === 0;
        if (hasEmptyNeighbor) {
          albedo[idx] = Math.round(srcA[idx]! * 0.42);
          albedo[idx + 1] = Math.round(srcA[idx + 1]! * 0.44);
          albedo[idx + 2] = Math.round(srcA[idx + 2]! * 0.48);
        }
      }
    }
  }

  return { albedo, normal };
}

/**
 * Pure TypeScript implementation of the classic 4-view orthographic sprite-stacking voxel carver
 * inspired by danielwh2/sprite-stacking (Top | Side | Front | Back horizontal 1x4 sheet).
 *
 * A voxel (x, y, z) survives where all 4 orthographic views are opaque at its projected pixel,
 * blends color from the closest visible surface views, and estimates 3D surface normals via
 * finite differences of the carved occupancy field.
 */
export function carveFourViewSheetToSlices(
  sheetRgba: Uint8ClampedArray,
  sheetWidth: number,
  sheetHeight: number,
  requestedSlices: number,
  options: SlicePostProcessOptions = {},
): FourViewCarveResult {
  const panelWidth = Math.max(8, Math.floor(sheetWidth / 4));
  const panelHeight = Math.max(8, sheetHeight);
  const sliceSize = Math.min(panelWidth, 64);
  const sliceCount = Math.max(8, Math.min(64, Math.round(requestedSlices)));

  const samplePanel = (
    panelIndex: number,
    u: number,
    v: number,
  ): [number, number, number, number] => {
    const px = Math.max(0, Math.min(panelWidth - 1, Math.floor(u * panelWidth)));
    const py = Math.max(0, Math.min(panelHeight - 1, Math.floor(v * panelHeight)));
    const x = panelIndex * panelWidth + px;
    const o = (py * sheetWidth + x) * 4;
    return [sheetRgba[o] ?? 0, sheetRgba[o + 1] ?? 0, sheetRgba[o + 2] ?? 0, sheetRgba[o + 3] ?? 0];
  };

  const alphaCut = Math.round((options.alphaCutoff ?? 0.35) * 255);
  const occupancy = new Uint8Array(sliceSize * sliceCount * sliceSize);
  const colors = new Uint8ClampedArray(sliceSize * sliceCount * sliceSize * 4);
  let occupiedVoxels = 0;

  const voxelIdx = (x: number, y: number, z: number): number =>
    (y * sliceSize + z) * sliceSize + x;

  for (let y = 0; y < sliceCount; y++) {
    // vFromTop = 0 at top of sprite (y = sliceCount - 1), 1 at ground (y = 0)
    const vFromTop = 1 - (y + 0.5) / sliceCount;
    for (let z = 0; z < sliceSize; z++) {
      const vz = (z + 0.5) / sliceSize;
      for (let x = 0; x < sliceSize; x++) {
        const ux = (x + 0.5) / sliceSize;

        // Panel 0: Top (+Y looking down -> x=ux, y=vz)
        const top = samplePanel(0, ux, vz);
        if (top[3] < alphaCut) continue;

        // Panel 1: Side (+X looking left -> horizontal=vz, vertical=vFromTop)
        const side = samplePanel(1, vz, vFromTop);
        if (side[3] < alphaCut) continue;

        // Panel 2: Front (+Z looking -Z -> horizontal=ux, vertical=vFromTop)
        const front = samplePanel(2, ux, vFromTop);
        if (front[3] < alphaCut) continue;

        // Panel 3: Back (-Z looking +Z -> horizontal=1-ux, vertical=vFromTop)
        const back = samplePanel(3, 1 - ux, vFromTop);
        if (back[3] < alphaCut) continue;

        const idx = voxelIdx(x, y, z);
        occupancy[idx] = 1;
        occupiedVoxels++;

        // Choose best color source by proximity to each surface face
        const topBias = y / Math.max(1, sliceCount - 1);
        const frontBias = z / Math.max(1, sliceSize - 1);
        const backBias = 1 - frontBias;
        const sideBias = Math.abs(ux - 0.5) * 2;

        let chosen = top;
        if (topBias > 0.78) {
          chosen = top;
        } else if (sideBias > Math.max(frontBias, backBias) * 0.92) {
          chosen = side;
        } else {
          chosen = frontBias >= backBias ? front : back;
        }

        const cOff = idx * 4;
        colors[cOff] = chosen[0];
        colors[cOff + 1] = chosen[1];
        colors[cOff + 2] = chosen[2];
        colors[cOff + 3] = 255;
      }
    }
  }

  const stripWidth = sliceSize * sliceCount;
  const stripHeight = sliceSize;
  const albedoStripRgba = new Uint8ClampedArray(stripWidth * stripHeight * 4);
  const normalStripRgba = new Uint8ClampedArray(stripWidth * stripHeight * 4);

  const isSolid = (x: number, y: number, z: number): number => {
    if (x < 0 || x >= sliceSize || y < 0 || y >= sliceCount || z < 0 || z >= sliceSize) return 0;
    return occupancy[voxelIdx(x, y, z)]!;
  };

  for (let y = 0; y < sliceCount; y++) {
    const rawSliceA = new Uint8ClampedArray(sliceSize * sliceSize * 4);
    const rawSliceN = new Uint8ClampedArray(sliceSize * sliceSize * 4);

    for (let z = 0; z < sliceSize; z++) {
      for (let x = 0; x < sliceSize; x++) {
        const idx = voxelIdx(x, y, z);
        if (!occupancy[idx]) continue;

        const srcOff = idx * 4;
        const dstOff = (z * sliceSize + x) * 4;
        rawSliceA[dstOff] = colors[srcOff]!;
        rawSliceA[dstOff + 1] = colors[srcOff + 1]!;
        rawSliceA[dstOff + 2] = colors[srcOff + 2]!;
        rawSliceA[dstOff + 3] = 255;

        // 3D central difference normal pointing away from solid interior
        let nx = isSolid(x - 1, y, z) - isSolid(x + 1, y, z);
        let ny = isSolid(x, y - 1, z) - isSolid(x, y + 1, z) + 0.35;
        let nz = isSolid(x, y, z - 1) - isSolid(x, y, z + 1);
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;

        rawSliceN[dstOff] = Math.round((nx * 0.5 + 0.5) * 255);
        rawSliceN[dstOff + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        rawSliceN[dstOff + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        rawSliceN[dstOff + 3] = 255;
      }
    }

    const processed = postProcessSliceBuffers(rawSliceA, rawSliceN, sliceSize, sliceSize, {
      ...options,
      dilatePixels: 0,
    });

    const stripXOffset = y * sliceSize;
    for (let z = 0; z < sliceSize; z++) {
      const srcRow = z * sliceSize * 4;
      const dstRow = (z * stripWidth + stripXOffset) * 4;
      albedoStripRgba.set(processed.albedo.subarray(srcRow, srcRow + sliceSize * 4), dstRow);
      normalStripRgba.set(processed.normal.subarray(srcRow, srcRow + sliceSize * 4), dstRow);
    }
  }

  return {
    sliceWidth: sliceSize,
    sliceHeight: sliceSize,
    sliceCount,
    stripWidth,
    stripHeight,
    albedoStripRgba,
    normalStripRgba,
    occupiedVoxels,
  };
}

/**
 * Generates a deterministic procedural 4-view pixel-art botanical sheet (Top | Side | Front | Back)
 * of a stylized bonsai pine/oak so users can test the classic 4-view carving mode immediately.
 */
export function buildSampleFourViewBotanicalSheet(panelSize = 32): {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
} {
  const w = panelSize * 4;
  const h = panelSize;
  const rgba = new Uint8ClampedArray(w * h * 4);

  const setPx = (panel: number, x: number, y: number, r: number, g: number, b: number) => {
    if (x < 0 || x >= panelSize || y < 0 || y >= panelSize) return;
    const o = (y * w + (panel * panelSize + x)) * 4;
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = 255;
  };

  const cx = (panelSize - 1) * 0.5;
  const cy = (panelSize - 1) * 0.5;

  // Panel 0: Top view — lush rounded leafy canopy with subtle highlight rings
  for (let y = 0; y < panelSize; y++) {
    for (let x = 0; x < panelSize; x++) {
      const dx = (x - cx) / (panelSize * 0.42);
      const dy = (y - cy) / (panelSize * 0.42);
      const angle = Math.atan2(dy, dx);
      const wobble = 1 + Math.sin(angle * 5) * 0.08 + Math.cos(angle * 3) * 0.05;
      const dist = Math.hypot(dx, dy) / wobble;
      if (dist <= 1) {
        const shade = dist < 0.45 ? 1.15 : dist < 0.78 ? 1.0 : 0.82;
        const speckle = ((x * 13 + y * 7) % 5 === 0) ? 14 : 0;
        setPx(
          0,
          x,
          y,
          Math.min(255, Math.round(52 * shade + speckle)),
          Math.min(255, Math.round(138 * shade + speckle)),
          Math.min(255, Math.round(66 * shade)),
        );
      }
    }
  }

  // Panels 1, 2, 3: Side, Front, Back — ceramic pot + woody trunk + layered leafy dome + blossoms
  for (let panel = 1; panel <= 3; panel++) {
    for (let y = 0; y < panelSize; y++) {
      const yn = y / (panelSize - 1); // 0 = top, 1 = bottom
      for (let x = 0; x < panelSize; x++) {
        const xn = (x - cx) / (panelSize * 0.5); // -1..1

        // Ceramic base pot (bottom 18%)
        if (yn >= 0.82) {
          const potHalfWidth = 0.48 - (yn - 0.82) * 0.65;
          if (Math.abs(xn) <= potHalfWidth) {
            const rim = yn < 0.86 ? 1.16 : 0.94;
            setPx(panel, x, y, Math.round(168 * rim), Math.round(92 * rim), Math.round(64 * rim));
            continue;
          }
        }

        // Woody trunk (55%..83%) with subtle bonsai curve
        if (yn >= 0.52 && yn < 0.83) {
          const curveShift = panel === 1 ? Math.sin(yn * 7) * 0.08 : (panel === 2 ? 0.05 : -0.05) * Math.sin(yn * 6);
          const trunkHalfWidth = 0.14 + (yn - 0.52) * 0.16;
          if (Math.abs(xn - curveShift) <= trunkHalfWidth) {
            const grain = (x + y * 3) % 4 === 0 ? 0.86 : 1.0;
            setPx(panel, x, y, Math.round(118 * grain), Math.round(80 * grain), Math.round(54 * grain));
            continue;
          }
        }

        // Layered leafy canopy crown (10%..60%)
        const crownDy = (yn - 0.34) / 0.27;
        const crownDx = xn / 0.82;
        const bump = Math.sin(xn * 6 + panel) * 0.06;
        const dist = Math.hypot(crownDx, crownDy) + bump;
        if (dist <= 1.0) {
          const isBlossom = ((x * 11 + y * 17 + panel * 5) % 19 === 0) && dist < 0.82;
          if (isBlossom) {
            setPx(panel, x, y, 245, 196, 84);
          } else {
            const topLight = 1.16 - yn * 0.52;
            setPx(
              panel,
              x,
              y,
              Math.min(255, Math.round(48 * topLight)),
              Math.min(255, Math.round(134 * topLight)),
              Math.min(255, Math.round(62 * topLight)),
            );
          }
        }
      }
    }
  }

  return { width: w, height: h, rgba };
}

export function buildSpriteStackManifest(
  assetName: string,
  config: SpriteStackBakeConfig,
  worldDimensions: readonly [number, number, number],
  overrideSliceSize?: number,
): SpriteStackManifest {
  const sliceSize = overrideSliceSize ?? config.sliceResolution;
  const safeName = assetName.replace(/[^a-zA-Z0-9_-]+/g, '-').toLowerCase() || 'flora-stack';
  return {
    schemaVersion: 1,
    generator: 'flora-gen-sprite-stack',
    assetName: safeName,
    sourceMode: config.sourceMode,
    orientation: 'horizontal-ground-first',
    sliceWidth: sliceSize,
    sliceHeight: sliceSize,
    sliceCount: config.sliceCount,
    stripWidth: sliceSize * config.sliceCount,
    stripHeight: sliceSize,
    worldDimensions: [
      Number(worldDimensions[0].toFixed(3)),
      Number(worldDimensions[1].toFixed(3)),
      Number(worldDimensions[2].toFixed(3)),
    ],
    recommendedPitchDeg: config.pitchDeg,
    recommendedLayerSpread: Number(config.layerSpread.toFixed(2)),
    paletteColors: config.paletteColors,
    outlinePixels: config.outlinePixels,
    channels: {
      albedo: `${safeName}-slices.png`,
      normal: `${safeName}-slices-normal.png`,
    },
  };
}
