import {
  getGameSpriteStyleSpec,
  type GameSpriteConfig,
  type GameSpriteStyleId,
} from '../../model/assets/game-sprites';

export interface GameSpriteFrameRect {
  readonly directionIndex: number;
  readonly directionLabel: string;
  readonly yawDeg: number;
  readonly frameIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly u0: number;
  readonly v0: number;
  readonly u1: number;
  readonly v1: number;
}

export interface GameSpriteSheetLayout {
  readonly cols: number;
  readonly rows: number;
  readonly frameResolution: number;
  readonly paddingPx: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly frames: readonly GameSpriteFrameRect[];
}

export interface GameSpriteManifest {
  readonly schemaVersion: 1;
  readonly generator: 'flora-gen-game-sprites';
  readonly assetName: string;
  readonly styleId: GameSpriteStyleId;
  readonly styleLabel: string;
  readonly pitchDeg: number;
  readonly baseYawDeg: number;
  readonly projection: 'orthographic' | 'telephoto';
  readonly tileRatio: string;
  readonly directions: number;
  readonly animFrames: number;
  readonly frameResolution: number;
  readonly paddingPx: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly pivot: readonly [number, number];
  readonly pixelArtMode: boolean;
  readonly includeNormalMap: boolean;
  readonly worldDimensions: readonly [number, number, number];
  readonly frames: readonly GameSpriteFrameRect[];
}

const COMPASS_LABELS_4 = ['S', 'O', 'N', 'L'] as const;
const COMPASS_LABELS_8 = ['S', 'SO', 'O', 'NO', 'N', 'NE', 'L', 'SE'] as const;

export function getGameSpriteDirectionLabel(index: number, total: number): string {
  if (total <= 1) return 'Frente';
  if (total === 2) return index === 0 ? 'Frente' : 'Direita';
  if (total === 4) return COMPASS_LABELS_4[index % 4]!;
  if (total === 8) return COMPASS_LABELS_8[index % 8]!;
  return `${Math.round((index / total) * 360)}°`;
}

export function computeGameSpriteDirectionAngles(directions: number, baseYawDeg: number): number[] {
  const safeDirs = Math.max(1, Math.round(directions));
  const out: number[] = [];
  if (safeDirs === 2) {
    out.push(baseYawDeg, baseYawDeg + 90);
    return out;
  }
  const step = 360 / safeDirs;
  for (let i = 0; i < safeDirs; i++) {
    out.push((baseYawDeg + i * step) % 360);
  }
  return out;
}

/**
 * Seamless periodic wind sway phase in radians for looping sprite animations (frame 0..animFrames-1).
 */
export function computeGameSpriteWindPhase(
  frameIndex: number,
  animFrames: number,
  windStrength: number,
): { swayXRad: number; swayZRad: number; gustPulse: number } {
  if (animFrames <= 1 || windStrength <= 0.001) {
    return { swayXRad: 0, swayZRad: 0, gustPulse: 0 };
  }
  const phase = (frameIndex / animFrames) * Math.PI * 2;
  const amp = Math.max(0, Math.min(1, windStrength)) * 0.095;
  const swayZRad = Math.sin(phase) * amp + Math.sin(phase * 2) * amp * 0.24;
  const swayXRad = Math.cos(phase) * amp * 0.45;
  const gustPulse = Math.sin(phase) * 0.5 + 0.5;
  return { swayXRad, swayZRad, gustPulse };
}

/**
 * Computes exact spritesheet coordinates: columns = animation frames, rows = directions.
 */
export function computeGameSpriteSheetLayout(
  directions: number,
  animFrames: number,
  frameResolution: number,
  paddingPx: number,
  baseYawDeg = 0,
): GameSpriteSheetLayout {
  const rows = Math.max(1, Math.round(directions));
  const cols = Math.max(1, Math.round(animFrames));
  const res = Math.max(16, Math.round(frameResolution));
  const pad = Math.max(0, Math.round(paddingPx));
  const cellW = res + pad * 2;
  const cellH = res + pad * 2;
  const sheetWidth = cols * cellW;
  const sheetHeight = rows * cellH;
  const angles = computeGameSpriteDirectionAngles(rows, baseYawDeg);

  const frames: GameSpriteFrameRect[] = [];
  for (let r = 0; r < rows; r++) {
    const yawDeg = angles[r]!;
    const directionLabel = getGameSpriteDirectionLabel(r, rows);
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + pad;
      const y = r * cellH + pad;
      frames.push({
        directionIndex: r,
        directionLabel,
        yawDeg,
        frameIndex: c,
        x,
        y,
        width: res,
        height: res,
        u0: x / sheetWidth,
        v0: y / sheetHeight,
        u1: (x + res) / sheetWidth,
        v1: (y + res) / sheetHeight,
      });
    }
  }

  return {
    cols,
    rows,
    frameResolution: res,
    paddingPx: pad,
    sheetWidth,
    sheetHeight,
    frames,
  };
}

