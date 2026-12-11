import * as Three from 'three';
import { clamp } from '../../core/geometry/vector';
import { samplePeriodicNoise } from '../../core/noise';
import type { PropTextureSet } from '../../generators/props/nature-prop-mesh';
import type { PropMeshSlot } from '../../generators/props/rock-generator';
import type { NaturePropRecipe } from '../../model/assets/nature-prop';
import type { MaterialSlotId, ProceduralSlotPack } from '../vegetation/material-overrides';
import type { PbrPixelSet } from '../vegetation/pbr-engine';

const propPbrCache = new Map<string, PbrPixelSet>();
const MAX_CACHE = 64;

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
  | 'crystal-mineral'
  | 'organic-bark'
  | 'soil'
  | 'waxy-fruit'
  | 'botanical-leaf'
  | 'petal-velvet'
  | 'hand-painted';

function resolveProfile(recipe: NaturePropRecipe, slot: PropMeshSlot): SurfaceProfile {
  if (recipe.style === 'hand-painted') return 'hand-painted';
  const v = recipe.parameters.variant;

  if (slot === 'petals') return 'petal-velvet';
  if (slot === 'foliage') return 'botanical-leaf';

  if (slot === 'soil') {
    if (v === 'crystal-cluster') return 'rock-granite';
    if (v === 'crop-rows' || v === 'garden-bed') return 'soil';
    // Stakes, grapevine arbors, bamboo trellises, woody trunks, and baskets use organic wood/bark fiber
    return 'organic-bark';
  }

  if (v === 'crystal-cluster') return 'crystal-mineral';
  if (v === 'stratified') return 'rock-strata';
  if (v === 'pebble' || v === 'river-stone') return 'rock-smooth';
  if (v === 'boulder' || v === 'mossy-outcrop') return 'rock-granite';

  if (
    v === 'tomato-plant'
    || v === 'eggplant-pepper'
    || v === 'root-vegetables'
    || v === 'bean-trellis'
    || v === 'grapevine'
    || v === 'banana-plant'
    || v === 'strawberry-plant'
    || v === 'melon-vine'
    || v === 'pineapple-plant'
    || v === 'tropical-orchard'
    || v === 'fruit-harvest'
    || v === 'pumpkin'
    || v === 'mushroom'
  ) {
    return 'waxy-fruit';
  }

  if (
    v === 'fallen-log'
    || v === 'stump'
    || v === 'fallen-branch'
    || v === 'garden-bed'
    || v === 'hay-bale'
    || v === 'vine'
  ) {
    return 'organic-bark';
  }

  return 'botanical-leaf';
}

