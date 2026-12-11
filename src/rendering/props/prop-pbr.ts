import * as Three from 'three';
import { clamp } from '../../core/geometry/vector';
import { samplePeriodicNoise } from '../../core/noise';
import type { PropTextureSet } from '../../generators/props/nature-prop-mesh';
import type { PropMeshSlot } from '../../generators/props/rock-generator';
import type { NaturePropRecipe } from '../../model/assets/nature-prop';
import type { MaterialSlotId, ProceduralSlotPack } from '../vegetation/material-overrides';
import type { PbrPixelSet } from '../vegetation/pbr-engine';

const propPbrCache = new Map<string, PbrPixelSet>();
const MAX_CACHE = 48;

function getCached(key: string, factory: () => PbrPixelSet): PbrPixelSet {
  const existing = propPbrCache.get(key);
  if (existing) return existing;
  const created = factory();
  if (propPbrCache.size >= MAX_CACHE) {
    const oldest = propPbrCache.keys().next().value;
    if (oldest) propPbrCache.delete(oldest);
  }
  propPbrCache.set(key, created);
  return created;
}

function fbmTile(u: number, v: number, freqX: number, freqY: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let fx = freqX;
  let fy = freqY;
  for (let i = 0; i < octaves; i++) {
    sum += samplePeriodicNoise(u, v, fx, fy, seed + i * 37) * amp;
    norm += amp;
    amp *= 0.5;
    fx *= 2;
    fy *= 2;
  }
  return sum / Math.max(1e-6, norm);
}

