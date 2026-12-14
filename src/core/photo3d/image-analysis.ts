export interface PhotoAnalysisOptions {
  bgRemovalEnabled: boolean;
  bgThreshold: number;
  shadingWeight: number;
  smoothIterations: number;
}

export interface SilhouetteProfileRow {
  vNorm: number; // 0 = bottom (y=0), 1 = top (y=height)
  radiusNorm: number; // half-width normalized to bounding height
  centerOffsetNorm: number; // horizontal center shift normalized to height
  sampleU: number;
  sampleV: number;
}

export interface PhotoAnalysisResult {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  alphaMask: Float32Array;
  depthMap: Float32Array;
  normalRgba: Uint8ClampedArray;
  bounds: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    width: number;
    height: number;
  };
  aspectRatio: number;
  foregroundCoverage: number;
  profile: readonly SilhouetteProfileRow[];
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

/**
 * Estimates dominant border background color by averaging the perimeter ring pixels.
 */
function estimateBorderColor(rgba: Uint8ClampedArray, width: number, height: number): [number, number, number] {
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  const sample = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    if (rgba[idx + 3]! < 16) return;
    rSum += rgba[idx]!;
    gSum += rgba[idx + 1]!;
    bSum += rgba[idx + 2]!;
    count += 1;
  };

  for (let x = 0; x < width; x++) {
    sample(x, 0);
    sample(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    sample(0, y);
    sample(width - 1, y);
  }

  if (count === 0) return [255, 255, 255];
  return [rSum / count, gSum / count, bSum / count];
}

/**
 * Removes opaque photo background using a border-seeded BFS flood fill with chroma-distance gating,
 * preserving internal bright regions (e.g., white petals) that are not connected to the frame edge.
 */
function buildForegroundAlphaMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bgRemovalEnabled: boolean,
  bgThreshold: number,
): Float32Array {
  const count = width * height;
  const mask = new Float32Array(count);

  let transparentCount = 0;
  for (let i = 0; i < count; i++) {
    const a = rgba[i * 4 + 3]! / 255;
    mask[i] = a;
    if (a < 0.1) transparentCount += 1;
  }

  // If image already has meaningful transparency (>4% transparent pixels) or removal disabled, keep native alpha.
  if (!bgRemovalEnabled || transparentCount > count * 0.04) {
    return mask;
  }

  const [bgR, bgG, bgB] = estimateBorderColor(rgba, width, height);
  const hardDist = Math.max(0.03, Math.min(0.65, bgThreshold)) * 441.67;
  const softDist = hardDist * 1.45;
  const visited = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;

  const colorDist = (idx: number): number => {
    const o = idx * 4;
    const dr = rgba[o]! - bgR;
    const dg = rgba[o + 1]! - bgG;
    const db = rgba[o + 2]! - bgB;
    return Math.hypot(dr, dg, db);
  };

  const enqueueIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    const dist = colorDist(idx);
    if (dist <= hardDist) {
      visited[idx] = 1;
      mask[idx] = 0;
      queue[tail++] = idx;
    } else if (dist <= softDist) {
      const t = clamp01((dist - hardDist) / Math.max(1e-4, softDist - hardDist));
      mask[idx] = Math.min(mask[idx]!, t * t);
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(width - 1, y);
  }

  while (head < tail) {
    const current = queue[head++]!;
    const cx = current % width;
    const cy = Math.floor(current / width);
    if (cx > 0) enqueueIfBg(cx - 1, cy);
    if (cx + 1 < width) enqueueIfBg(cx + 1, cy);
    if (cy > 0) enqueueIfBg(cx, cy - 1);
    if (cy + 1 < height) enqueueIfBg(cx, cy + 1);
  }

  return mask;
}

/**
 * Two-pass Chamfer 3-4 distance transform estimating distance from the silhouette boundary.
 * Produces smooth Teddy-style volumetric inflation (thick trunks/canopies bulge organically).
 */
