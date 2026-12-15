/**
 * Pure Node.js headless 2.5D generation engine for Flora Gen.
 * Renders any of the 150+ botanical species into game-ready 2.5D sprites & atlases
 * without requiring a browser or WebGL context:
 * - `game-sprites`: 10 game camera styles, multi-direction, looping wind animation, Pixel Art + Normal Map 2D
 * - `sprite-stack`: Horizontal orthographic cross-section strips/grids (danielwh2/sprite-stacking style)
 * - `impostor`: Multiview octahedral (hemi/full) or turntable 2.5D 3-channel atlases (Albedo + Normal + Depth)
 */

import type * as THREE from 'three';
import {
  buildImpostorFrameLayout,
  buildImpostorManifest,
  type ImpostorAtlasManifest,
} from '../core/impostor/octahedral-math';
import {
  buildGameSpriteManifest,
  computeGameSpriteSheetLayout,
  computeGameSpriteWindPhase,
  processGameSpriteFrameRgba,
  type GameSpriteManifest,
} from '../core/sprites/game-sprite-math';
import {
  buildSpriteStackManifest,
  computeSpriteStackSheetLayout,
  computeSpriteStackSlabs,
  processSpriteStackSliceRgba,
  type SpriteStackManifest,
} from '../core/spritestack/sprite-stack-math';
import {
  buildGameSpriteIntegrationReadme,
  buildGameSpriteStandaloneHtml,
} from '../export/game-sprite-export';
import { buildImpostorIntegrationReadme } from '../export/impostor-export';
import {
  buildSpriteStackIntegrationReadme,
  buildSpriteStackStandaloneHtml,
} from '../export/sprite-stack-export';
import { createZipArchive, type ZipEntry } from '../export/zip';
import { createNaturePropAsset } from '../generators/props/nature-prop-mesh';
import { generateAquaticAsset } from '../generators/vegetation/aquatic-asset';
import {
  generateDeciduousTree,
  type VegetationTextureFactory,
  type VegetationTextureKind,
} from '../generators/vegetation/deciduous-tree';
import { generateShrubAsset } from '../generators/vegetation/shrub-asset';
import { isRecord } from '../model/assets/contract';
import {
  GAME_SPRITE_STYLE_CATALOG,
  clampGameSpriteConfig,
  getGameSpriteStyleSpec,
  type GameSpriteConfig,
} from '../model/assets/game-sprites';
import {
  IMPOSTOR_PRESET_CATALOG,
  impostorProjectionModes,
  type ImpostorBakeConfig,
  type ImpostorProjectionMode,
} from '../model/assets/impostor';
import {
  SPRITE_STACK_PRESET_CATALOG,
  clampSpriteStackConfig,
  type SpriteStackConfig,
} from '../model/assets/spritestack';
import { createNaturePropTextureBundle } from '../rendering/props/prop-pbr';
import { createTreePbrBundle } from '../rendering/vegetation/botanical-textures-v4';
import { createPbrTexturePack } from '../rendering/vegetation/material-overrides';
import type { FloraApiCategory } from './flora-catalog';
import {
  parseGenerate3dRequest,
  sanitizeFilenameBase,
  type AnyFloraRecipe,
} from './flora-engine';
import {
  applyAlphaBleedRgba,
  blitRgbaRegion,
  prepareSceneForHeadlessRaster,
  rasterizePreparedScene,
} from './headless-rasterizer';
import { encodeRgbaToPng } from './png-encoder';

export const FLORA_25D_MODES = ['game-sprites', 'sprite-stack', 'impostor'] as const;
export type Flora25dMode = typeof FLORA_25D_MODES[number];

export const FLORA_25D_OUTPUT_FORMATS = ['zip', 'png', 'manifest'] as const;
export type Flora25dOutputFormat = typeof FLORA_25D_OUTPUT_FORMATS[number];

const MAX_SHEET_PIXELS = 2048 * 2048;
const MAX_GAME_SPRITE_CELLS = 48;
const MAX_IMPOSTOR_CELLS = 64;

export type Any25dManifest = GameSpriteManifest | SpriteStackManifest | ImpostorAtlasManifest;

export interface Generated25dAssetOutput {
  readonly mode: Flora25dMode;
  readonly category: FloraApiCategory;
  readonly species: string;
  readonly seed: string;
  readonly outputFormat: Flora25dOutputFormat;
  readonly filename: string;
  readonly mimeType: string;
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly frameCount: number;
  readonly generationTimeMs: number;
  readonly manifest: Any25dManifest;
}

interface TexturedBotanicalScene {
  readonly group: THREE.Group;
  dispose(): void;
}