const BAYER_4X4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
] as const;

export interface GameSpriteFrameProcessOptions {
  readonly pixelArtMode: boolean;
  readonly colorLevels: number;
  readonly outlinePixels: number;
  readonly ditherStrength: number;
  readonly castGroundShadow: boolean;
  readonly shadowOpacity: number;
  readonly pivotY: number;
  readonly pitchDeg: number;
  readonly alphaCutoff?: number;
}

/**
 * Pure RGBA post-processor for a single game sprite frame:
 * - Crisp alpha cutoff in Pixel Art mode
 * - Optional Bayer 4x4 ordered dithering + retro palette quantization
 * - Optional 1–2 px dark silhouette outline
 * - Optional soft elliptical ground shadow anchored under the sprite's foot pivot
 */
export function processGameSpriteFrameRgba(
  rgba: Uint8ClampedArray,
  size: number,
  options: GameSpriteFrameProcessOptions,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const cutoff = Math.round((options.alphaCutoff ?? 0.28) * 255);
  const levels = Math.max(4, Math.min(32, Math.round(options.colorLevels)));
  const step = 255 / (levels - 1);
  const ditherAmt = options.pixelArtMode ? Math.max(0, Math.min(1, options.ditherStrength)) : 0;

  let minOpaqueX = size;
  let maxOpaqueX = -1;
  let maxOpaqueY = -1;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const a = out[idx + 3] ?? 0;
      if (a < cutoff) {
        out[idx] = 0;
        out[idx + 1] = 0;
        out[idx + 2] = 0;
        out[idx + 3] = 0;
        continue;
      }

      if (x < minOpaqueX) minOpaqueX = x;
      if (x > maxOpaqueX) maxOpaqueX = x;
      if (y > maxOpaqueY) maxOpaqueY = y;

      let r = out[idx] ?? 0;
      let g = out[idx + 1] ?? 0;
      let b = out[idx + 2] ?? 0;

      if (options.pixelArtMode) {
        const bayer = ((BAYER_4X4[(y & 3) * 4 + (x & 3)]! / 16) - 0.5) * step * 0.85 * ditherAmt;
        r = Math.max(0, Math.min(255, Math.round((r + bayer) / step) * step));
        g = Math.max(0, Math.min(255, Math.round((g + bayer) / step) * step));
        b = Math.max(0, Math.min(255, Math.round((b + bayer) / step) * step));
        out[idx + 3] = 255;
      }

      out[idx] = r;
      out[idx + 1] = g;
      out[idx + 2] = b;
    }
  }

  // Optional 1–2 px dark silhouette outline
  const outlineRadius = Math.max(0, Math.min(2, Math.round(options.outlinePixels)));
  if (outlineRadius > 0) {
    const srcAlpha = new Uint8Array(size * size);
    for (let p = 0; p < size * size; p++) {
      srcAlpha[p] = out[p * 4 + 3]!;
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (srcAlpha[y * size + x]! >= 128) continue;
        let nearOpaque = false;
        let avgR = 0;
        let avgG = 0;
        let avgB = 0;
        let hits = 0;
        for (let dy = -outlineRadius; dy <= outlineRadius; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= size) continue;
          for (let dx = -outlineRadius; dx <= outlineRadius; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (Math.abs(dx) + Math.abs(dy) > outlineRadius + (outlineRadius === 2 ? 1 : 0)) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= size) continue;
            if (srcAlpha[ny * size + nx]! >= 128) {
              nearOpaque = true;
              const nIdx = (ny * size + nx) * 4;
              avgR += out[nIdx]!;
              avgG += out[nIdx + 1]!;
              avgB += out[nIdx + 2]!;
              hits += 1;
            }
          }
        }
        if (nearOpaque && hits > 0) {
          const idx = (y * size + x) * 4;
          out[idx] = Math.round((avgR / hits) * 0.22);
          out[idx + 1] = Math.round((avgG / hits) * 0.22);
          out[idx + 2] = Math.round((avgB / hits) * 0.24);
          out[idx + 3] = 255;
        }
      }
    }
  }

  // Optional soft ground shadow underneath opaque pixels, anchored directly to trunk/stem base
  if (options.castGroundShadow && options.shadowOpacity > 0.01 && maxOpaqueX >= minOpaqueX && maxOpaqueY > 0) {
    // Center shadow horizontally on the bottom 14% of the sprite (trunk/stem base), falling back to full bounds
    const baseBandTop = Math.max(0, maxOpaqueY - Math.max(3, Math.round(size * 0.14)));
    let baseMinX = size;
    let baseMaxX = -1;
    for (let y = baseBandTop; y <= maxOpaqueY; y++) {
      for (let x = minOpaqueX; x <= maxOpaqueX; x++) {
        if ((out[(y * size + x) * 4 + 3] ?? 0) >= 128) {
          if (x < baseMinX) baseMinX = x;
          if (x > baseMaxX) baseMaxX = x;
        }
      }
    }
    const cx = baseMaxX >= baseMinX ? (baseMinX + baseMaxX) * 0.5 : (minOpaqueX + maxOpaqueX) * 0.5;
    const footY = Math.min(size - 2, maxOpaqueY);
    const canopySpan = maxOpaqueX - minOpaqueX;
    const rx = Math.max(4, canopySpan * 0.36);
    const pitchFactor = Math.max(0.2, Math.sin((Math.max(10, Math.min(89, options.pitchDeg)) * Math.PI) / 180));
    const ry = Math.max(2, rx * pitchFactor * 0.58);
    const baseShadowAlpha = Math.max(0, Math.min(0.65, options.shadowOpacity));

    for (let y = Math.max(0, Math.floor(footY - ry - 1)); y <= Math.min(size - 1, Math.ceil(footY + ry + 1)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx - 1)); x <= Math.min(size - 1, Math.ceil(cx + rx + 1)); x++) {
        const idx = (y * size + x) * 4;
        if (out[idx + 3]! >= 128) continue;
        const dist = Math.hypot((x - cx) / rx, (y - footY) / ry);
        if (dist <= 1.0) {
          const falloff = options.pixelArtMode ? (dist < 0.86 ? 1 : 0.55) : Math.pow(1 - dist, 0.7);
          const a = Math.round(baseShadowAlpha * falloff * 255);
          if (a > out[idx + 3]!) {
            out[idx] = 14;
            out[idx + 1] = 22;
            out[idx + 2] = 32;
            out[idx + 3] = a;
          }
        }
      }
    }
  }

  return out;
}