function computeSilhouetteDistanceField(
  mask: Float32Array,
  width: number,
  height: number,
): Float32Array {
  const count = width * height;
  const dist = new Float32Array(count);
  const inf = width + height;

  for (let i = 0; i < count; i++) {
    dist[i] = mask[i]! > 0.35 ? inf : 0;
  }

  // Forward pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      let d = dist[idx]!;
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[idx - 1]! + 1);
      if (y > 0) d = Math.min(d, dist[idx - width]! + 1);
      if (x > 0 && y > 0) d = Math.min(d, dist[idx - width - 1]! + 1.4142);
      if (x + 1 < width && y > 0) d = Math.min(d, dist[idx - width + 1]! + 1.4142);
      dist[idx] = d;
    }
  }

  // Backward pass
  let maxDist = 1;
  for (let y = height - 1; y >= 0; y--) {
    const row = y * width;
    for (let x = width - 1; x >= 0; x--) {
      const idx = row + x;
      let d = dist[idx]!;
      if (d === 0) continue;
      if (x + 1 < width) d = Math.min(d, dist[idx + 1]! + 1);
      if (y + 1 < height) d = Math.min(d, dist[idx + width]! + 1);
      if (x + 1 < width && y + 1 < height) d = Math.min(d, dist[idx + width + 1]! + 1.4142);
      if (x > 0 && y + 1 < height) d = Math.min(d, dist[idx + width - 1]! + 1.4142);
      dist[idx] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  // Ellipsoidal dome curve: sqrt(1 - (1 - t)^2) gives rounded organic cross-sections rather than sharp pyramids
  for (let i = 0; i < count; i++) {
    if (dist[i]! <= 0) {
      dist[i] = 0;
      continue;
    }
    const t = clamp01(dist[i]! / maxDist);
    dist[i] = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t)));
  }

  return dist;
}

function smoothFieldMasked(
  source: Float32Array,
  mask: Float32Array,
  width: number,
  height: number,
  iterations: number,
): Float32Array {
  let current = new Float32Array(source);
  let next = new Float32Array(source.length);
  const passes = Math.max(0, Math.min(8, Math.round(iterations)));

  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const idx = row + x;
        if (mask[idx]! <= 0.05) {
          next[idx] = 0;
          continue;
        }
        let sum = current[idx]! * 2;
        let weight = 2;
        if (x > 0) {
          sum += current[idx - 1]!;
          weight += 1;
        }
        if (x + 1 < width) {
          sum += current[idx + 1]!;
          weight += 1;
        }
        if (y > 0) {
          sum += current[idx - width]!;
          weight += 1;
        }
        if (y + 1 < height) {
          sum += current[idx + width]!;
          weight += 1;
        }
        next[idx] = sum / weight;
      }
    }
    const swap = current;
    current = next;
    next = swap;
  }

  return current;
}

/**
 * Generates a tangent-space normal map RGBA buffer from a normalized height field using a 3x3 Sobel operator.
 */
export function computeSobelNormalsFromHeight(
  heightField: Float32Array,
  width: number,
  height: number,
  strength = 3.2,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const sample = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    return heightField[cy * width + cx]!;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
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
      const ny = dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;

      const o = (y * width + x) * 4;
      out[o] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      out[o + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      out[o + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      out[o + 3] = 255;
    }
  }

  return out;
}

/**
 * Pure alpha-bleed dilation (prevents dark fringes along transparent edges during mipmap/bilinear filtering)
 * plus optional retro pixel-art crisp silhouette outline.
 */