function buildTileableNormal(heights: Float32Array, size: number, strength: number): Uint8ClampedArray {
  const normal = new Uint8ClampedArray(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heights[wy * size + wx]!;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const len = Math.hypot(-dx, -dy, 1) || 1;
      const idx = (y * size + x) * 4;
      normal[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normal[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normal[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      normal[idx + 3] = 255;
    }
  }
  return normal;
}

function scalarToRgba(field: Float32Array, size: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.round(clamp(field[i]!, 0, 1) * 255);
    const idx = i * 4;
    out[idx] = v;
    out[idx + 1] = v;
    out[idx + 2] = v;
    out[idx + 3] = 255;
  }
  return out;
}

type SurfaceProfile =
  | 'rock-granite'
  | 'rock-strata'
  | 'rock-smooth'
  | 'organic-bark'
  | 'soil'
  | 'botanical-vein'
  | 'hand-painted';

function resolveProfile(recipe: NaturePropRecipe, slot: PropMeshSlot): SurfaceProfile {
  if (recipe.style === 'hand-painted') return 'hand-painted';
  const v = recipe.parameters.variant;
  if (slot === 'foliage' || slot === 'petals') return 'botanical-vein';
  if (slot === 'soil') {
    return v === 'crystal-cluster' ? 'rock-granite' : 'soil';
  }

  if (v === 'stratified') return 'rock-strata';
  if (v === 'pebble' || v === 'river-stone' || v === 'crystal-cluster' || v === 'pumpkin' || v === 'fruit-harvest') {
    return 'rock-smooth';
  }
  if (v === 'boulder' || v === 'mossy-outcrop') {
    return 'rock-granite';
  }
  if (v === 'fallen-log' || v === 'stump' || v === 'fallen-branch' || v === 'garden-bed' || v === 'hay-bale') {
    return 'organic-bark';
  }
  return 'botanical-vein';
}

export function generateNaturePropPbrPixels(
  recipe: NaturePropRecipe,
  slot: PropMeshSlot,
  size = 512,
): PbrPixelSet {
  const profile = resolveProfile(recipe, slot);
  const rough =
    slot === 'soil'
      ? Math.max(0.86, recipe.parameters.surfaceRoughness)
      : slot === 'petals'
        ? Math.max(0.78, recipe.parameters.surfaceRoughness + 0.16)
        : slot === 'foliage'
          ? Math.max(0.70, recipe.parameters.surfaceRoughness + 0.10)
          : recipe.parameters.surfaceRoughness;
  const key = `prop-pbr:v4:${size}:${profile}:${rough.toFixed(2)}`;

  return getCached(key, () => {
    const pixelCount = size * size;
    const albedo = new Uint8ClampedArray(pixelCount * 4);
    const heights = new Float32Array(pixelCount);
    const roughness = new Float32Array(pixelCount);
    const ao = new Float32Array(pixelCount);

    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const i = y * size + x;
        let h = 0.5;
        let shade = 0.96;
        let rVal = rough;
        let aoVal = 0.92;

        if (profile === 'rock-granite') {
          // Natural mineral granite grain — subtle albedo contrast, detailed height/normal crevices
          const macro = fbmTile(u, v, 4, 4, 11, 3);
          const mid = fbmTile(u, v, 12, 12, 43, 3);
          const speck = samplePeriodicNoise(u, v, 36, 36, 97);
          const fine = samplePeriodicNoise(u, v, 64, 64, 131);
          h = clamp(macro * 0.44 + mid * 0.32 + speck * 0.16 + fine * 0.08, 0, 1);
          shade = 0.88 + (macro - 0.5) * 0.11 + (mid - 0.5) * 0.07 + (speck - 0.5) * 0.08;
          rVal = clamp(rough + (0.5 - speck) * 0.14, 0.30, 0.98);
          aoVal = clamp(0.72 + h * 0.28, 0.55, 1);
        } else if (profile === 'rock-strata') {
          const warp = fbmTile(u, v, 4, 4, 21, 2) * 0.07;
          const band = Math.sin((v + warp) * Math.PI * 10) * 0.5 + 0.5;
          const grain = fbmTile(u, v, 16, 8, 61, 3);
          h = clamp(band * 0.48 + grain * 0.52, 0, 1);
          shade = 0.86 + (band - 0.5) * 0.14 + (grain - 0.5) * 0.09;
          rVal = clamp(rough + (0.5 - band) * 0.12, 0.35, 0.98);
          aoVal = clamp(0.68 + h * 0.32, 0.52, 1);
        } else if (profile === 'rock-smooth') {
          const swell = fbmTile(u, v, 5, 5, 31, 3);
          const fine = samplePeriodicNoise(u, v, 28, 28, 73);
          h = clamp(swell * 0.72 + fine * 0.28, 0, 1);
          shade = 0.91 + (h - 0.5) * 0.12;
          rVal = clamp(rough * 0.85 + (0.5 - swell) * 0.14, 0.22, 0.85);
          aoVal = clamp(0.84 + h * 0.16, 0.72, 1);
        } else if (profile === 'organic-bark') {
          const ridge = fbmTile(u, v, 10, 3, 53, 3);
          const fissure = Math.abs(fbmTile(u, v, 16, 4, 89, 2) - 0.5) * 2;
          const grain = samplePeriodicNoise(u, v, 32, 12, 149);
          h = clamp(ridge * 0.52 + Math.pow(fissure, 0.75) * 0.34 + grain * 0.14, 0, 1);
          shade = 0.82 + h * 0.24 - (fissure < 0.16 ? 0.10 : 0);
          rVal = clamp(rough + (0.5 - ridge) * 0.12, 0.45, 0.98);
          aoVal = clamp(0.60 + h * 0.40, 0.45, 1);
        } else if (profile === 'soil') {
          const clumps = fbmTile(u, v, 10, 10, 127, 3);
          const grit = samplePeriodicNoise(u, v, 40, 40, 131);
          h = clamp(clumps * 0.62 + grit * 0.38, 0, 1);
          shade = 0.82 + h * 0.24;
          rVal = clamp(0.88 + (0.5 - grit) * 0.10, 0.75, 0.99);
          aoVal = clamp(0.64 + h * 0.36, 0.48, 1);
        } else if (profile === 'hand-painted') {
          const stroke = fbmTile(u, v, 5, 14, 229, 3);
          const dab = samplePeriodicNoise(u, v, 12, 12, 233);
          h = clamp(stroke * 0.70 + dab * 0.30, 0, 1);
          shade = 0.89 + (h - 0.5) * 0.18;
          rVal = clamp(0.78 + (0.5 - stroke) * 0.12, 0.55, 0.95);
          aoVal = clamp(0.78 + h * 0.22, 0.65, 1);
        } else {
          // Botanical velvety micro-texture for petals, stems, fronds, and leaves
          const vein = Math.sin((u * 10 + fbmTile(u, v, 4, 4, 137, 2) * 0.35) * Math.PI * 2) * 0.5 + 0.5;
          const cell = fbmTile(u, v, 8, 18, 139, 2);
          h = clamp(vein * 0.38 + cell * 0.62, 0, 1);
          shade = 0.93 + (h - 0.5) * 0.10;
          rVal = clamp(rough + (0.5 - vein) * 0.08, 0.64, 0.96);
          aoVal = clamp(0.86 + h * 0.14, 0.74, 1);
        }

        const c = Math.round(clamp(shade, 0.55, 1.0) * 255);
        const px = i * 4;
        albedo[px] = c;
        albedo[px + 1] = c;
        albedo[px + 2] = c;
        albedo[px + 3] = 255;
        heights[i] = h;
        roughness[i] = rVal;
        ao[i] = aoVal;
      }
    }

    const normalStrength =
      profile === 'rock-smooth'
        ? 0.9 * (size / 512)
        : profile === 'botanical-vein'
          ? 1.15 * (size / 512)
          : 2.1 * (size / 512);

    return {
      size,
      albedo,
      normal: buildTileableNormal(heights, size, normalStrength),
      roughness: scalarToRgba(roughness, size),
      ao: scalarToRgba(ao, size),
      height: scalarToRgba(heights, size),
    };
  });
}