export function buildGameSpriteManifest(
  assetName: string,
  config: GameSpriteConfig,
  worldDimensions: readonly [number, number, number],
): GameSpriteManifest {
  const style = getGameSpriteStyleSpec(config.styleId);
  const layout = computeGameSpriteSheetLayout(
    config.directions,
    config.animFrames,
    config.frameResolution,
    config.paddingPx,
    style.baseYawDeg,
  );

  return {
    schemaVersion: 1,
    generator: 'flora-gen-game-sprites',
    assetName,
    styleId: style.id,
    styleLabel: style.label,
    pitchDeg: style.pitchDeg,
    baseYawDeg: style.baseYawDeg,
    projection: style.projection,
    tileRatio: style.tileRatio,
    directions: config.directions,
    animFrames: config.animFrames,
    frameResolution: config.frameResolution,
    paddingPx: config.paddingPx,
    sheetWidth: layout.sheetWidth,
    sheetHeight: layout.sheetHeight,
    pivot: [0.5, Number(config.pivotY.toFixed(3))],
    pixelArtMode: config.pixelArtMode,
    includeNormalMap: config.includeNormalMap,
    worldDimensions: [
      Number(worldDimensions[0].toFixed(3)),
      Number(worldDimensions[1].toFixed(3)),
      Number(worldDimensions[2].toFixed(3)),
    ],
    frames: layout.frames,
  };
}