export function applyAlphaBleedAndOutline(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  bleedIterations: number,
  outlinePixels = 0,
  outlineRgb: readonly [number, number, number] = [24, 30, 26],
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);

  // Optional crisp dark outline for 2.5D retro / pixel-art sprites
  const outlineRadius = Math.max(0, Math.min(3, Math.round(outlinePixels)));
  if (outlineRadius > 0) {
    const srcAlpha = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      srcAlpha[i] = out[i * 4 + 3]!;
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (srcAlpha[idx]! >= 120) continue;
        let touchesOpaque = false;
        for (let dy = -outlineRadius; dy <= outlineRadius && !touchesOpaque; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -outlineRadius; dx <= outlineRadius; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (dx * dx + dy * dy <= outlineRadius * outlineRadius + 1 && srcAlpha[ny * width + nx]! >= 140) {
              touchesOpaque = true;
              break;
            }
          }
        }
        if (touchesOpaque) {
          const o = idx * 4;
          out[o] = outlineRgb[0];
          out[o + 1] = outlineRgb[1];
          out[o + 2] = outlineRgb[2];
          out[o + 3] = 255;
        }
      }
    }
  }

  // Color bleed into transparent neighbors (leaving alpha at 0!)
  const passes = Math.max(0, Math.min(12, Math.round(bleedIterations)));
  if (passes === 0) return out;

  const filled = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    filled[i] = out[i * 4 + 3]! > 24 ? 1 : 0;
  }

  const nextRgb = new Uint8ClampedArray(out.length);
  const nextFilled = new Uint8Array(filled.length);

  for (let pass = 0; pass < passes; pass++) {
    nextRgb.set(out);
    nextFilled.set(filled);
    let changed = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (filled[idx]) continue;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let count = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            const nIdx = ny * width + nx;
            if (!filled[nIdx]) continue;
            const no = nIdx * 4;
            rSum += out[no]!;
            gSum += out[no + 1]!;
            bSum += out[no + 2]!;
            count += 1;
          }
        }

        if (count > 0) {
          const o = idx * 4;
          nextRgb[o] = Math.round(rSum / count);
          nextRgb[o + 1] = Math.round(gSum / count);
          nextRgb[o + 2] = Math.round(bSum / count);
          nextFilled[idx] = 1;
          changed = true;
        }
      }
    }

    out.set(nextRgb);
    filled.set(nextFilled);
    if (!changed) break;
  }

  return out;
}

/**
 * Extracts horizontal silhouette radii r(y) across the foreground bounding box for 360° axial lathe reconstruction.
 */
function extractAxialSilhouetteProfile(
  mask: Float32Array,
  width: number,
  height: number,
  bounds: PhotoAnalysisResult['bounds'],
  rowCount = 36,
): SilhouetteProfileRow[] {
  const rows: SilhouetteProfileRow[] = [];
  const bboxH = Math.max(1, bounds.height);
  const bboxCenterX = (bounds.minX + bounds.maxX) * 0.5;
  const rawRadii: number[] = [];
  const rawCenters: number[] = [];

  for (let i = 0; i < rowCount; i++) {
    // vNorm = 0 at bottom (bounds.maxY), 1 at top (bounds.minY)
    const vNorm = rowCount > 1 ? i / (rowCount - 1) : 0.5;
    const py = Math.max(
      0,
      Math.min(height - 1, Math.round(bounds.maxY - vNorm * (bounds.maxY - bounds.minY))),
    );
    let leftX = -1;
    let rightX = -1;
    for (let x = bounds.minX; x <= bounds.maxX; x++) {
      if (mask[py * width + x]! > 0.35) {
        if (leftX < 0) leftX = x;
        rightX = x;
      }
    }

    if (leftX < 0 || rightX < 0) {
      rawRadii.push(0.015);
      rawCenters.push(0);
    } else {
      const halfWidth = Math.max(0.5, (rightX - leftX + 1) * 0.5);
      const midX = (leftX + rightX) * 0.5;
      rawRadii.push(halfWidth / bboxH);
      rawCenters.push((midX - bboxCenterX) / bboxH);
    }
  }

  // Gentle 3-tap smoothing prevents jagged horizontal lathe rings while preserving silhouette notches
  for (let i = 0; i < rowCount; i++) {
    const prev = Math.max(0, i - 1);
    const next = Math.min(rowCount - 1, i + 1);
    const radiusNorm = rawRadii[prev]! * 0.22 + rawRadii[i]! * 0.56 + rawRadii[next]! * 0.22;
    const centerOffsetNorm = (rawCenters[prev]! * 0.22 + rawCenters[i]! * 0.56 + rawCenters[next]! * 0.22) * 0.35;
    const vNorm = rowCount > 1 ? i / (rowCount - 1) : 0.5;
    const py = bounds.maxY - vNorm * (bounds.maxY - bounds.minY);
    rows.push({
      vNorm,
      radiusNorm: Math.max(0.008, radiusNorm),
      centerOffsetNorm,
      sampleU: (bboxCenterX + centerOffsetNorm * bboxH) / Math.max(1, width - 1),
      sampleV: 1 - py / Math.max(1, height - 1),
    });
  }

  return rows;
}