function createDataTexture(data: Uint8ClampedArray, size: number, isColor: boolean, repeat = 1): Three.DataTexture {
  const tex = new Three.DataTexture(new Uint8Array(data), size, size, Three.RGBAFormat);
  tex.wrapS = Three.RepeatWrapping;
  tex.wrapT = Three.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.encoding = isColor ? Three.sRGBEncoding : Three.LinearEncoding;
  tex.generateMipmaps = true;
  tex.minFilter = Three.LinearMipmapLinearFilter;
  tex.magFilter = Three.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface ManagedPropTextureBundle {
  readonly pixelsBySlot: Partial<Record<PropMeshSlot, PbrPixelSet>>;
  readonly packsBySlot: Partial<Record<MaterialSlotId, ProceduralSlotPack>>;
  getTextureSet(slot: PropMeshSlot): PropTextureSet | undefined;
  dispose(): void;
}

export function createNaturePropTextureBundle(
  recipe: NaturePropRecipe,
  slots: readonly PropMeshSlot[],
  resolution: 512 | 1024 = 512,
): ManagedPropTextureBundle {
  const pixelsBySlot: Partial<Record<PropMeshSlot, PbrPixelSet>> = {};
  const texturesBySlot: Partial<Record<PropMeshSlot, PropTextureSet>> = {};
  const packsBySlot: Partial<Record<MaterialSlotId, ProceduralSlotPack>> = {};
  const allTextures: Three.Texture[] = [];

  for (const slot of slots) {
    const pixels = generateNaturePropPbrPixels(recipe, slot, resolution);
    pixelsBySlot[slot] = pixels;
    const repeat = slot === 'surface' || slot === 'soil' ? 2 : 1;
    const map = createDataTexture(pixels.albedo, pixels.size, true, repeat);
    const normalMap = createDataTexture(pixels.normal, pixels.size, false, repeat);
    const roughnessMap = createDataTexture(pixels.roughness, pixels.size, false, repeat);
    const aoMap = createDataTexture(pixels.ao, pixels.size, false, repeat);
    const heightMap = createDataTexture(pixels.height, pixels.size, false, repeat);
    allTextures.push(map, normalMap, roughnessMap, aoMap, heightMap);
    texturesBySlot[slot] = { map, normalMap, roughnessMap, aoMap };
    packsBySlot[slot] = {
      slotId: slot,
      pixels,
      textures: {
        albedo: map,
        normal: normalMap,
        roughness: roughnessMap,
        ao: aoMap,
        height: heightMap,
      },
      dispose() {
        // Disposed cleanly by bundle.dispose()
      },
    };
  }

  return {
    pixelsBySlot,
    packsBySlot,
    getTextureSet(slot: PropMeshSlot): PropTextureSet | undefined {
      return texturesBySlot[slot];
    },
    dispose() {
      for (const tex of allTextures) tex.dispose();
    },
  };
}