export function generateNaturePropPbrPixels(
  recipe: NaturePropRecipe,
  slot: PropMeshSlot,
  size = 512,
): PbrPixelSet {
  const profile = resolveProfile(recipe, slot);
  const rough =
    slot === 'soil'
      ? Math.max(0.84, recipe.parameters.surfaceRoughness)
      : slot === 'petals'
        ? Math.max(0.76, recipe.parameters.surfaceRoughness + 0.16)
        : slot === 'foliage'
          ? clamp(recipe.parameters.surfaceRoughness * 0.92, 0.50, 0.82)
          : recipe.parameters.surfaceRoughness;
  const key = `prop-pbr:v6:${size}:${profile}:${rough.toFixed(2)}`;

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

        if (profile === 'botanical-leaf') {
          // True botanical leaf cuticle: central midrib at u=0.5, angled curving lateral veins, fine reticulate cells
          const distCenter = Math.abs(u - 0.5) * 2; // 0 at midrib, 1 at margin
          const midrib = Math.exp(-Math.pow(distCenter / (0.048 * (1 - 0.45 * v) + 0.012), 2));
          const veinCoord = v * 9.5 - Math.pow(distCenter, 0.88) * 3.8 + fbmTile(u, v, 4, 4, 137, 2) * 0.24;
          const lateralRaw = Math.abs(Math.sin(veinCoord * Math.PI));
          const lateralVein = Math.pow(clamp(1 - lateralRaw, 0, 1), 6) * (1 - 0.35 * distCenter);
          const fineNet = fbmTile(u, v, 18, 24, 151, 3);
          const cellular = samplePeriodicNoise(u, v, 48, 48, 173);

          const veinMask = clamp(midrib * 0.9 + lateralVein * 0.55, 0, 1);
          h = clamp(0.46 + veinMask * 0.34 + (fineNet - 0.5) * 0.16 + (cellular - 0.5) * 0.06, 0, 1);
          shade = 0.92 + veinMask * 0.07 + (fineNet - 0.5) * 0.07;
          // Leaf veins are slightly more matte; inter-vein lamina has soft waxy botanical cuticle sheen
          rVal = clamp(rough - 0.08 + veinMask * 0.16 + (0.5 - fineNet) * 0.08, 0.44, 0.88);
          aoVal = clamp(0.84 + h * 0.16 - lateralVein * 0.06, 0.72, 1);
        } else if (profile === 'petal-velvet') {
          // Velvety longitudinal floral striations radiating base-to-tip with guaranteed matte roughness (>= 0.72)
          const striation = Math.sin((u * 18 + fbmTile(u, v, 5, 5, 193, 2) * 0.25) * Math.PI * 2) * 0.5 + 0.5;
          const microVelvet = fbmTile(u, v, 14, 28, 199, 2);
          h = clamp(striation * 0.44 + microVelvet * 0.56, 0, 1);
          shade = 0.94 + (h - 0.5) * 0.09;
          rVal = clamp(Math.max(0.72, rough) + (0.5 - striation) * 0.07, 0.72, 0.95);
          aoVal = clamp(0.88 + h * 0.12, 0.78, 1);
        } else if (profile === 'waxy-fruit') {
          // Lifelike waxy fruit skin: subtle organic swell, delicate micro-lenticels/pores, realistic gloss variation
          const swell = fbmTile(u, v, 4, 4, 211, 3);
          const mottle = fbmTile(u, v, 10, 10, 223, 2);
          const pores = samplePeriodicNoise(u, v, 42, 42, 227);
          const poreDimple = pores < 0.12 ? (0.12 - pores) * 2.2 : 0;
          h = clamp(0.55 + (swell - 0.5) * 0.26 + (mottle - 0.5) * 0.12 - poreDimple * 0.22, 0, 1);
          shade = 0.95 + (mottle - 0.5) * 0.08 - poreDimple * 0.06;
          rVal = clamp(rough * 0.86 + (0.5 - swell) * 0.12 + poreDimple * 0.18, 0.22, 0.84);
          aoVal = clamp(0.88 + h * 0.12, 0.76, 1);
        } else if (profile === 'crystal-mineral') {
          // Crisp crystalline growth striations & vitreous low-roughness facets
          const stria = Math.sin((v * 26 + fbmTile(u, v, 3, 6, 251, 2) * 0.2) * Math.PI * 2) * 0.5 + 0.5;
          const internal = fbmTile(u, v, 6, 12, 257, 3);
          h = clamp(0.52 + (stria - 0.5) * 0.24 + (internal - 0.5) * 0.22, 0, 1);
          shade = 0.94 + (internal - 0.5) * 0.10;
          rVal = clamp(rough * 0.72 + (0.5 - stria) * 0.09, 0.12, 0.45);
          aoVal = clamp(0.88 + h * 0.12, 0.78, 1);
        } else if (profile === 'rock-granite') {
          const macro = fbmTile(u, v, 4, 4, 11, 3);
          const mid = fbmTile(u, v, 12, 12, 43, 3);
          const speck = samplePeriodicNoise(u, v, 36, 36, 97);
          const fine = samplePeriodicNoise(u, v, 64, 64, 131);
          h = clamp(macro * 0.44 + mid * 0.32 + speck * 0.16 + fine * 0.08, 0, 1);
          shade = 0.88 + (macro - 0.5) * 0.12 + (mid - 0.5) * 0.08 + (speck - 0.5) * 0.09;
          rVal = clamp(rough + (0.5 - speck) * 0.16, 0.30, 0.98);
          aoVal = clamp(0.68 + h * 0.32, 0.50, 1);
        } else if (profile === 'rock-strata') {
          const warp = fbmTile(u, v, 4, 4, 21, 2) * 0.07;
          const band = Math.sin((v + warp) * Math.PI * 12) * 0.5 + 0.5;
          const crack = Math.pow(Math.abs(Math.sin((v + warp) * Math.PI * 6)), 0.45);
          const grain = fbmTile(u, v, 16, 8, 61, 3);
          h = clamp(band * 0.38 + crack * 0.22 + grain * 0.40, 0, 1);
          shade = 0.85 + (band - 0.5) * 0.16 + (grain - 0.5) * 0.09;
          rVal = clamp(rough + (0.5 - band) * 0.14, 0.35, 0.98);
          aoVal = clamp(0.64 + h * 0.36, 0.48, 1);
        } else if (profile === 'rock-smooth') {
          const swell = fbmTile(u, v, 5, 5, 31, 3);
          const fine = samplePeriodicNoise(u, v, 28, 28, 73);
          h = clamp(swell * 0.72 + fine * 0.28, 0, 1);
          shade = 0.91 + (h - 0.5) * 0.12;
          rVal = clamp(rough * 0.85 + (0.5 - swell) * 0.14, 0.22, 0.85);
          aoVal = clamp(0.84 + h * 0.16, 0.72, 1);
        } else if (profile === 'organic-bark') {
          const ridge = fbmTile(u, v, 12, 3, 53, 3);
          const fissure = Math.abs(fbmTile(u, v, 18, 4, 89, 2) - 0.5) * 2;
          const fiber = samplePeriodicNoise(u, v, 38, 10, 149);
          h = clamp(ridge * 0.48 + Math.pow(fissure, 0.72) * 0.36 + fiber * 0.16, 0, 1);
          shade = 0.82 + h * 0.24 - (fissure < 0.18 ? 0.11 : 0);
          rVal = clamp(rough + (0.5 - ridge) * 0.12, 0.55, 0.98);
          aoVal = clamp(0.58 + h * 0.42, 0.44, 1);
        } else if (profile === 'soil') {
          const clumps = fbmTile(u, v, 10, 10, 127, 3);
          const grit = samplePeriodicNoise(u, v, 40, 40, 131);
          h = clamp(clumps * 0.62 + grit * 0.38, 0, 1);
          shade = 0.82 + h * 0.24;
          rVal = clamp(0.88 + (0.5 - grit) * 0.10, 0.75, 0.99);
          aoVal = clamp(0.64 + h * 0.36, 0.48, 1);
        } else {
          // hand-painted
          const stroke = fbmTile(u, v, 5, 14, 229, 3);
          const dab = samplePeriodicNoise(u, v, 12, 12, 233);
          h = clamp(stroke * 0.70 + dab * 0.30, 0, 1);
          shade = 0.89 + (h - 0.5) * 0.18;
          rVal = clamp(0.78 + (0.5 - stroke) * 0.12, 0.55, 0.95);
          aoVal = clamp(0.78 + h * 0.22, 0.65, 1);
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
      profile === 'waxy-fruit'
        ? 0.68 * (size / 512)
        : profile === 'crystal-mineral'
          ? 0.58 * (size / 512)
          : profile === 'rock-smooth'
            ? 0.90 * (size / 512)
            : profile === 'petal-velvet'
              ? 0.85 * (size / 512)
              : profile === 'botanical-leaf'
                ? 1.55 * (size / 512)
                : 2.25 * (size / 512);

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

function createDataTexture(
  data: Uint8ClampedArray,
  size: number,
  isColor: boolean,
  repeat = 1,
  clampEdge = false,
): Three.DataTexture {
  const tex = new Three.DataTexture(new Uint8Array(data), size, size, Three.RGBAFormat);
  const wrap = clampEdge ? Three.ClampToEdgeWrapping : Three.RepeatWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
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
    // Keep foliage and petals 1:1 so central botanical midrib aligns cleanly along u=0.5
    const repeat = slot === 'soil' ? 2 : slot === 'surface' && recipe.category === 'rocks' ? 2 : 1;
    const clampEdge = slot === 'foliage' || slot === 'petals';
    const map = createDataTexture(pixels.albedo, pixels.size, true, repeat, clampEdge);
    const normalMap = createDataTexture(pixels.normal, pixels.size, false, repeat, clampEdge);
    const roughnessMap = createDataTexture(pixels.roughness, pixels.size, false, repeat, clampEdge);
    const aoMap = createDataTexture(pixels.ao, pixels.size, false, repeat, clampEdge);
    const heightMap = createDataTexture(pixels.height, pixels.size, false, repeat, clampEdge);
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