/**
 * Full pure-data image analysis pipeline:
 * 1. Background removal / foreground alpha mask
 * 2. Tight foreground bounding box
 * 3. Multi-cue depth estimation (Euclidean Distance Transform + Shape-from-Shading luminance relief)
 * 4. Tangent-space Sobel normal map synthesis
 * 5. Axial silhouette profile extraction for 360° revolution
 */
export function analyzePhotoRgba(
  sourceRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: PhotoAnalysisOptions,
): PhotoAnalysisResult {
  const count = width * height;
  const alphaMask = buildForegroundAlphaMask(
    sourceRgba,
    width,
    height,
    options.bgRemovalEnabled,
    options.bgThreshold,
  );

  // Write cleaned alpha back onto a cloned RGBA buffer and bleed border colors cleanly
  const cleanedRgba = new Uint8ClampedArray(sourceRgba);
  let minX = width - 1;
  let maxX = 0;
  let minY = height - 1;
  let maxY = 0;
  let fgPixels = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const a = clamp01(alphaMask[idx]!);
      cleanedRgba[idx * 4 + 3] = Math.round(a * 255);
      if (a > 0.25) {
        fgPixels += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fallback if image was completely empty or threshold removed everything
  if (fgPixels === 0) {
    minX = Math.floor(width * 0.15);
    maxX = Math.floor(width * 0.85);
    minY = Math.floor(height * 0.15);
    maxY = Math.floor(height * 0.85);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = y * width + x;
        alphaMask[idx] = 1;
        cleanedRgba[idx * 4 + 3] = 255;
      }
    }
    fgPixels = (maxX - minX + 1) * (maxY - minY + 1);
  }

  const bledRgba = applyAlphaBleedAndOutline(cleanedRgba, width, height, 4, 0);

  // Multi-cue depth estimation: Silhouette Distance Transform + Shading Luminance Cue
  const distanceDepth = computeSilhouetteDistanceField(alphaMask, width, height);
  const rawDepth = new Float32Array(count);
  const shadingWeight = clamp01(options.shadingWeight);
  const distanceWeight = 1 - shadingWeight * 0.65;

  for (let i = 0; i < count; i++) {
    const a = alphaMask[i]!;
    if (a <= 0.05) {
      rawDepth[i] = 0;
      continue;
    }
    const o = i * 4;
    const luma = (0.299 * bledRgba[o]! + 0.587 * bledRgba[o + 1]! + 0.114 * bledRgba[o + 2]!) / 255;
    // Slight dome boost for brighter surfaces (closer to key light in typical botanical photos)
    const combined = distanceDepth[i]! * distanceWeight + luma * shadingWeight * 0.65;
    rawDepth[i] = clamp01(combined * Math.min(1, a * 1.4));
  }

  const depthMap = smoothFieldMasked(rawDepth, alphaMask, width, height, options.smoothIterations);
  const normalRgba = computeSobelNormalsFromHeight(depthMap, width, height, 3.6);

  const bboxWidth = Math.max(1, maxX - minX + 1);
  const bboxHeight = Math.max(1, maxY - minY + 1);
  const bounds = { minX, maxX, minY, maxY, width: bboxWidth, height: bboxHeight };
  const profile = extractAxialSilhouetteProfile(alphaMask, width, height, bounds, 36);

  return {
    width,
    height,
    rgba: bledRgba,
    alphaMask,
    depthMap,
    normalRgba,
    bounds,
    aspectRatio: bboxWidth / bboxHeight,
    foregroundCoverage: fgPixels / Math.max(1, count),
    profile,
  };
}