/**
 * Builds any Flora Gen botanical species in Node.js with its real procedural PBR
 * `DataTexture` maps attached so foliage cutouts, bark grain, and flower colors
 * render faithfully in headless 2.5D baking.
 */
function buildTexturedBotanicalScene(recipe: AnyFloraRecipe): TexturedBotanicalScene {
  if (recipe.generatorId === 'deciduous-tree') {
    const bundle = createTreePbrBundle(recipe, 256);
    const barkPack = createPbrTexturePack('bark', bundle.bark, true);
    const foliagePack = createPbrTexturePack('foliage', bundle.foliage, false);
    const flowerPack = createPbrTexturePack('flowers', bundle.flowers, false);
    const factory: VegetationTextureFactory = (kind: VegetationTextureKind) => {
      switch (kind) {
        case 'bark': return barkPack.textures.albedo;
        case 'normal': return barkPack.textures.normal;
        case 'roughness': return barkPack.textures.roughness;
        case 'barkAo': return barkPack.textures.ao;
        case 'foliage': return foliagePack.textures.albedo;
        case 'foliageNormal': return foliagePack.textures.normal;
        case 'foliageRoughness': return foliagePack.textures.roughness;
        case 'foliageAo': return foliagePack.textures.ao;
        case 'flowers': return flowerPack.textures.albedo;
        case 'flowerNormal': return flowerPack.textures.normal;
        case 'flowerRoughness': return flowerPack.textures.roughness;
        case 'flowerAo': return flowerPack.textures.ao;
      }
    };
    const built = generateDeciduousTree(recipe, factory);
    built.setWind(0, 0, 0);
    return {
      group: built.group,
      dispose() {
        built.dispose();
        barkPack.dispose();
        foliagePack.dispose();
        flowerPack.dispose();
      },
    };
  }

  if (recipe.generatorId === 'shrub') {
    const built = generateShrubAsset(recipe);
    built.setWind(0, 0, 0);
    return {
      group: built.group,
      dispose: () => built.dispose(),
    };
  }

  if (recipe.generatorId === 'aquatic') {
    const built = generateAquaticAsset(recipe);
    return {
      group: built.group,
      dispose: () => built.dispose(),
    };
  }

  const texBundle = createNaturePropTextureBundle(recipe, ['surface', 'foliage', 'petals', 'soil'], 512);
  const built = createNaturePropAsset(recipe, slot => texBundle.getTextureSet(slot));
  return {
    group: built.group,
    dispose() {
      built.dispose();
      texBundle.dispose();
    },
  };
}

export function list25dPresetsAndStyles() {
  return {
    modes: FLORA_25D_MODES,
    outputFormats: FLORA_25D_OUTPUT_FORMATS,
    gameSpriteStyles: GAME_SPRITE_STYLE_CATALOG.map(s => ({
      id: s.id,
      label: s.label,
      badge: s.badge,
      pitchDeg: s.pitchDeg,
      baseYawDeg: s.baseYawDeg,
      projection: s.projection,
      tileRatio: s.tileRatio,
      description: s.description,
      gamesExample: s.gamesExample,
    })),
    spriteStackPresets: SPRITE_STACK_PRESET_CATALOG.map(p => ({
      id: p.id,
      label: p.label,
      badge: p.badge,
      description: p.description,
      config: p.config,
    })),
    impostorPresets: IMPOSTOR_PRESET_CATALOG.map(p => ({
      id: p.id,
      label: p.label,
      subtitle: p.subtitle,
      targetUse: p.targetUse,
      config: {
        mode: p.config.mode,
        gridCols: p.config.gridCols,
        gridRows: p.config.gridRows,
        frameResolution: p.config.frameResolution,
        elevationDeg: p.config.elevationDeg,
        pixelArtMode: p.config.pixelArtMode,
        outlinePixels: p.config.outlinePixels,
      },
    })),
  };
}

function is25dMode(value: unknown): value is Flora25dMode {
  return typeof value === 'string' && (FLORA_25D_MODES as readonly string[]).includes(value);
}

function is25dOutputFormat(value: unknown): value is Flora25dOutputFormat {
  return typeof value === 'string' && (FLORA_25D_OUTPUT_FORMATS as readonly string[]).includes(value);
}

function clampImpostorInputConfig(raw: Record<string, unknown>): ImpostorBakeConfig {
  const presetId = typeof raw.preset === 'string' ? raw.preset.trim() : '';
  const presetSpec = IMPOSTOR_PRESET_CATALOG.find(p => p.id === presetId) ?? IMPOSTOR_PRESET_CATALOG[1]!;
  const base = presetSpec.config;

  const projRaw = raw.projectionMode ?? raw.impostorMode ?? base.mode;
  const mode: ImpostorProjectionMode =
    typeof projRaw === 'string' && (impostorProjectionModes as readonly string[]).includes(projRaw)
      ? (projRaw as ImpostorProjectionMode)
      : base.mode;

  const clampInt = (v: unknown, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, Math.round(typeof v === 'number' && Number.isFinite(v) ? v : fb)));
  const clampNum = (v: unknown, fb: number, min: number, max: number) =>
    Math.max(min, Math.min(max, typeof v === 'number' && Number.isFinite(v) ? v : fb));

  const gridCols = clampInt(raw.gridCols, Math.min(base.gridCols, 6), 1, 8);
  const gridRows = clampInt(raw.gridRows, Math.min(base.gridRows, 6), 1, 8);
  const frameResolution = clampInt(raw.frameResolution, Math.min(base.frameResolution, 128), 32, 256);

  return {
    ...base,
    mode,
    gridCols,
    gridRows,
    frameResolution,
    elevationDeg: clampNum(raw.elevationDeg, base.elevationDeg, 0, 85),
    litAlbedo: typeof raw.litAlbedo === 'boolean' ? raw.litAlbedo : true,
    pixelArtMode: typeof raw.pixelArtMode === 'boolean' ? raw.pixelArtMode : base.pixelArtMode,
    outlinePixels: clampInt(raw.outlinePixels, base.outlinePixels, 0, 2),
    bleedIterations: clampInt(raw.bleedIterations, 4, 0, 10),
  };
}

function parseGameSpriteInputConfig(raw: Record<string, unknown>): GameSpriteConfig {
  const partial: Partial<GameSpriteConfig> = {
    ...(typeof raw.styleId === 'string' ? { styleId: raw.styleId as GameSpriteConfig['styleId'] } : {}),
    ...(typeof raw.directions === 'number' ? { directions: raw.directions as GameSpriteConfig['directions'] } : {}),
    ...(typeof raw.animFrames === 'number' ? { animFrames: raw.animFrames as GameSpriteConfig['animFrames'] } : {}),
    ...(typeof raw.windStrength === 'number' ? { windStrength: raw.windStrength } : {}),
    ...(typeof raw.frameResolution === 'number' ? { frameResolution: raw.frameResolution } : {}),
    ...(typeof raw.pixelArtMode === 'boolean' ? { pixelArtMode: raw.pixelArtMode } : {}),
    ...(typeof raw.colorLevels === 'number' ? { colorLevels: raw.colorLevels } : {}),
    ...(typeof raw.outlinePixels === 'number' ? { outlinePixels: raw.outlinePixels } : {}),
    ...(typeof raw.ditherStrength === 'number' ? { ditherStrength: raw.ditherStrength } : {}),
    ...(typeof raw.castGroundShadow === 'boolean' ? { castGroundShadow: raw.castGroundShadow } : {}),
    ...(typeof raw.shadowOpacity === 'number' ? { shadowOpacity: raw.shadowOpacity } : {}),
    ...(typeof raw.includeNormalMap === 'boolean' ? { includeNormalMap: raw.includeNormalMap } : {}),
    ...(typeof raw.paddingPx === 'number' ? { paddingPx: raw.paddingPx } : {}),
    ...(typeof raw.pivotY === 'number' ? { pivotY: raw.pivotY } : {}),
  };
  return clampGameSpriteConfig(partial);
}

function parseSpriteStackInputConfig(raw: Record<string, unknown>): SpriteStackConfig {
  const presetId = typeof raw.preset === 'string' ? raw.preset.trim() : '';
  const presetSpec = SPRITE_STACK_PRESET_CATALOG.find(p => p.id === presetId);
  const base = presetSpec ? presetSpec.config : {};
  const merged: Partial<SpriteStackConfig> = {
    ...base,
    ...(typeof raw.sliceCount === 'number' ? { sliceCount: raw.sliceCount } : {}),
    ...(typeof raw.sliceResolution === 'number' ? { sliceResolution: raw.sliceResolution } : {}),
    ...(typeof raw.sheetLayout === 'string' ? { sheetLayout: raw.sheetLayout as SpriteStackConfig['sheetLayout'] } : {}),
    ...(typeof raw.sliceOverlap === 'number' ? { sliceOverlap: raw.sliceOverlap } : {}),
    ...(typeof raw.pixelArtMode === 'boolean' ? { pixelArtMode: raw.pixelArtMode } : {}),
    ...(typeof raw.colorLevels === 'number' ? { colorLevels: raw.colorLevels } : {}),
    ...(typeof raw.outlinePixels === 'number' ? { outlinePixels: raw.outlinePixels } : {}),
    ...(typeof raw.heightShading === 'number' ? { heightShading: raw.heightShading } : {}),
    ...(typeof raw.layerSpacingPx === 'number' ? { layerSpacingPx: raw.layerSpacingPx } : {}),
    ...(typeof raw.pitchDeg === 'number' ? { pitchDeg: raw.pitchDeg } : {}),
    ...(typeof raw.dropShadow === 'boolean' ? { dropShadow: raw.dropShadow } : {}),
  };
  return clampSpriteStackConfig(merged);
}

/**
 * Generates a complete headless 2.5D spritesheet, sprite stack, or multiview impostor atlas
 * for any botanical species in Flora Gen.
 */
export async function generateFlora25dAsset(rawInput: unknown): Promise<Generated25dAssetOutput> {
  const startMs = performance.now();
  if (!isRecord(rawInput)) {
    throw new Error('Corpo da requisição 2.5D deve ser um objeto JSON.');
  }

  const modeRaw = rawInput.mode ?? 'game-sprites';
  if (!is25dMode(modeRaw)) {
    throw new Error(`Modo 2.5D inválido: "${String(modeRaw)}". Use: ${FLORA_25D_MODES.join(', ')}.`);
  }

  const outputFormatRaw = rawInput.outputFormat ?? 'zip';
  if (!is25dOutputFormat(outputFormatRaw)) {
    throw new Error(
      `Formato de saída 2.5D inválido: "${String(outputFormatRaw)}". Use: ${FLORA_25D_OUTPUT_FORMATS.join(', ')}.`,
    );
  }

  // Default to LOD 1 for fast, sharp 2.5D baking unless caller explicitly sets lod
  const normalized3dReq = parseGenerate3dRequest({
    ...rawInput,
    lod: rawInput.lod !== undefined ? rawInput.lod : 1,
    format: 'manifest',
  });

  const filenameBase = sanitizeFilenameBase(
    rawInput.filename,
    sanitizeFilenameBase(`flora-25d-${normalized3dReq.species}-${modeRaw}`, 'flora-gen-25d'),
  );

  const built = buildTexturedBotanicalScene(normalized3dReq.recipe);
  const encoder = new TextEncoder();

  try {
    const prepared = prepareSceneForHeadlessRaster(built.group);

    if (modeRaw === 'game-sprites') {
      const cfg = parseGameSpriteInputConfig(rawInput);
      const style = getGameSpriteStyleSpec(cfg.styleId);
      const layout = computeGameSpriteSheetLayout(
        cfg.directions,
        cfg.animFrames,
        cfg.frameResolution,
        cfg.paddingPx,
        style.baseYawDeg,
      );

      if (layout.frames.length > MAX_GAME_SPRITE_CELLS) {
        throw new Error(
          `Grade de Game Sprites excede o limite de ${MAX_GAME_SPRITE_CELLS} quadros (${cfg.directions}×${cfg.animFrames}). Reduza directions ou animFrames.`,
        );
      }
      if (layout.sheetWidth * layout.sheetHeight > MAX_SHEET_PIXELS) {
        throw new Error(
          `Spritesheet ${layout.sheetWidth}×${layout.sheetHeight} excede o limite de 2048×2048 px. Reduza frameResolution ou a grade.`,
        );
      }

      const manifest = buildGameSpriteManifest(filenameBase, cfg, prepared.size);
      if (outputFormatRaw === 'manifest') {
        const bytes = encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`);
        return {
          mode: modeRaw,
          category: normalized3dReq.category,
          species: normalized3dReq.species,
          seed: normalized3dReq.seed,
          outputFormat: 'manifest',
          filename: `${filenameBase}-${cfg.styleId}-manifest.json`,
          mimeType: 'application/json; charset=utf-8',
          bytes,
          byteLength: bytes.byteLength,
          sheetWidth: layout.sheetWidth,
          sheetHeight: layout.sheetHeight,
          frameCount: layout.frames.length,
          generationTimeMs: Math.round(performance.now() - startMs),
          manifest,
        };
      }

      const sheetAlbedo = new Uint8ClampedArray(layout.sheetWidth * layout.sheetHeight * 4);
      const sheetNormal = cfg.includeNormalMap
        ? new Uint8ClampedArray(layout.sheetWidth * layout.sheetHeight * 4)
        : null;

      const pitchRad = (style.pitchDeg * Math.PI) / 180;
      const cosP = Math.cos(pitchRad);
      const sinP = Math.sin(pitchRad);
      const frameHalfExtent = Math.max(prepared.boundingSphereRadius * 1.18, Math.max(prepared.size[0], prepared.size[1], prepared.size[2]) * 0.62);

      for (const frame of layout.frames) {
        const yawRad = (frame.yawDeg * Math.PI) / 180;
        const viewDir: [number, number, number] = [
          Math.sin(yawRad) * cosP,
          sinP,
          Math.cos(yawRad) * cosP,
        ];
        const wind = computeGameSpriteWindPhase(frame.frameIndex, cfg.animFrames, cfg.windStrength);
        const rendered = rasterizePreparedScene(prepared, {
          width: cfg.frameResolution,
          height: cfg.frameResolution,
          viewDirection: viewDir,
          target: prepared.center,
          orthoHalfExtent: frameHalfExtent,
          projection: style.projection,
          fovDeg: style.fovDeg,
          windSway: wind,
          litAlbedo: true,
          renderNormals: cfg.includeNormalMap,
        });

        const processed = processGameSpriteFrameRgba(rendered.albedo, cfg.frameResolution, {
          pixelArtMode: cfg.pixelArtMode,
          colorLevels: cfg.colorLevels,
          outlinePixels: cfg.outlinePixels,
          ditherStrength: cfg.ditherStrength,
          castGroundShadow: cfg.castGroundShadow,
          shadowOpacity: cfg.shadowOpacity,
          pivotY: cfg.pivotY,
          pitchDeg: style.pitchDeg,
        });

        blitRgbaRegion(
          sheetAlbedo,
          layout.sheetWidth,
          processed,
          cfg.frameResolution,
          cfg.frameResolution,
          frame.x,
          frame.y,
        );

        if (sheetNormal && rendered.normal) {
          blitRgbaRegion(
            sheetNormal,
            layout.sheetWidth,
            rendered.normal,
            cfg.frameResolution,
            cfg.frameResolution,
            frame.x,
            frame.y,
          );
        }
      }

      const albedoPng = encodeRgbaToPng(sheetAlbedo, layout.sheetWidth, layout.sheetHeight);
      if (outputFormatRaw === 'png') {
        return {
          mode: modeRaw,
          category: normalized3dReq.category,
          species: normalized3dReq.species,
          seed: normalized3dReq.seed,
          outputFormat: 'png',
          filename: `${filenameBase}-${cfg.styleId}-spritesheet.png`,
          mimeType: 'image/png',
          bytes: albedoPng,
          byteLength: albedoPng.byteLength,
          sheetWidth: layout.sheetWidth,
          sheetHeight: layout.sheetHeight,
          frameCount: layout.frames.length,
          generationTimeMs: Math.round(performance.now() - startMs),
          manifest,
        };
      }

      const dataUrl = `data:image/png;base64,${Buffer.from(albedoPng).toString('base64')}`;
      const entries: ZipEntry[] = [
        { name: `${filenameBase}-${cfg.styleId}-spritesheet.png`, data: albedoPng },
        {
          name: `${filenameBase}-${cfg.styleId}-manifest.json`,
          data: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
        },
        {
          name: `${filenameBase}-${cfg.styleId}-preview.html`,
          data: encoder.encode(buildGameSpriteStandaloneHtml(manifest, dataUrl)),
        },
        {
          name: 'README-GAME-SPRITES.md',
          data: encoder.encode(buildGameSpriteIntegrationReadme(manifest)),
        },
      ];
      if (sheetNormal) {
        const normalPng = encodeRgbaToPng(sheetNormal, layout.sheetWidth, layout.sheetHeight);
        entries.push({ name: `${filenameBase}-${cfg.styleId}-normal.png`, data: normalPng });
      }
      const zipBytes = createZipArchive(entries);
      return {
        mode: modeRaw,
        category: normalized3dReq.category,
        species: normalized3dReq.species,
        seed: normalized3dReq.seed,
        outputFormat: 'zip',
        filename: `${filenameBase}-${cfg.styleId}-sprites.zip`,
        mimeType: 'application/zip',
        bytes: zipBytes,
        byteLength: zipBytes.byteLength,
        sheetWidth: layout.sheetWidth,
        sheetHeight: layout.sheetHeight,
        frameCount: layout.frames.length,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
      };
    }

    if (modeRaw === 'sprite-stack') {
      const cfg = parseSpriteStackInputConfig(rawInput);
      const layout = computeSpriteStackSheetLayout(cfg.sliceCount, cfg.sliceResolution, cfg.sheetLayout);
      if (layout.sheetWidth * layout.sheetHeight > MAX_SHEET_PIXELS) {
        throw new Error(
          `Spritesheet Sprite Stack ${layout.sheetWidth}×${layout.sheetHeight} excede o limite de 2048×2048 px. Reduza sliceCount ou sliceResolution.`,
        );
      }

      const footprintRadius = Math.max(prepared.size[0], prepared.size[2]) * 0.56;
      const manifest = buildSpriteStackManifest(filenameBase, cfg, prepared.size, footprintRadius * 2);

      if (outputFormatRaw === 'manifest') {
        const bytes = encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`);
        return {
          mode: modeRaw,
          category: normalized3dReq.category,
          species: normalized3dReq.species,
          seed: normalized3dReq.seed,
          outputFormat: 'manifest',
          filename: `${filenameBase}-spritestack.manifest.json`,
          mimeType: 'application/json; charset=utf-8',
          bytes,
          byteLength: bytes.byteLength,
          sheetWidth: layout.sheetWidth,
          sheetHeight: layout.sheetHeight,
          frameCount: layout.sliceCount,
          generationTimeMs: Math.round(performance.now() - startMs),
          manifest,
        };
      }

      const slabs = computeSpriteStackSlabs(
        prepared.boundsMin[1],
        prepared.boundsMax[1],
        cfg.sliceCount,
        cfg.sliceOverlap,
      );
      const sheetRgba = new Uint8ClampedArray(layout.sheetWidth * layout.sheetHeight * 4);

      for (let i = 0; i < slabs.length; i++) {
        const slab = slabs[i]!;
        const rect = layout.slices[i]!;
        const rendered = rasterizePreparedScene(prepared, {
          width: cfg.sliceResolution,
          height: cfg.sliceResolution,
          viewDirection: [0, 1, 0],
          target: [prepared.center[0], slab.yCenter, prepared.center[2]],
          orthoHalfExtent: Math.max(0.15, footprintRadius),
          clipYRange: [slab.yBottom, slab.yTop],
          litAlbedo: true,
          forceDoubleSide: true,
        });

        const processed = processSpriteStackSliceRgba(rendered.albedo, cfg.sliceResolution, {
          normalizedHeight: slab.normalizedHeight,
          pixelArtMode: cfg.pixelArtMode,
          colorLevels: cfg.colorLevels,
          outlinePixels: cfg.outlinePixels,
          heightShading: cfg.heightShading,
        });

        blitRgbaRegion(
          sheetRgba,
          layout.sheetWidth,
          processed,
          cfg.sliceResolution,
          cfg.sliceResolution,
          rect.x,
          rect.y,
        );
      }

      const sheetPng = encodeRgbaToPng(sheetRgba, layout.sheetWidth, layout.sheetHeight);
      if (outputFormatRaw === 'png') {
        return {
          mode: modeRaw,
          category: normalized3dReq.category,
          species: normalized3dReq.species,
          seed: normalized3dReq.seed,
          outputFormat: 'png',
          filename: `${filenameBase}-spritestack.png`,
          mimeType: 'image/png',
          bytes: sheetPng,
          byteLength: sheetPng.byteLength,
          sheetWidth: layout.sheetWidth,
          sheetHeight: layout.sheetHeight,
          frameCount: layout.sliceCount,
          generationTimeMs: Math.round(performance.now() - startMs),
          manifest,
        };
      }

      const dataUrl = `data:image/png;base64,${Buffer.from(sheetPng).toString('base64')}`;
      const zipBytes = createZipArchive([
        { name: `${filenameBase}-spritestack.png`, data: sheetPng },
        {
          name: `${filenameBase}-spritestack.manifest.json`,
          data: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
        },
        {
          name: 'preview-spritestack.html',
          data: encoder.encode(buildSpriteStackStandaloneHtml(manifest, dataUrl)),
        },
        {
          name: 'README-SPRITE-STACKING.md',
          data: encoder.encode(buildSpriteStackIntegrationReadme(manifest)),
        },
      ]);
      return {
        mode: modeRaw,
        category: normalized3dReq.category,
        species: normalized3dReq.species,
        seed: normalized3dReq.seed,
        outputFormat: 'zip',
        filename: `${filenameBase}-spritestack.zip`,
        mimeType: 'application/zip',
        bytes: zipBytes,
        byteLength: zipBytes.byteLength,
        sheetWidth: layout.sheetWidth,
        sheetHeight: layout.sheetHeight,
        frameCount: layout.sliceCount,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
      };
    }

    // Mode: 'impostor' (3-channel Albedo + Normal + Depth atlas)
    const cfg = clampImpostorInputConfig(rawInput);
    const frames = buildImpostorFrameLayout(cfg);
    if (frames.length > MAX_IMPOSTOR_CELLS) {
      throw new Error(`Grade Impostor excede ${MAX_IMPOSTOR_CELLS} vistas.`);
    }
    const atlasW = cfg.gridCols * cfg.frameResolution;
    const atlasH = cfg.gridRows * cfg.frameResolution;
    if (atlasW * atlasH > MAX_SHEET_PIXELS) {
      throw new Error(
        `Atlas Impostor ${atlasW}×${atlasH} excede o limite de 2048×2048 px. Reduza gridCols/gridRows ou frameResolution.`,
      );
    }

    const manifest = buildImpostorManifest({
      assetName: filenameBase,
      config: cfg,
      boundingSphereRadius: prepared.boundingSphereRadius,
      worldCenterY: prepared.center[1],
      worldDimensions: prepared.size,
    });

    if (outputFormatRaw === 'manifest') {
      const bytes = encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`);
      return {
        mode: modeRaw,
        category: normalized3dReq.category,
        species: normalized3dReq.species,
        seed: normalized3dReq.seed,
        outputFormat: 'manifest',
        filename: `${filenameBase}-impostor.manifest.json`,
        mimeType: 'application/json; charset=utf-8',
        bytes,
        byteLength: bytes.byteLength,
        sheetWidth: atlasW,
        sheetHeight: atlasH,
        frameCount: frames.length,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
      };
    }

    const albedoAtlas = new Uint8ClampedArray(atlasW * atlasH * 4);
    const normalAtlas = new Uint8ClampedArray(atlasW * atlasH * 4);
    const depthAtlas = new Uint8ClampedArray(atlasW * atlasH * 4);
    const halfExtent = prepared.boundingSphereRadius * 1.12;

    for (const frame of frames) {
      const rendered = rasterizePreparedScene(prepared, {
        width: cfg.frameResolution,
        height: cfg.frameResolution,
        viewDirection: frame.direction,
        target: prepared.center,
        orthoHalfExtent: halfExtent,
        litAlbedo: cfg.litAlbedo,
        renderNormals: true,
        renderDepth: true,
      });

      const dstX = frame.col * cfg.frameResolution;
      const dstY = frame.row * cfg.frameResolution;

      if (cfg.bleedIterations > 0) {
        applyAlphaBleedRgba(rendered.albedo, cfg.frameResolution, cfg.frameResolution, cfg.bleedIterations);
      }

      blitRgbaRegion(albedoAtlas, atlasW, rendered.albedo, cfg.frameResolution, cfg.frameResolution, dstX, dstY);
      if (rendered.normal) {
        blitRgbaRegion(normalAtlas, atlasW, rendered.normal, cfg.frameResolution, cfg.frameResolution, dstX, dstY);
      }
      if (rendered.depth) {
        blitRgbaRegion(depthAtlas, atlasW, rendered.depth, cfg.frameResolution, cfg.frameResolution, dstX, dstY);
      }
    }

    const albedoPng = encodeRgbaToPng(albedoAtlas, atlasW, atlasH);
    if (outputFormatRaw === 'png') {
      return {
        mode: modeRaw,
        category: normalized3dReq.category,
        species: normalized3dReq.species,
        seed: normalized3dReq.seed,
        outputFormat: 'png',
        filename: manifest.channels.albedo,
        mimeType: 'image/png',
        bytes: albedoPng,
        byteLength: albedoPng.byteLength,
        sheetWidth: atlasW,
        sheetHeight: atlasH,
        frameCount: frames.length,
        generationTimeMs: Math.round(performance.now() - startMs),
        manifest,
      };
    }

    const normalPng = encodeRgbaToPng(normalAtlas, atlasW, atlasH);
    const depthPng = encodeRgbaToPng(depthAtlas, atlasW, atlasH);
    const zipBytes = createZipArchive([
      { name: manifest.channels.albedo, data: albedoPng },
      { name: manifest.channels.normal, data: normalPng },
      { name: manifest.channels.depth, data: depthPng },
      {
        name: `${filenameBase}-impostor.manifest.json`,
        data: encoder.encode(`${JSON.stringify(manifest, null, 2)}\n`),
      },
      {
        name: 'README-ENGINE-INTEGRATION.md',
        data: encoder.encode(buildImpostorIntegrationReadme(manifest)),
      },
    ]);

    return {
      mode: modeRaw,
      category: normalized3dReq.category,
      species: normalized3dReq.species,
      seed: normalized3dReq.seed,
      outputFormat: 'zip',
      filename: `${filenameBase}-impostor.zip`,
      mimeType: 'application/zip',
      bytes: zipBytes,
      byteLength: zipBytes.byteLength,
      sheetWidth: atlasW,
      sheetHeight: atlasH,
      frameCount: frames.length,
      generationTimeMs: Math.round(performance.now() - startMs),
      manifest,
    };
  } finally {
    built.dispose();
  }
}

export const MAX_25D_BATCH_ITEMS = 6;
const MAX_25D_BATCH_PIXELS = 8 * 1024 * 1024;

export interface Generated25dBatchItemSummary {
  readonly index: number;
  readonly mode: Flora25dMode;
  readonly category: FloraApiCategory;
  readonly species: string;
  readonly seed: string;
  readonly sheetWidth: number;
  readonly sheetHeight: number;
  readonly frameCount: number;
  readonly pngPath: string;
  readonly manifestPath: string;
  readonly byteLength: number;
}

export interface Generated25dBatchZipOutput {
  readonly filename: string;
  readonly mimeType: 'application/zip';
  readonly bytes: Uint8Array;
  readonly byteLength: number;
  readonly totalPixels: number;
  readonly generationTimeMs: number;
  readonly items: readonly Generated25dBatchItemSummary[];
}

/**
 * Generates up to 6 headless 2.5D spritesheets / sprite stacks / impostor atlases
 * and packages them into a single deterministic ZIP archive with a unified index manifest.
 */
export async function generateFlora25dBatchZip(rawInput: unknown): Promise<Generated25dBatchZipOutput> {
  const startMs = performance.now();
  if (!isRecord(rawInput)) {
    throw new Error('Corpo da requisição batch-25d deve ser um objeto JSON.');
  }
  if (!Array.isArray(rawInput.items) || rawInput.items.length === 0) {
    throw new Error('Campo "items" deve ser um array com 1 a 6 especificações 2.5D.');
  }
  if (rawInput.items.length > MAX_25D_BATCH_ITEMS) {
    throw new Error(`Lote 2.5D excede o limite máximo de ${MAX_25D_BATCH_ITEMS} itens por requisição.`);
  }

  const defaults = isRecord(rawInput.defaults) ? rawInput.defaults : {};
  const archiveBase = sanitizeFilenameBase(rawInput.filename, 'flora-gen-25d-batch');
  const encoder = new TextEncoder();
  const entries: ZipEntry[] = [];
  const summaries: Generated25dBatchItemSummary[] = [];
  let totalPixels = 0;

  for (let i = 0; i < rawInput.items.length; i += 1) {
    const rawItem = rawInput.items[i];
    if (!isRecord(rawItem)) {
      throw new Error(`Item #${i + 1} do lote 2.5D deve ser um objeto JSON.`);
    }
    const mergedItem: Record<string, unknown> = {
      ...defaults,
      ...rawItem,
      outputFormat: 'png',
    };
    const generated = await generateFlora25dAsset(mergedItem);
    const itemPixels = generated.sheetWidth * generated.sheetHeight;
    totalPixels += itemPixels;
    if (totalPixels > MAX_25D_BATCH_PIXELS) {
      throw new Error(
        `Orçamento total de pixels do lote 2.5D excede 8 MP (${totalPixels} px). Reduza resoluções ou quantidade de itens.`,
      );
    }

    const prefix = String(i + 1).padStart(2, '0');
    const folder = sanitizeFilenameBase(`${prefix}-${generated.species}-${generated.mode}`, `item-${prefix}`);
    const pngPath = `${folder}/${generated.filename}`;
    const manifestPath = `${folder}/${folder}-manifest.json`;

    entries.push(
      { name: pngPath, data: generated.bytes },
      {
        name: manifestPath,
        data: encoder.encode(`${JSON.stringify(generated.manifest, null, 2)}\n`),
      },
    );

    summaries.push({
      index: i,
      mode: generated.mode,
      category: generated.category,
      species: generated.species,
      seed: generated.seed,
      sheetWidth: generated.sheetWidth,
      sheetHeight: generated.sheetHeight,
      frameCount: generated.frameCount,
      pngPath,
      manifestPath,
      byteLength: generated.byteLength,
    });
  }

  entries.push({
    name: 'batch-25d-manifest.json',
    data: encoder.encode(
      `${JSON.stringify(
        {
          schema: 'flora-gen-batch-25d',
          schemaVersion: 1,
          itemCount: summaries.length,
          totalPixels,
          items: summaries,
        },
        null,
        2,
      )}\n`,
    ),
  });

  const zipBytes = createZipArchive(entries);
  return {
    filename: `${archiveBase}.zip`,
    mimeType: 'application/zip',
    bytes: zipBytes,
    byteLength: zipBytes.byteLength,
    totalPixels,
    generationTimeMs: Math.round(performance.now() - startMs),
    items: summaries,
  };
}
