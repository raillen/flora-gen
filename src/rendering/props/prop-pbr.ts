import * as Three from 'three';
import { clamp } from '../../core/geometry/vector';
import { samplePeriodicNoise } from '../../core/noise';
import type { PropTextureSet } from '../../generators/props/nature-prop-mesh';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import type { MaterialSlotId, ProceduralSlotPack } from '../vegetation/material-overrides';
import type { PbrPixelSet } from '../vegetation/pbr-engine';

const propPbrCache = new Map<string, PbrPixelSet>();
const MAX_CACHE = 96;

function getCached(key: string, factory: () => PbrPixelSet): PbrPixelSet {
  const existing = propPbrCache.get(key);
  if (existing) {
    propPbrCache.delete(key);
    propPbrCache.set(key, existing);
    return existing;
  }
  const created = factory();
  if (propPbrCache.size >= MAX_CACHE) {
    const oldest = propPbrCache.keys().next().value;
    if (oldest) propPbrCache.delete(oldest);
  }
  propPbrCache.set(key, created);
  return created;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-6, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

function ridgedTile(u: number, v: number, freqX: number, freqY: number, seed: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.55;
  let norm = 0;
  let fx = freqX;
  let fy = freqY;
  for (let i = 0; i < octaves; i++) {
    const n = samplePeriodicNoise(u, v, fx, fy, seed + i * 53);
    const r = 1 - Math.abs(2 * n - 1);
    sum += r * r * amp;
    norm += amp;
    amp *= 0.48;
    fx *= 2;
    fy *= 2;
  }
  return sum / Math.max(1e-6, norm);
}

/** 3x3 Sobel tangent-space normal map builder for crisp high-frequency micro-relief. */
function buildSobelNormal(heights: Float32Array, size: number, strength: number, wrap = true): Uint8ClampedArray {
  const normal = new Uint8ClampedArray(size * size * 4);
  const sample = (x: number, y: number): number => {
    const wx = wrap ? ((x % size) + size) % size : clamp(x, 0, size - 1);
    const wy = wrap ? ((y % size) + size) % size : clamp(y, 0, size - 1);
    return heights[wy * size + wx]!;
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

export type PropSurfaceProfile =
  | 'organic-bark'
  | 'wood-bark-oak'
  | 'wood-bark-birch'
  | 'wood-bark-pine'
  | 'wood-bark-driftwood'
  | 'wood-bamboo'
  | 'wood-endgrain'
  | 'moss-velvet'
  | 'bracket-fungus'
  | 'soil'
  | 'waxy-fruit'
  | 'mushroom-cap'
  | 'mushroom-stipe'
  | 'cactus-skin'
  | 'lily-pad'
  | 'dried-leaf'
  | 'botanical-leaf'
  | 'petal-velvet'
  | 'herbaceous-stem'
  | 'floral-disc'
  | 'grass-blade'
  | 'grass-culm'
  | 'grass-plume'
  | 'cattail-velvet'
  | 'brassica-curd'
  | 'corn-kernel'
  | 'vegetable-skin'
  | 'berry-skin'
  | 'melon-rind'
  | 'pineapple-skin'
  | 'fibrous-pseudostem'
  | 'succulent-wax'
  | 'sansevieria-band'
  | 'rhizome-skin'
  | 'velvet-sage'
  | 'tuber-bark'
  | 'artichoke-bract'
  | 'citrus-peel'
  | 'produce-flesh'
  | 'produce-rotten'
  | 'stone-ruin'
  | 'cotton-fiber';

export function resolvePropSurfaceProfile(recipe: NaturePropRecipe, slot: PropMeshSlot): PropSurfaceProfile {
  const v = recipe.parameters.variant;
  const sub = recipe.parameters.subType;

  if (recipe.category === 'grasses') {
    if (slot === 'foliage') return 'grass-blade';
    if (slot === 'soil') return 'grass-culm';
    if (slot === 'petals') return 'grass-plume';
    if (v === 'cattail') return 'cattail-velvet';
    return 'grass-plume';
  }

  if (recipe.category === 'produce') {
    const isRotten = recipe.parameters.ripeness === 'rotten';
    if (slot === 'petals') return isRotten ? 'produce-rotten' : 'produce-flesh';
    if (slot === 'foliage') return 'botanical-leaf';
    if (slot === 'soil') {
      if (v === 'produce-mushroom') return 'mushroom-stipe';
      if (v === 'produce-wheat-sheaf') return 'grass-culm';
      return 'wood-bark-oak';
    }
    if (isRotten) return 'produce-rotten';
    if (v === 'produce-orange' || v === 'produce-lemon') {
      return 'citrus-peel';
    }
    if (
      v === 'produce-pineapple'
      || v === 'produce-dragonfruit'
      || v === 'produce-durian'
      || v === 'produce-soursop'
      || v === 'produce-breadfruit'
    ) {
      return 'pineapple-skin';
    }
    if (v === 'produce-watermelon' || v === 'produce-pumpkin') {
      return 'melon-rind';
    }
    if (
      v === 'produce-strawberry'
      || v === 'produce-survival-berry'
      || v === 'produce-acai'
      || v === 'produce-grape'
      || v === 'produce-cherry'
      || v === 'produce-jabuticaba'
      || v === 'produce-guarana'
      || v === 'produce-pitanga'
    ) {
      return 'berry-skin';
    }
    if (v === 'produce-corn-cob') return 'corn-kernel';
    if (v === 'produce-wheat-sheaf') return 'grass-culm';
    if (v === 'produce-mushroom') return 'mushroom-cap';
    if (
      v === 'produce-coconut'
      || v === 'produce-cupuacu'
      || v === 'produce-brazil-nut'
      || v === 'produce-potato'
    ) {
      return 'tuber-bark';
    }
    if (v === 'produce-carrot' || v === 'produce-onion-garlic') {
      return 'vegetable-skin';
    }
    return 'waxy-fruit';
  }

  if (recipe.category === 'vines') {
    if (slot === 'soil') {
      const mode = recipe.parameters.supportMode ?? 'wall';
      return mode === 'arch' || mode === 'hanging' ? 'wood-bark-oak' : 'stone-ruin';
    }
    if (slot === 'foliage') {
      return v === 'string-of-pearls' || v === 'pothos-philodendron' ? 'succulent-wax' : 'botanical-leaf';
    }
    if (slot === 'petals') {
      return v === 'english-ivy' || v === 'hop-vine' ? 'berry-skin' : 'petal-velvet';
    }
    // slot === 'surface' (woody climbing canes or succulent pearls)
    if (v === 'string-of-pearls') return 'succulent-wax';
    if (v === 'kudzu' || v === 'hop-vine' || v === 'australian-clematis' || v === 'pothos-philodendron') {
      return 'herbaceous-stem';
    }
    return 'wood-bark-oak';
  }

  if (slot === 'petals') {
    if (v === 'mushroom' || v === 'puffball-devilstrand') return 'mushroom-cap';
    if (v === 'shiitake-polypore' || v === 'fallen-log' || v === 'stump' || v === 'fallen-branch') {
      return 'bracket-fungus';
    }
    if (v === 'cotton') return 'cotton-fiber';
    return 'petal-velvet';
  }

  if (slot === 'foliage') {
    if (v === 'water-lily' || v === 'victoria-regia' || v === 'lotus' || v === 'alchemical-lotus') return 'lily-pad';
    if (v === 'snake-plant') return 'sansevieria-band';
    if (v === 'aloe-vera' || v === 'agave' || v === 'echeveria' || v === 'sempervivum' || v === 'sedum') {
      return 'succulent-wax';
    }
    if (v === 'sage' || v === 'artichoke' || v === 'comfrey') return 'velvet-sage';
    if (
      v === 'lemongrass'
      || v === 'leek'
      || v === 'scallion'
      || v === 'wheat'
      || v === 'barley'
      || v === 'rice'
      || v === 'oat'
      || v === 'rye'
      || v === 'sugarcane'
      || v === 'saffron-crocus'
    ) {
      return 'grass-blade';
    }
    if (v === 'cactus' || v === 'pineapple-plant' || v === 'dragonfruit-trellis' || v === 'mandacaru-bloom') {
      return 'cactus-skin';
    }
    if (v === 'leaf-litter') return 'dried-leaf';
    if (v === 'fallen-log' || v === 'stump' || v === 'shiitake-polypore' || v === 'puffball-devilstrand') {
      return 'moss-velvet';
    }
    if (v === 'fallen-branch' && (sub === 'oak-gnarled' || sub === 'driftwood' || !sub)) return 'moss-velvet';
    return 'botanical-leaf';
  }

  if (slot === 'soil') {
    if (v === 'ornamental-bamboo' || v === 'green-bean' || v === 'pea-plant' || v === 'cucumber' || v === 'sugarcane' || v === 'chayote') {
      return 'wood-bamboo';
    }
    if (v === 'wheat' || v === 'barley' || v === 'rice' || v === 'oat' || v === 'rye' || v === 'flax') {
      return 'grass-culm';
    }
    if (
      v === 'hibiscus'
      || v === 'cassava'
      || v === 'sweet-potato'
      || v === 'taro-yam'
      || v === 'shiitake-polypore'
      || v === 'quassia-amara'
      || v === 'passionflower'
    ) {
      return 'wood-bark-oak';
    }
    if (v === 'lemongrass') return 'fibrous-pseudostem';
    if (recipe.category === 'flowers') return 'herbaceous-stem';
    if (
      v === 'broccoli'
      || v === 'cauliflower'
      || v === 'lettuce'
      || v === 'cabbage'
      || v === 'kale'
      || v === 'chard'
      || v === 'watermelon'
      || v === 'melon'
      || v === 'pumpkin-vine'
      || v === 'winter-squash'
      || v === 'zucchini'
      || v === 'okra'
      || v === 'jilo'
      || v === 'spinach'
      || v === 'arugula'
      || v === 'watercress'
      || v === 'leek'
      || v === 'scallion'
      || v === 'artichoke'
      || v === 'asparagus'
      || v === 'melissa'
      || v === 'bok-choy'
      || v === 'rhubarb'
      || v === 'fennel'
      || v === 'celery'
      || v === 'brussels-sprouts'
      || v === 'taioba'
      || v === 'ora-pro-nobis'
      || v === 'warrigal-greens'
      || v === 'maxixe'
      || v === 'chili-pepper'
      || v === 'amaranth'
      || v === 'hemp'
      || v === 'jute'
      || v === 'tobacco'
      || v === 'black-bean'
      || v === 'cowpea'
      || v === 'soybean'
      || v === 'chickpea'
      || v === 'lentil'
      || v === 'fava-bean'
      || v === 'peanut'
      || recipe.category === 'herbs'
    ) {
      return 'herbaceous-stem';
    }
    if (v === 'banana-plant' || v === 'pineapple-plant' || v === 'papaya-tree') return 'fibrous-pseudostem';
    if (
      v === 'grapevine'
      || v === 'dwarf-coconut'
      || v === 'cashew'
      || v === 'guava'
      || v === 'pitanga'
      || v === 'acerola'
      || v === 'passionfruit-vine'
      || v === 'blackberry'
      || v === 'raspberry'
      || v === 'blueberry'
      || v === 'dragonfruit-trellis'
      || v === 'pomegranate'
      || v === 'avocado'
      || v === 'persimmon'
      || v === 'survival-berry-bush'
      || v === 'lingonberry'
      || v === 'cloudberry'
      || v === 'cranberry'
      || v === 'currant'
      || v === 'guarana-bush'
      || v === 'quandong'
    ) {
      return 'wood-bark-oak';
    }
    if (
      v === 'carrot'
      || v === 'beetroot'
      || v === 'radish'
      || v === 'potato'
      || v === 'onion'
      || v === 'garlic'
      || v === 'turnip'
      || v === 'parsnip'
      || v === 'daikon'
    ) {
      return 'soil';
    }
    if (v === 'mushroom' || v === 'puffball-devilstrand') return 'mushroom-stipe';
    if (v === 'fallen-log' || v === 'stump' || v === 'fallen-branch') return 'wood-endgrain';
    if (v === 'leaf-litter') return 'wood-bark-oak';
    return 'organic-bark';
  }

  // slot === 'surface'
  if (v === 'ornamental-bamboo' || v === 'sugarcane') return 'wood-bamboo';
  if (v === 'cotton' || v === 'dandelion') return 'cotton-fiber';
  if (v === 'aloe-vera' || v === 'agave' || v === 'echeveria' || v === 'sempervivum' || v === 'sedum') {
    return 'succulent-wax';
  }
  if (v === 'snake-plant') return 'sansevieria-band';
  if (v === 'hibiscus' || v === 'quassia-amara') return 'wood-bark-oak';
  if (v === 'ginger' || v === 'turmeric' || v === 'ginseng') return 'rhizome-skin';
  if (v === 'cassava' || v === 'sweet-potato' || v === 'taro-yam' || v === 'peanut') return 'tuber-bark';
  if (v === 'artichoke' || v === 'asparagus' || v === 'fennel' || v === 'brussels-sprouts') return 'artichoke-bract';
  if (v === 'chamomile' || v === 'calendula' || v === 'yarrow' || v === 'st-johns-wort') return 'floral-disc';
  if (recipe.category === 'flowers') return 'floral-disc';
  if (v === 'broccoli' || v === 'cauliflower') return 'brassica-curd';
  if (v === 'corn-stalk' || v === 'wheat' || v === 'barley' || v === 'oat' || v === 'rye' || v === 'rice') {
    return 'corn-kernel';
  }
  if (
    v === 'lettuce'
    || v === 'cabbage'
    || v === 'kale'
    || v === 'chard'
    || v === 'carrot'
    || v === 'beetroot'
    || v === 'radish'
    || v === 'potato'
    || v === 'onion'
    || v === 'garlic'
    || v === 'leek'
    || v === 'scallion'
    || v === 'bok-choy'
    || v === 'rhubarb'
    || v === 'celery'
    || v === 'turnip'
    || v === 'parsnip'
    || v === 'daikon'
    || v === 'opium-poppy'
  ) {
    return 'vegetable-skin';
  }
  if (
    v === 'spinach'
    || v === 'arugula'
    || v === 'watercress'
    || v === 'taioba'
    || v === 'ora-pro-nobis'
    || v === 'warrigal-greens'
    || v === 'hemp'
    || v === 'flax'
    || v === 'jute'
    || v === 'tobacco'
  ) {
    return 'herbaceous-stem';
  }
  if (
    v === 'strawberry-plant'
    || v === 'blackberry'
    || v === 'raspberry'
    || v === 'blueberry'
    || v === 'survival-berry-bush'
    || v === 'lingonberry'
    || v === 'cloudberry'
    || v === 'cranberry'
    || v === 'currant'
    || v === 'guarana-bush'
    || v === 'quandong'
  ) {
    return 'berry-skin';
  }
  if (v === 'watermelon' || v === 'melon' || v === 'pumpkin-vine' || v === 'winter-squash') return 'melon-rind';
  if (v === 'pineapple-plant' || v === 'dragonfruit-trellis' || v === 'maxixe') return 'pineapple-skin';
  if (v === 'fallen-branch') {
    if (sub === 'birch-pale') return 'wood-bark-birch';
    if (sub === 'pine-conifer') return 'wood-bark-pine';
    if (sub === 'driftwood') return 'wood-bark-driftwood';
    if (sub === 'bamboo-cane') return 'wood-bamboo';
    return 'wood-bark-oak';
  }
  if (
    v === 'fallen-log'
    || v === 'stump'
    || v === 'rosemary'
    || v === 'lavender'
    || v === 'thyme'
    || v === 'oregano'
    || v === 'marjoram'
    || v === 'sage'
    || v === 'bay-laurel'
  ) {
    return 'wood-bark-oak';
  }

  if (
    v === 'tomato-plant'
    || v === 'eggplant'
    || v === 'bell-pepper'
    || v === 'chili-pepper'
    || v === 'chayote'
    || v === 'green-bean'
    || v === 'pea-plant'
    || v === 'black-bean'
    || v === 'cowpea'
    || v === 'soybean'
    || v === 'chickpea'
    || v === 'lentil'
    || v === 'fava-bean'
    || v === 'cucumber'
    || v === 'zucchini'
    || v === 'okra'
    || v === 'jilo'
    || v === 'grapevine'
    || v === 'banana-plant'
    || v === 'dwarf-coconut'
    || v === 'cashew'
    || v === 'guava'
    || v === 'pitanga'
    || v === 'acerola'
    || v === 'passionfruit-vine'
    || v === 'papaya-tree'
    || v === 'pomegranate'
    || v === 'avocado'
    || v === 'persimmon'
    || v === 'mushroom'
  ) {
    return 'waxy-fruit';
  }

  if (v === 'vine') {
    return 'organic-bark';
  }

  if (v === 'amaranth' || v === 'glow-thistle' || v === 'fireweed' || v === 'molineria' || v === 'alchemical-lotus' || v === 'wolfsbane') {
    return 'herbaceous-stem';
  }

  return 'botanical-leaf';
}

export function generateNaturePropPbrPixels(
  recipe: NaturePropRecipe,
  slot: PropMeshSlot,
  size = 512,
): PbrPixelSet {
  const profile = resolvePropSurfaceProfile(recipe, slot);
  const rough =
    slot === 'soil'
      ? profile === 'herbaceous-stem'
        ? clamp(recipe.parameters.surfaceRoughness * 0.86, 0.52, 0.72)
        : profile === 'grass-culm'
          ? clamp(recipe.parameters.surfaceRoughness + 0.10, 0.72, 0.92)
          : profile === 'mushroom-stipe'
            ? clamp(recipe.parameters.surfaceRoughness * 0.92, 0.56, 0.84)
            : Math.max(0.82, recipe.parameters.surfaceRoughness)
        : slot === 'petals'
          ? profile === 'produce-flesh'
            ? clamp(recipe.parameters.surfaceRoughness * 0.72, 0.26, 0.54)
            : profile === 'produce-rotten' || profile === 'cotton-fiber'
              ? 0.92
              : profile === 'mushroom-cap'
                ? clamp(recipe.parameters.surfaceRoughness, 0.34, 0.84)
                : profile === 'bracket-fungus'
                  ? 0.84
                  : profile === 'grass-plume'
                    ? clamp(recipe.parameters.surfaceRoughness + 0.14, 0.78, 0.95)
                    : profile === 'berry-skin'
                      ? clamp(recipe.parameters.surfaceRoughness * 0.90, 0.34, 0.54)
                      : Math.max(0.76, recipe.parameters.surfaceRoughness + 0.16)
          : slot === 'foliage'
          ? profile === 'moss-velvet'
            ? 0.92
            : profile === 'velvet-sage'
              ? 0.84
              : profile === 'dried-leaf'
                ? 0.82
                : profile === 'succulent-wax'
                  ? clamp(recipe.parameters.surfaceRoughness, 0.48, 0.66)
                  : profile === 'sansevieria-band'
                    ? clamp(recipe.parameters.surfaceRoughness, 0.44, 0.60)
                    : profile === 'cactus-skin'
                      ? 0.64
                      : profile === 'grass-blade'
                        ? clamp(recipe.parameters.surfaceRoughness * 0.94, 0.50, 0.86)
                        : clamp(recipe.parameters.surfaceRoughness * 0.92, 0.44, 0.82)
          : profile === 'produce-rotten'
            ? clamp(Math.max(0.84, recipe.parameters.surfaceRoughness + 0.22), 0.82, 0.97)
            : profile === 'cotton-fiber'
              ? 0.92
              : profile === 'stone-ruin'
                ? 0.88
                : profile === 'citrus-peel'
              ? clamp(recipe.parameters.surfaceRoughness * 0.94, 0.34, 0.58)
              : profile === 'cattail-velvet'
                ? 0.93
                : profile === 'rhizome-skin'
                  ? clamp(recipe.parameters.surfaceRoughness + 0.12, 0.68, 0.86)
                  : profile === 'tuber-bark'
                    ? clamp(Math.max(0.76, recipe.parameters.surfaceRoughness), 0.74, 0.94)
                    : profile === 'artichoke-bract'
                      ? clamp(recipe.parameters.surfaceRoughness, 0.64, 0.84)
                      : profile === 'succulent-wax'
                        ? clamp(recipe.parameters.surfaceRoughness, 0.48, 0.66)
                        : profile === 'sansevieria-band'
                          ? clamp(recipe.parameters.surfaceRoughness, 0.44, 0.60)
                          : profile === 'brassica-curd'
                            ? clamp(Math.max(0.84, recipe.parameters.surfaceRoughness), 0.82, 0.96)
                            : profile === 'corn-kernel'
                              ? clamp(recipe.parameters.surfaceRoughness * 0.92, 0.44, 0.62)
                              : profile === 'vegetable-skin'
                                ? clamp(recipe.parameters.surfaceRoughness, 0.56, 0.78)
                                : profile === 'berry-skin'
                                  ? clamp(recipe.parameters.surfaceRoughness * 0.90, 0.34, 0.54)
                                  : profile === 'melon-rind'
                                    ? clamp(recipe.parameters.surfaceRoughness, 0.56, 0.78)
                                    : profile === 'pineapple-skin'
                                      ? clamp(recipe.parameters.surfaceRoughness, 0.58, 0.84)
                                      : profile === 'grass-plume'
                                        ? clamp(recipe.parameters.surfaceRoughness + 0.12, 0.76, 0.94)
                                        : profile === 'floral-disc'
                                          ? clamp(recipe.parameters.surfaceRoughness + 0.18, 0.74, 0.90)
                                          : recipe.parameters.surfaceRoughness;
  const subKey =
    profile.startsWith('wood-') || profile === 'mushroom-cap'
      ? (recipe.parameters.subType ?? 'default')
      : recipe.category === 'produce'
        ? (recipe.parameters.ripeness ?? 'ripe')
        : 'std';
  const key = `prop-pbr:v15:${size}:${profile}:${subKey}:${rough.toFixed(2)}`;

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
        let cr = 0.95;
        let cg = 0.95;
        let cb = 0.95;
        let rVal = rough;
        let aoVal = 0.92;

        if (profile === 'wood-bark-oak') {
          // AAA domain-warped furrowed woodland bark plates + cross fissures + bast fibers + pale lichen/moss flecks
          const warpU = (fbmTile(u, v, 4, 4, 101, 3) - 0.5) * 0.14;
          const warpV = (fbmTile(u, v, 4, 4, 211, 3) - 0.5) * 0.08;
          const wu = u + warpU;
          const wv = v + warpV;
          const primaryRidge = ridgedTile(wu, wv, 11, 3, 311, 4);
          const secondaryPlate = fbmTile(wu, wv, 22, 6, 419, 3);
          const crossCrack = ridgedTile(wu, wv, 12, 16, 521, 2);
          const microFiber = samplePeriodicNoise(wu, wv, 54, 14, 631);
          const lichenNoise = fbmTile(u, v, 9, 9, 733, 3);

          const plate = Math.pow(clamp(primaryRidge, 0, 1), 1.25);
          const crackMask = smoothstep(0.14, 0.52, crossCrack);
          h = clamp(plate * (0.74 + 0.26 * secondaryPlate) * (0.76 + 0.24 * crackMask) + (microFiber - 0.5) * 0.12, 0, 1);
          const crevice = 1 - smoothstep(0.14, 0.58, h);
          const ridgeTop = smoothstep(0.54, 0.90, h);
          const lichen = ridgeTop * smoothstep(0.64, 0.86, lichenNoise);

          // Rich warm-ridge to cool-dark-crevice RGB modulation (preserves vertex color hue while adding realism!)
          const baseVal = 0.44 + h * 0.58;
          cr = baseVal * (1.03 - crevice * 0.14 + ridgeTop * 0.04) * (1 - lichen * 0.18) + lichen * 0.19;
          cg = baseVal * (0.98 - crevice * 0.10) * (1 - lichen * 0.12) + lichen * 0.22;
          cb = baseVal * (0.91 + crevice * 0.06) * (1 - lichen * 0.16) + lichen * 0.17;
          rVal = clamp(0.84 + crevice * 0.13 - ridgeTop * 0.08 + (0.5 - microFiber) * 0.08, 0.68, 0.98);
          aoVal = clamp(0.38 + h * 0.62 - crevice * 0.14, 0.28, 1);
        } else if (profile === 'wood-bark-birch') {
          // Authentic papery silver-white birch bark with dark horizontal lenticel dashes & curling amber peel bands
          const warpU = (fbmTile(u, v, 3, 5, 113, 3) - 0.5) * 0.09;
          const warpV = (fbmTile(u, v, 4, 4, 227, 2) - 0.5) * 0.05;
          const paperGrain = fbmTile(u + warpU, v + warpV, 6, 26, 307, 3);
          const peelBand = ridgedTile(u, v + warpV * 0.4, 3, 14, 409, 2);
          const lenticelRaw = samplePeriodicNoise(u + warpU * 0.35, v, 8, 56, 503);
          const lenticel = smoothstep(0.76, 0.90, lenticelRaw);
          const darkKnot = smoothstep(0.76, 0.93, fbmTile(u, v, 5, 7, 613, 3));
          const finePaper = samplePeriodicNoise(u, v, 36, 78, 719);

          h = clamp(0.76 + (paperGrain - 0.5) * 0.16 + peelBand * 0.10 - lenticel * 0.42 - darkKnot * 0.34 + (finePaper - 0.5) * 0.06, 0, 1);
          const darkMark = clamp(lenticel * 0.88 + darkKnot * 0.78, 0, 1);
          const amberPeel = smoothstep(0.70, 0.92, peelBand) * (1 - darkMark);

          cr = (0.98 - darkMark * 0.72) * (1 - amberPeel * 0.10) + amberPeel * 0.08;
          cg = (0.97 - darkMark * 0.74) * (1 - amberPeel * 0.22) + amberPeel * 0.04;
          cb = (0.94 - darkMark * 0.76) * (1 - amberPeel * 0.36);
          rVal = clamp(0.62 + darkMark * 0.28 + amberPeel * 0.12 + (0.5 - finePaper) * 0.06, 0.48, 0.95);
          aoVal = clamp(0.55 + h * 0.45 - darkMark * 0.22, 0.36, 1);
        } else if (profile === 'wood-bark-pine') {
          // Flaky scaly reddish-cinnamon conifer bark plates with deep dark vertical-jigsaw crevices
          const warpU = (fbmTile(u, v, 5, 4, 131, 3) - 0.5) * 0.13;
          const warpV = (fbmTile(u, v, 4, 5, 241, 3) - 0.5) * 0.10;
          const wu = u + warpU;
          const wv = v + warpV;
          const scales = ridgedTile(wu, wv, 10, 6, 331, 3);
          const flakes = fbmTile(wu, wv, 18, 12, 439, 3);
          const fiber = samplePeriodicNoise(wu, wv, 48, 16, 557);

          const plateMask = smoothstep(0.24, 0.62, scales);
          h = clamp(0.18 + plateMask * 0.64 + (flakes - 0.5) * 0.18 + (fiber - 0.5) * 0.08, 0, 1);
          const crevice = 1 - plateMask;
          cr = 0.42 + plateMask * 0.62 + (flakes - 0.5) * 0.12;
          cg = 0.36 + plateMask * 0.54 + (flakes - 0.5) * 0.09;
          cb = 0.32 + plateMask * 0.46 + (flakes - 0.5) * 0.07;
          rVal = clamp(0.84 + crevice * 0.12 - plateMask * 0.06, 0.70, 0.98);
          aoVal = clamp(0.36 + h * 0.64, 0.26, 1);
        } else if (profile === 'wood-bark-driftwood') {
          // Sun-bleached weathered coastal driftwood with deep longitudinal dry checks and silky silver ridges
          const warpU = (fbmTile(u, v, 3, 6, 151, 3) - 0.5) * 0.11;
          const wu = u + warpU;
          const grain = ridgedTile(wu, v, 18, 3, 367, 4);
          const split = smoothstep(0.18, 0.04, grain);
          const fiber = samplePeriodicNoise(wu, v, 64, 12, 577);
          const bleach = fbmTile(u, v, 7, 5, 683, 3);

          h = clamp(0.26 + grain * 0.64 - split * 0.30 + (fiber - 0.5) * 0.10, 0, 1);
          const val = 0.52 + h * 0.50 + (bleach - 0.5) * 0.12;
          cr = val * (0.98 - split * 0.28);
          cg = val * (0.98 - split * 0.26);
          cb = val * (1.02 - split * 0.20);
          rVal = clamp(0.76 + split * 0.20 - (bleach - 0.5) * 0.12, 0.60, 0.98);
          aoVal = clamp(0.42 + h * 0.58 - split * 0.20, 0.28, 1);
        } else if (profile === 'wood-bamboo') {
          // Smooth waxy bamboo culm epidermis with fine vertical vascular fibers & glossy silica sheen
          const fibers = fbmTile(u, v, 42, 4, 401, 3);
          const fine = samplePeriodicNoise(u, v, 96, 8, 509);
          const speckle = fbmTile(u, v, 14, 14, 619, 2);
          const nodeBand = Math.exp(-Math.pow(((v * 2) % 1 - 0.5) / 0.06, 2));

          h = clamp(0.54 + (fibers - 0.5) * 0.16 + (fine - 0.5) * 0.08 - nodeBand * 0.20, 0, 1);
          const base = 0.92 + (fibers - 0.5) * 0.10 + (speckle - 0.5) * 0.06 - nodeBand * 0.18;
          cr = base * 1.01;
          cg = base * 1.02;
          cb = base * 0.94;
          rVal = clamp(0.36 + nodeBand * 0.38 + (0.5 - fibers) * 0.10, 0.28, 0.82);
          aoVal = clamp(0.84 + h * 0.16 - nodeBand * 0.18, 0.64, 1);
        } else if (profile === 'wood-endgrain') {
          // Authentic circular heartwood/sapwood concentric annual growth rings + medullary rays + drying check cracks!
          const dx = (u - 0.5) * 2;
          const dy = (v - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const warp = (fbmTile(u, v, 5, 5, 701, 3) - 0.5) * 0.075;
          const rWarped = rad + warp * (0.4 + 0.6 * rad);
          // Asymmetric sawtooth annual growth rings (sharp latewood band -> lighter earlywood)
          const ringPhase = (rWarped * 15.5) % 1;
          const latewood = smoothstep(0.66, 0.94, ringPhase) * (1 - smoothstep(0.94, 1.0, ringPhase));
          const rays = Math.pow(0.5 + 0.5 * Math.cos(ang * 42 + warp * 8), 8) * clamp(rad * 1.4, 0, 1);
          const checkCrackA = smoothstep(0.036, 0.008, Math.abs(Math.sin(ang * 1.5 + 0.45))) * smoothstep(0.08, 0.22, rad) * smoothstep(0.92, 0.72, rad);
          const checkCrackB = smoothstep(0.028, 0.006, Math.abs(Math.sin(ang * 2.5 - 1.15))) * smoothstep(0.28, 0.42, rad) * smoothstep(0.88, 0.68, rad);
          const crack = clamp(checkCrackA + checkCrackB, 0, 1);
          const woodFiber = fbmTile(u, v, 24, 24, 727, 3);
          const pithHeart = smoothstep(0.56, 0.12, rWarped);

          h = clamp(0.58 - latewood * 0.18 - rays * 0.08 - crack * 0.54 + (woodFiber - 0.5) * 0.22, 0, 1);
          const tone = (0.98 - latewood * 0.24 - pithHeart * 0.14 - rays * 0.08 + (woodFiber - 0.5) * 0.12) * (1 - crack * 0.62);
          cr = tone * (1.03 - pithHeart * 0.04);
          cg = tone * (0.98 - latewood * 0.05);
          cb = tone * (0.90 - latewood * 0.08);
          rVal = clamp(0.82 + latewood * 0.08 + crack * 0.14 + (0.5 - woodFiber) * 0.10, 0.72, 0.98);
          aoVal = clamp(0.76 + h * 0.24 - crack * 0.46, 0.24, 1);
        } else if (profile === 'moss-velvet') {
          // Dense fuzzy cellular bryophyte moss cushion with tiny gametophyte tufts & deep emerald crevices
          const clump = fbmTile(u, v, 7, 7, 809, 3);
          const tuft = ridgedTile(u, v, 26, 26, 821, 3);
          const microFuzz = samplePeriodicNoise(u, v, 72, 72, 829);
          const sporeTip = smoothstep(0.68, 0.92, tuft * clump * 1.4);

          h = clamp(clump * 0.42 + tuft * 0.42 + microFuzz * 0.16, 0, 1);
          const crevice = 1 - smoothstep(0.22, 0.68, h);
          const val = 0.54 + h * 0.54;
          cr = val * (0.92 - crevice * 0.22 + sporeTip * 0.18);
          cg = val * (1.04 - crevice * 0.12 + sporeTip * 0.14);
          cb = val * (0.76 - crevice * 0.16);
          rVal = clamp(0.88 + crevice * 0.09 + (0.5 - microFuzz) * 0.06, 0.84, 0.98);
          aoVal = clamp(0.42 + h * 0.58 - crevice * 0.16, 0.30, 1);
        } else if (profile === 'bracket-fungus') {
          // Concentric silky Trametes / Turkey-Tail bands running across v (base -> outer rim) with fine radial fibrils
          const warp = (fbmTile(u, v, 8, 6, 853, 2) - 0.5) * 0.07;
          const bands = Math.sin((v + warp) * Math.PI * 12) * 0.5 + 0.5;
          const fineBand = Math.sin((v + warp) * Math.PI * 28) * 0.5 + 0.5;
          const radialFibers = fbmTile(u, v, 44, 6, 863, 3);
          const marginRim = smoothstep(0.82, 0.98, v);

          h = clamp(0.46 + bands * 0.26 + fineBand * 0.10 + (radialFibers - 0.5) * 0.18 + marginRim * 0.10, 0, 1);
          const shade = 0.66 + bands * 0.30 + (radialFibers - 0.5) * 0.12 + marginRim * 0.14;
          cr = shade * (1.03 - (1 - bands) * 0.06);
          cg = shade * (0.97 - (1 - bands) * 0.10);
          cb = shade * (0.88 - (1 - bands) * 0.14 + marginRim * 0.12);
          rVal = clamp(0.76 + (1 - bands) * 0.14 + (0.5 - radialFibers) * 0.08, 0.66, 0.94);
          aoVal = clamp(0.68 + h * 0.32, 0.52, 1);
        } else if (profile === 'mushroom-stipe') {
          // Silky longitudinal fibrous fungal hyphae (NEVER muddy tree bark!) with subtle vertical striations & chalky sheen
          const warp = (fbmTile(u, v, 6, 6, 881, 2) - 0.5) * 0.05;
          const hyphae = fbmTile(u + warp, v, 28, 5, 887, 3);
          const silkFiber = samplePeriodicNoise(u + warp, v, 68, 12, 907);
          const ringFlake = fbmTile(u, v, 10, 16, 919, 2);

          h = clamp(0.50 + (hyphae - 0.5) * 0.28 + (silkFiber - 0.5) * 0.14 + (ringFlake - 0.5) * 0.10, 0, 1);
          const shade = 0.84 + (hyphae - 0.5) * 0.18 + (silkFiber - 0.5) * 0.08 + (ringFlake - 0.5) * 0.08;
          cr = shade * 1.01;
          cg = shade * 0.99;
          cb = shade * 0.95;
          rVal = clamp(0.66 + (0.5 - hyphae) * 0.16 + (0.5 - silkFiber) * 0.08, 0.52, 0.86);
          aoVal = clamp(0.74 + h * 0.26, 0.58, 1);
        } else if (profile === 'mushroom-cap') {
          // Lifelike organic fungal cuticle: radial silky margin striations, subtle cuticle mottling & natural dewy-to-matte sheen!
          const dx = (u - 0.5) * 2;
          const dy = (v - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const warp = (fbmTile(u, v, 5, 5, 271, 3) - 0.5) * 0.12;
          const mottle = fbmTile(u + warp * 0.4, v + warp * 0.4, 7, 7, 281, 3);
          const finePores = fbmTile(u, v, 22, 22, 293, 3);
          const micro = samplePeriodicNoise(u, v, 56, 56, 307);
          const marginStriation =
            Math.sin(ang * 48 + warp * 12) * 0.5 + 0.5;
          const striationMask = smoothstep(0.58, 0.94, rad);

          h = clamp(
            0.50
              + (mottle - 0.5) * 0.26
              + (finePores - 0.5) * 0.16
              + (micro - 0.5) * 0.08
              + (marginStriation - 0.5) * 0.16 * striationMask,
            0,
            1,
          );
          const shade = 0.86 + (mottle - 0.5) * 0.18 + (finePores - 0.5) * 0.10 + (marginStriation - 0.5) * 0.08 * striationMask;
          // Warm organic specular mottling on fungal cap skin
          cr = shade * (1.02 + (mottle - 0.5) * 0.06);
          cg = shade * (0.98 + (finePores - 0.5) * 0.05);
          cb = shade * (0.94 - (mottle - 0.5) * 0.04);
          // Slightly dewy glossy center, subtly drier/silkier margin
          const dewy = smoothstep(0.95, 0.20, rad) * (0.5 + 0.5 * mottle);
          rVal = clamp(rough - dewy * 0.18 + (0.5 - finePores) * 0.14 + striationMask * 0.08, 0.28, 0.88);
          aoVal = clamp(0.78 + h * 0.22 - striationMask * 0.08, 0.62, 1);
        } else if (profile === 'cactus-skin') {
          // Waxy pebbled desert epidermis with fine stomata pores, dusty glaucous mineral sheen & subtle rib creases
          const macro = fbmTile(u, v, 6, 8, 937, 3);
          const waxPebble = fbmTile(u, v, 26, 26, 947, 3);
          const stomata = samplePeriodicNoise(u, v, 64, 64, 953);
          const poreDip = stomata < 0.14 ? (0.14 - stomata) * 2.4 : 0;
          const dustyBloom = smoothstep(0.45, 0.85, macro);

          h = clamp(0.54 + (macro - 0.5) * 0.20 + (waxPebble - 0.5) * 0.18 - poreDip * 0.24, 0, 1);
          const shade = 0.86 + (waxPebble - 0.5) * 0.14 + dustyBloom * 0.08 - poreDip * 0.08;
          // Subtle cool dusty-glaucous desert epicuticular wax tint
          cr = shade * (0.96 - dustyBloom * 0.03);
          cg = shade * (1.01 + dustyBloom * 0.02);
          cb = shade * (0.98 + dustyBloom * 0.08);
          rVal = clamp(0.56 + dustyBloom * 0.16 + poreDip * 0.20 + (0.5 - waxPebble) * 0.10, 0.42, 0.88);
          aoVal = clamp(0.80 + h * 0.20 - poreDip * 0.16, 0.62, 1);
        } else if (profile === 'lily-pad') {
          // Photorealistic radial branching lily-pad venation + organic undulating ribs + deep chlorophyll mottling + dewdrops!
          const dx = (u - 0.5) * 2;
          const dy = (v - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const warp = (fbmTile(u, v, 5, 5, 307, 3) - 0.5) * 0.24;
          const fineWarp = (fbmTile(u, v, 13, 13, 311, 2) - 0.5) * 0.10;
          const primarySpokes =
            Math.pow(Math.max(0, Math.cos((ang + warp) * 11 + fineWarp * 4)), 22) * clamp(1.02 - rad * 0.30, 0.15, 1);
          const secondarySpokes =
            Math.pow(Math.max(0, Math.cos((ang + warp * 1.3) * 22 + fineWarp * 6)), 18) * smoothstep(0.26, 0.58, rad);
          const tertiaryNet =
            Math.pow(Math.abs(Math.sin(rad * 14 * Math.PI + warp * 9)), 12) * smoothstep(0.16, 0.78, rad);
          const chlorophyll = fbmTile(u, v, 8, 8, 313, 3);
          const cellMicro = fbmTile(u, v, 34, 34, 317, 3);
          const dropCell = samplePeriodicNoise(u, v, 22, 22, 337);
          const dewdrop = smoothstep(0.93, 0.985, dropCell) * smoothstep(0.88, 0.72, rad);
          const bronzeRim = smoothstep(0.76, 0.96, rad) * (0.45 + 0.55 * chlorophyll);

          const veinMask = clamp(primarySpokes * 0.72 + secondarySpokes * 0.44 + tertiaryNet * 0.22, 0, 1);
          h = clamp(0.44 + veinMask * 0.36 + (cellMicro - 0.5) * 0.16 + dewdrop * 0.22, 0, 1);
          // Richer deeper leaf tissue pockets with subtle warm-olive veins (no bright white umbrella stripes!)
          const shade = 0.72 + (chlorophyll - 0.5) * 0.22 + veinMask * 0.14 + (cellMicro - 0.5) * 0.08;
          cr = shade * (0.90 + veinMask * 0.15 + bronzeRim * 0.18) + dewdrop * 0.06;
          cg = shade * (1.02 + veinMask * 0.08 - bronzeRim * 0.12) + dewdrop * 0.06;
          cb = shade * (0.82 - veinMask * 0.10 - bronzeRim * 0.08) + dewdrop * 0.08;
          rVal = clamp((0.44 + veinMask * 0.16 + (0.5 - cellMicro) * 0.10) * (1 - dewdrop * 0.76), 0.12, 0.80);
          aoVal = clamp(0.74 + h * 0.26 - tertiaryNet * 0.10, 0.58, 1);
        } else if (profile === 'dried-leaf') {
          // Crisp weathered autumn/forest-floor dried leaf cuticle with bold dark veins, aging spots & crispy papery relief!
          const distCenter = Math.abs(u - 0.5) * 2;
          const warp = (fbmTile(u, v, 5, 5, 137, 3) - 0.5) * 0.22;
          const midrib = Math.exp(-Math.pow(distCenter / (0.052 * (1 - 0.42 * v) + 0.012), 2));
          const veinCoord = v * 9.0 - Math.pow(distCenter, 0.86) * 3.8 + warp;
          const lateralVein = Math.pow(clamp(1 - Math.abs(Math.sin(veinCoord * Math.PI)), 0, 1), 7) * (1 - 0.25 * distCenter);
          const fineRetic = ridgedTile(u, v, 22, 26, 151, 3);
          const crinkle = fbmTile(u, v, 10, 10, 163, 3);
          const fungalSpot = smoothstep(0.70, 0.90, fbmTile(u, v, 14, 14, 179, 2));
          const marginDry = smoothstep(0.74, 0.98, distCenter);

          const veinMask = clamp(midrib * 0.95 + lateralVein * 0.65 + fineRetic * 0.16, 0, 1);
          h = clamp(0.42 + veinMask * 0.36 + (crinkle - 0.5) * 0.24 - fungalSpot * 0.10, 0, 1);
          const shade = (0.86 + (crinkle - 0.5) * 0.20 + veinMask * 0.06) * (1 - fungalSpot * 0.34) * (1 - marginDry * 0.18);
          cr = shade * (1.03 - fungalSpot * 0.12);
          cg = shade * (0.95 - fungalSpot * 0.20 - marginDry * 0.08);
          cb = shade * (0.84 - fungalSpot * 0.22 - marginDry * 0.10);
          rVal = clamp(0.76 + marginDry * 0.14 + fungalSpot * 0.10 + (0.5 - crinkle) * 0.10, 0.68, 0.96);
          aoVal = clamp(0.72 + h * 0.28 - fungalSpot * 0.18, 0.52, 1);
        } else if (profile === 'botanical-leaf') {
          // Photorealistic living botanical leaf cuticle: midrib, curving secondary veins, tertiary cellular net & natural chlorophyll mottling
          const distCenter = Math.abs(u - 0.5) * 2;
          const warp = (fbmTile(u, v, 4, 4, 137, 2) - 0.5) * 0.24;
          const midrib = Math.exp(-Math.pow(distCenter / (0.048 * (1 - 0.45 * v) + 0.011), 2));
          const veinCoord = v * 9.5 - Math.pow(distCenter, 0.88) * 3.8 + warp;
          const lateralVein = Math.pow(clamp(1 - Math.abs(Math.sin(veinCoord * Math.PI)), 0, 1), 6.5) * (1 - 0.30 * distCenter);
          const fineNet = fbmTile(u, v, 20, 26, 151, 3);
          const chlorophyll = fbmTile(u, v, 7, 9, 167, 3);
          const cellular = samplePeriodicNoise(u, v, 56, 56, 173);

          const veinMask = clamp(midrib * 0.92 + lateralVein * 0.58, 0, 1);
          h = clamp(0.45 + veinMask * 0.36 + (fineNet - 0.5) * 0.16 + (cellular - 0.5) * 0.07, 0, 1);
          const shade = 0.84 + (chlorophyll - 0.5) * 0.18 + veinMask * 0.12 + (fineNet - 0.5) * 0.08;
          // Raised veins lean warm pale-chartreuse; lamina shows rich organic chlorophyll depth
          cr = shade * (0.96 + veinMask * 0.10);
          cg = shade * (1.03 + veinMask * 0.06);
          cb = shade * (0.90 - veinMask * 0.06);
          rVal = clamp(rough - 0.10 + veinMask * 0.18 + (0.5 - fineNet) * 0.10, 0.38, 0.88);
          aoVal = clamp(0.78 + h * 0.22 - lateralVein * 0.08, 0.64, 1);
        } else if (profile === 'petal-velvet') {
          // Radiating base-to-tip botanical petal venation + soft papillose velvet epidermis with guaranteed matte roughness (>= 0.72)
          const centerOffset = u - 0.5;
          const fanU = 0.5 + centerOffset / (0.58 + 0.52 * v);
          const veinWarp = (fbmTile(u, v, 5, 6, 193, 2) - 0.5) * 0.045;
          const primaryVeins = Math.pow(0.5 + 0.5 * Math.cos((fanU + veinWarp) * Math.PI * 26), 4);
          const fineStriations = Math.sin((fanU * 54 + veinWarp * 16) * Math.PI) * 0.5 + 0.5;
          const microVelvet = fbmTile(u, v, 18, 32, 199, 3);
          const cellularNap = samplePeriodicNoise(u, v, 64, 64, 203);
          const baseDepth = smoothstep(0.28, 0.0, v);
          const veinMask = clamp(primaryVeins * 0.64 + fineStriations * 0.36, 0, 1);

          h = clamp(0.46 + veinMask * 0.28 + (microVelvet - 0.5) * 0.18 + (cellularNap - 0.5) * 0.08, 0, 1);
          const shade = 0.88 + veinMask * 0.10 + (microVelvet - 0.5) * 0.08 - baseDepth * 0.07;
          // Warm delicate translucent-feeling tint on raised veins, subtle cool shadow in troughs
          cr = shade * (1.02 + veinMask * 0.03 - baseDepth * 0.02);
          cg = shade * (0.99 + veinMask * 0.01);
          cb = shade * (0.96 - veinMask * 0.03 + baseDepth * 0.02);
          rVal = clamp(Math.max(0.74, rough) + (0.5 - veinMask) * 0.08 + (0.5 - cellularNap) * 0.05, 0.72, 0.96);
          aoVal = clamp(0.82 + h * 0.18 - baseDepth * 0.12, 0.66, 1);
        } else if (profile === 'herbaceous-stem') {
          // Smooth green herbaceous flower stem epidermis: fine vertical vascular fibers, slight waxy cuticle & subtle pale fuzz
          const warp = (fbmTile(u, v, 4, 5, 241, 2) - 0.5) * 0.035;
          const ribs = Math.sin((u + warp) * Math.PI * 28) * 0.5 + 0.5;
          const vascular = fbmTile(u + warp, v, 24, 5, 251, 3);
          const fuzz = samplePeriodicNoise(u, v, 64, 18, 257);
          const mottle = fbmTile(u, v, 7, 7, 263, 2);

          h = clamp(0.48 + (ribs - 0.5) * 0.24 + (vascular - 0.5) * 0.22 + (fuzz - 0.5) * 0.08, 0, 1);
          const shade = 0.86 + (ribs - 0.5) * 0.10 + (vascular - 0.5) * 0.12 + (mottle - 0.5) * 0.08;
          cr = shade * (0.97 + (mottle - 0.5) * 0.05);
          cg = shade * (1.03 + (ribs - 0.5) * 0.04);
          cb = shade * (0.91 - (mottle - 0.5) * 0.04);
          rVal = clamp(rough + (0.5 - ribs) * 0.10 + (0.5 - fuzz) * 0.06, 0.48, 0.80);
          aoVal = clamp(0.76 + h * 0.24, 0.60, 1);
        } else if (profile === 'floral-disc') {
          // Concentric phyllotactic seed-disc / pollen-cushion micro-relief for sunflower heads, daisy discs & anthers
          const dx = (u - 0.5) * 2;
          const dy = (v - 0.5) * 2;
          const rad = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const warp = (fbmTile(u, v, 8, 8, 379, 2) - 0.5) * 0.14;
          // Crossing Fibonacci-like spiral parastichies (13 CW + 21 CCW) creating authentic achene pockets
          const spiralA = Math.sin(ang * 13 + rad * 26 + warp * 8) * 0.5 + 0.5;
          const spiralB = Math.sin(-ang * 21 + rad * 34 - warp * 8) * 0.5 + 0.5;
          const achene = Math.pow(clamp(spiralA * spiralB * 1.45, 0, 1), 0.72);
          const pollenGrain = samplePeriodicNoise(u, v, 58, 58, 389);
          const ringZone = smoothstep(0.28, 0.78, rad) * (1 - smoothstep(0.86, 1.0, rad));

          h = clamp(0.24 + achene * 0.56 + (pollenGrain - 0.5) * 0.18 + ringZone * 0.08, 0, 1);
          const pocket = 1 - smoothstep(0.26, 0.68, achene);
          const shade = 0.62 + h * 0.48 - pocket * 0.18;
          // Warm golden-amber pollen dust on raised florets, rich dark shadow in achene crevices
          cr = shade * (1.06 + ringZone * 0.08 - pocket * 0.08);
          cg = shade * (0.98 + ringZone * 0.04 - pocket * 0.10);
          cb = shade * (0.82 - ringZone * 0.08 + pocket * 0.04);
          rVal = clamp(0.76 + pocket * 0.18 + (0.5 - pollenGrain) * 0.08, 0.68, 0.96);
          aoVal = clamp(0.46 + achene * 0.54 - pocket * 0.14, 0.30, 1);
        } else if (profile === 'grass-blade') {
          // Authentic monocot parallel longitudinal venation: crisp pale keel midrib + fine parallel vascular ribs + organic silica micro-mottling
          const distCenter = Math.abs(u - 0.5) * 2;
          const warp = (fbmTile(u, v, 3, 6, 421, 2) - 0.5) * 0.025;
          const midrib = Math.exp(-Math.pow(distCenter / 0.075, 2));
          const parallelRibs = Math.pow(0.5 + 0.5 * Math.cos((u + warp) * Math.PI * 26), 2.4);
          const fineFibers = Math.sin((u + warp * 0.6) * Math.PI * 64) * 0.5 + 0.5;
          const longitudinalMottle = fbmTile(u, v, 6, 12, 433, 3);
          const silicaGrain = samplePeriodicNoise(u, v, 48, 36, 443);
          const marginEdge = smoothstep(0.84, 0.99, distCenter);

          const veinMask = clamp(midrib * 0.92 + parallelRibs * 0.46 + fineFibers * 0.14, 0, 1);
          h = clamp(0.42 + midrib * 0.32 + parallelRibs * 0.22 + (longitudinalMottle - 0.5) * 0.14 + (silicaGrain - 0.5) * 0.06, 0, 1);
          const shade = 0.84 + veinMask * 0.14 + (longitudinalMottle - 0.5) * 0.14 - marginEdge * 0.06;
          // Raised midrib & vascular veins lean subtle pale straw-chartreuse; intercostal lamina stays rich & saturated
          cr = shade * (0.98 + midrib * 0.11 + parallelRibs * 0.04);
          cg = shade * (1.03 + midrib * 0.08 + parallelRibs * 0.03);
          cb = shade * (0.92 - midrib * 0.04 + marginEdge * 0.03);
          rVal = clamp(rough - 0.06 + (1 - parallelRibs) * 0.12 + midrib * 0.10 + (0.5 - silicaGrain) * 0.06, 0.44, 0.90);
          aoVal = clamp(0.76 + h * 0.24 - (1 - parallelRibs) * 0.08, 0.58, 1);
        } else if (profile === 'grass-culm') {
          // Fibrous jointed grass culms & papery dry basal leaf sheaths with longitudinal straw ribs & node rings
          const warp = (fbmTile(u, v, 4, 6, 457, 2) - 0.5) * 0.035;
          const strawRibs = Math.pow(0.5 + 0.5 * Math.cos((u + warp) * Math.PI * 30), 2.0);
          const fiber = fbmTile(u + warp, v, 26, 7, 461, 3);
          const nodeRing = Math.exp(-Math.pow(((v * 3.0) % 1 - 0.5) / 0.055, 2));
          const drySpeck = samplePeriodicNoise(u, v, 52, 24, 467);

          h = clamp(0.46 + (strawRibs - 0.5) * 0.30 + (fiber - 0.5) * 0.22 - nodeRing * 0.16 + (drySpeck - 0.5) * 0.08, 0, 1);
          const shade = 0.78 + (strawRibs - 0.5) * 0.16 + (fiber - 0.5) * 0.16 - nodeRing * 0.16;
          cr = shade * (1.04 - nodeRing * 0.06);
          cg = shade * (0.98 - nodeRing * 0.08);
          cb = shade * (0.86 - nodeRing * 0.04);
          rVal = clamp(rough + (0.5 - strawRibs) * 0.10 + nodeRing * 0.10 + (0.5 - drySpeck) * 0.06, 0.68, 0.96);
          aoVal = clamp(0.66 + h * 0.34 - nodeRing * 0.18, 0.44, 1);
        } else if (profile === 'grass-plume') {
          // Silky feathery pampas/foxtail barbules & chaff panicle hairs radiating gently upward along v (strictly matte, zero plastic shine)
          const fanU = 0.5 + (u - 0.5) / (0.64 + 0.46 * v);
          const warp = (fbmTile(u, v, 6, 8, 479, 2) - 0.5) * 0.055;
          const silkyBarbules = Math.pow(0.5 + 0.5 * Math.cos((fanU + warp) * Math.PI * 44), 1.8);
          const fluffCloud = fbmTile(u, v, 14, 18, 487, 3);
          const fineHair = samplePeriodicNoise(u + warp, v, 72, 36, 491);
          const baseWarmth = smoothstep(0.32, 0.0, v);

          h = clamp(0.38 + silkyBarbules * 0.34 + (fluffCloud - 0.5) * 0.24 + (fineHair - 0.5) * 0.12, 0, 1);
          const shade = 0.84 + silkyBarbules * 0.14 + (fluffCloud - 0.5) * 0.12 - baseWarmth * 0.09;
          cr = shade * (1.03 + baseWarmth * 0.03);
          cg = shade * (1.00 + baseWarmth * 0.01);
          cb = shade * (0.94 - baseWarmth * 0.05);
          rVal = clamp(Math.max(0.78, rough) + (0.5 - silkyBarbules) * 0.10 + (0.5 - fineHair) * 0.06, 0.76, 0.97);
          aoVal = clamp(0.68 + h * 0.32 - baseWarmth * 0.12, 0.46, 1);
        } else if (profile === 'cattail-velvet') {
          // Ultra-dense plush Typha cigar velvet micro-nap: deep fuzzy cellular fuzz, subtle longitudinal seam creases & matte roughness >= 0.88
          const macroFuzz = fbmTile(u, v, 14, 18, 503, 3);
          const microNap = ridgedTile(u, v, 38, 42, 509, 3);
          const velvetPore = samplePeriodicNoise(u, v, 84, 84, 521);
          const longitudinalPack = Math.sin(u * Math.PI * 24 + (macroFuzz - 0.5) * 3.0) * 0.5 + 0.5;

          h = clamp(0.30 + microNap * 0.42 + macroFuzz * 0.20 + velvetPore * 0.14 + (longitudinalPack - 0.5) * 0.08, 0, 1);
          const crevice = 1 - smoothstep(0.24, 0.68, h);
          const shade = 0.64 + h * 0.42 - crevice * 0.12;
          // Rich warm velvety cocoa-umber depth (eliminates any smooth plastic hotdog sheen!)
          cr = shade * (1.05 - crevice * 0.08);
          cg = shade * (0.95 - crevice * 0.10);
          cb = shade * (0.84 - crevice * 0.06);
          rVal = clamp(0.89 + crevice * 0.08 + (0.5 - velvetPore) * 0.05, 0.88, 0.99);
          aoVal = clamp(0.46 + h * 0.54 - crevice * 0.14, 0.30, 1);
        } else if (profile === 'brassica-curd') {
          // Dense matte broccoli & cauliflower micro-bud bead clusters (strictly matte 0.82-0.96, crisp granular AO & relief)
          const budGridU = u * 26 + (fbmTile(u, v, 6, 6, 541, 2) - 0.5) * 1.4;
          const budGridV = v * 26 + (fbmTile(u, v, 6, 6, 547, 2) - 0.5) * 1.4;
          const cellX = ((budGridU % 1) + 1) % 1 - 0.5;
          const cellY = ((budGridV % 1) + 1) % 1 - 0.5;
          const budDome = clamp(1 - Math.hypot(cellX, cellY) * 2.15, 0, 1);
          const budBead = Math.pow(budDome, 0.72);
          const fineCluster = ridgedTile(u, v, 24, 24, 557, 3);
          const microGranule = samplePeriodicNoise(u, v, 72, 72, 563);

          h = clamp(0.18 + budBead * 0.46 + fineCluster * 0.24 + microGranule * 0.14, 0, 1);
          const crevice = 1 - smoothstep(0.16, 0.64, h);
          const shade = 0.70 + h * 0.36 - crevice * 0.14;
          cr = shade * (0.98 + budBead * 0.04);
          cg = shade * (1.01 + budBead * 0.03);
          cb = shade * (0.95 - crevice * 0.05);
          rVal = clamp(0.84 + crevice * 0.10 + (0.5 - microGranule) * 0.06, 0.82, 0.97);
          aoVal = clamp(0.44 + h * 0.56 - crevice * 0.14, 0.30, 1);
        } else if (profile === 'corn-kernel') {
          // Crisp longitudinal & transverse rounded corn kernel rows with dimpled seams and fresh satin sheen
          const rowWarp = (fbmTile(u, v, 4, 4, 571, 2) - 0.5) * 0.018;
          const ku = (((u + rowWarp) * 16) % 1 + 1) % 1 - 0.5;
          const kv = (((v + rowWarp * 0.5) * 22) % 1 + 1) % 1 - 0.5;
          // Rounded pillow kernel silhouette (slightly wider along circumferential u than vertical v)
          const radial = Math.hypot(ku * 1.85, kv * 2.05);
          const pillow = clamp(1 - radial * radial, 0, 1);
          const kernelDome = Math.pow(pillow, 0.58);
          const crownDimple = Math.exp(-Math.pow(radial / 0.28, 2)) * 0.08;
          const sheenMottle = fbmTile(u, v, 10, 14, 577, 2);

          h = clamp(0.14 + kernelDome * 0.78 - crownDimple + (sheenMottle - 0.5) * 0.08, 0, 1);
          const seam = 1 - smoothstep(0.08, 0.36, kernelDome);
          const shade = 0.76 + kernelDome * 0.30 - seam * 0.18 + (sheenMottle - 0.5) * 0.06;
          cr = shade * (1.03 - seam * 0.05);
          cg = shade * (1.00 - seam * 0.08);
          cb = shade * (0.91 - seam * 0.04);
          rVal = clamp(0.45 + seam * 0.34 + (0.5 - sheenMottle) * 0.08, 0.40, 0.86);
          aoVal = clamp(0.48 + kernelDome * 0.52 - seam * 0.16, 0.32, 1);
        } else if (profile === 'vegetable-skin') {
          // Organic satin-matte skin for cabbage heads, carrots, beets, onions & garlic: soft warped mottling + delicate veins (no corduroy banding)
          const warpU = (fbmTile(u, v, 5, 5, 587, 3) - 0.5) * 0.14;
          const warpV = (fbmTile(u, v, 5, 5, 593, 3) - 0.5) * 0.14;
          const skinMottle = fbmTile(u + warpU * 0.5, v + warpV * 0.5, 9, 9, 599, 3);
          const subtleRing = Math.pow(0.5 + 0.5 * Math.cos((v + warpV) * Math.PI * 16), 2.0);
          const subtleVein = Math.pow(0.5 + 0.5 * Math.cos((u + warpU) * Math.PI * 18), 3.0);
          const finePores = samplePeriodicNoise(u, v, 56, 56, 607);

          h = clamp(
            0.48 + (skinMottle - 0.5) * 0.34 + (subtleRing - 0.5) * 0.10 + (subtleVein - 0.5) * 0.12 + (finePores - 0.5) * 0.10,
            0,
            1,
          );
          const shade = 0.90 + (skinMottle - 0.5) * 0.14 + (subtleVein - 0.5) * 0.06 + (subtleRing - 0.5) * 0.04;
          cr = shade * 1.02;
          cg = shade * 0.99;
          cb = shade * 0.97;
          rVal = clamp(rough + (0.5 - skinMottle) * 0.10 + (0.5 - finePores) * 0.06, 0.56, 0.84);
          aoVal = clamp(0.80 + h * 0.20, 0.62, 1);
        } else if (profile === 'berry-skin') {
          // Juicy dimpled berry skin with recessed achene seed craters & subtle taut satin highlights
          const jitterU = (fbmTile(u, v, 5, 5, 613, 2) - 0.5) * 0.035;
          const jitterV = (fbmTile(u, v, 5, 5, 617, 2) - 0.5) * 0.035;
          const su = (u + jitterU) * 14;
          const sv = (v + jitterV) * 12;
          const rowShift = Math.floor(sv) % 2 === 0 ? 0 : 0.5;
          const cellX = (((su + rowShift) % 1) + 1) % 1 - 0.5;
          const cellY = ((sv % 1) + 1) % 1 - 0.5;
          const dCrater = Math.hypot(cellX * 1.9, cellY * 2.25);
          const crater = smoothstep(0.62, 0.16, dCrater);
          const achenePip = smoothstep(0.24, 0.04, dCrater);
          const skinMottle = fbmTile(u, v, 9, 9, 619, 3);
          const micro = samplePeriodicNoise(u, v, 54, 54, 631);

          h = clamp(0.66 - crater * 0.34 + achenePip * 0.24 + (skinMottle - 0.5) * 0.12 + (micro - 0.5) * 0.06, 0, 1);
          const shade = 0.92 + (skinMottle - 0.5) * 0.12 - crater * 0.14 + achenePip * 0.18;
          // Recessed dimple deepens berry color; tiny seed pip leans warm straw-gold
          cr = shade * (1.03 + achenePip * 0.14 - crater * 0.04);
          cg = shade * (0.98 + achenePip * 0.12 - crater * 0.08);
          cb = shade * (0.95 - achenePip * 0.06 - crater * 0.04);
          rVal = clamp(rough - (1 - crater) * 0.10 + crater * 0.22 + achenePip * 0.16, 0.26, 0.86);
          aoVal = clamp(0.84 - crater * 0.34 + achenePip * 0.22, 0.44, 1);
        } else if (profile === 'melon-rind') {
          // Organic corky netted cantaloupe/melon reticulation + subtle waxy rind pores (strictly satin-matte, zero mirror sheen)
          const warpU = (fbmTile(u, v, 6, 6, 641, 3) - 0.5) * 0.12;
          const warpV = (fbmTile(u, v, 6, 6, 643, 3) - 0.5) * 0.12;
          const netA = ridgedTile(u + warpU, v + warpV, 16, 16, 647, 3);
          const netB = ridgedTile(u - warpV * 0.6, v + warpU * 0.6, 22, 18, 653, 2);
          const corkNet = smoothstep(0.66, 0.88, clamp(netA * 0.65 + netB * 0.45, 0, 1));
          const rindMottle = fbmTile(u, v, 8, 8, 659, 3);
          const pores = samplePeriodicNoise(u, v, 48, 48, 661);

          h = clamp(0.46 + corkNet * 0.38 + (rindMottle - 0.5) * 0.16 + (pores - 0.5) * 0.08, 0, 1);
          const shade = 0.88 + (rindMottle - 0.5) * 0.14 + corkNet * 0.14;
          cr = shade * (1.02 + corkNet * 0.07);
          cg = shade * (1.00 + corkNet * 0.04);
          cb = shade * (0.94 - corkNet * 0.05);
          rVal = clamp(0.56 + corkNet * 0.28 + (0.5 - rindMottle) * 0.10 + (0.5 - pores) * 0.06, 0.48, 0.92);
          aoVal = clamp(0.74 + h * 0.26 - corkNet * 0.08, 0.52, 1);
        } else if (profile === 'pineapple-skin') {
          // Deep intersecting diagonal hexagonal/diamond bract eyes for pineapple syncarps & scaled pitaya skins
          const warp = (fbmTile(u, v, 5, 5, 673, 2) - 0.5) * 0.03;
          const diagA = Math.sin(((u + warp) * 10 + (v + warp) * 14) * Math.PI);
          const diagB = Math.sin(((u - warp) * 10 - (v + warp) * 14) * Math.PI);
          const diamond = Math.abs(diagA * diagB);
          const eyeBoss = Math.pow(clamp(diamond, 0, 1), 0.55);
          const seam = 1 - smoothstep(0.06, 0.34, eyeBoss);
          const fibrousScale = fbmTile(u, v, 24, 24, 677, 3);
          const fineGrit = samplePeriodicNoise(u, v, 64, 64, 683);

          h = clamp(0.18 + eyeBoss * 0.64 + (fibrousScale - 0.5) * 0.18 + (fineGrit - 0.5) * 0.06, 0, 1);
          const shade = 0.72 + eyeBoss * 0.34 - seam * 0.22 + (fibrousScale - 0.5) * 0.10;
          cr = shade * (1.04 - seam * 0.06);
          cg = shade * (0.98 - seam * 0.10);
          cb = shade * (0.88 - seam * 0.08);
          rVal = clamp(0.58 + seam * 0.28 + (0.5 - fibrousScale) * 0.10, 0.50, 0.94);
          aoVal = clamp(0.42 + eyeBoss * 0.58 - seam * 0.18, 0.26, 1);
        } else if (profile === 'fibrous-pseudostem') {
          // Overlapping fibrous banana leaf-sheath wraps & diamond leaf-scar ringed papaya trunks
          const warpU = (fbmTile(u, v, 4, 4, 691, 2) - 0.5) * 0.06;
          const longFibers = fbmTile(u + warpU, v, 32, 6, 701, 3);
          const fineStrands = samplePeriodicNoise(u + warpU, v, 72, 14, 709);
          const ringWave = (v * 9 + Math.sin(u * Math.PI * 6) * 0.18) % 1;
          const scarLip = Math.exp(-Math.pow((ringWave - 0.5) / 0.085, 2));
          const dryPatch = smoothstep(0.56, 0.84, fbmTile(u, v, 7, 10, 719, 3));

          h = clamp(0.42 + (longFibers - 0.5) * 0.28 + scarLip * 0.32 + (fineStrands - 0.5) * 0.10, 0, 1);
          const shade = 0.72 + (longFibers - 0.5) * 0.18 - scarLip * 0.18 + dryPatch * 0.10;
          cr = shade * (1.03 + dryPatch * 0.08 - scarLip * 0.04);
          cg = shade * (0.99 + dryPatch * 0.02 - scarLip * 0.08);
          cb = shade * (0.86 - dryPatch * 0.08 - scarLip * 0.06);
          rVal = clamp(0.76 + scarLip * 0.14 + dryPatch * 0.08 + (0.5 - fineStrands) * 0.08, 0.64, 0.97);
          aoVal = clamp(0.56 + h * 0.44 - scarLip * 0.20, 0.34, 1);
        } else if (profile === 'succulent-wax') {
          // Powdery-waxy epicuticular bloom (pruina) of Echeveria, Aloe, Agave & Bromeliad rosettes
          const bloom = fbmTile(u, v, 6, 6, 733, 3);
          const cell = samplePeriodicNoise(u, v, 48, 48, 739);
          const longitudinal = fbmTile(u, v, 14, 3, 743, 2);
          const marginDist = Math.abs(u - 0.5) * 2;
          const keel = Math.exp(-Math.pow(marginDist / 0.16, 2)) * 0.08;
          h = clamp(0.48 + (bloom - 0.5) * 0.16 + (longitudinal - 0.5) * 0.10 + (cell - 0.5) * 0.08 + keel, 0, 1);
          const powder = smoothstep(0.32, 0.82, bloom);
          const shade = 0.88 + (bloom - 0.5) * 0.14 + powder * 0.06;
          cr = shade * (0.98 + powder * 0.04);
          cg = shade * (1.01 + powder * 0.03);
          cb = shade * (1.03 + powder * 0.05);
          rVal = clamp(rough * 0.92 + powder * 0.16 + (0.5 - cell) * 0.06, 0.42, 0.78);
          aoVal = clamp(0.82 + h * 0.18, 0.68, 1);
        } else if (profile === 'sansevieria-band') {
          // Iconic horizontal mottled tiger banding on vertical Sansevieria / Dracaena trifasciata swords
          const warpV = (fbmTile(u, v, 5, 10, 751, 3) - 0.5) * 0.14;
          const bandWave = Math.sin((v + warpV) * Math.PI * 18) * 0.5 + 0.5;
          const mottle = fbmTile(u, v, 10, 22, 757, 3);
          const bandMask = smoothstep(0.28, 0.76, bandWave * 0.65 + mottle * 0.35);
          const fineFibers = samplePeriodicNoise(u, v, 56, 8, 761);
          h = clamp(0.48 + (fineFibers - 0.5) * 0.14 + (bandMask - 0.5) * 0.12, 0, 1);
          const shade = 0.72 + bandMask * 0.30 + (fineFibers - 0.5) * 0.05;
          cr = shade * (0.94 + bandMask * 0.08);
          cg = shade * (1.02 + bandMask * 0.04);
          cb = shade * (0.94 + bandMask * 0.10);
          rVal = clamp(0.44 + (1 - bandMask) * 0.12 + (0.5 - fineFibers) * 0.06, 0.36, 0.66);
          aoVal = clamp(0.76 + bandMask * 0.20, 0.62, 1);
        } else if (profile === 'rhizome-skin') {
          // Papery concentric ringed nodes & fibrous scales of fresh ginger & turmeric rhizomes
          const warp = (fbmTile(u, v, 5, 5, 769, 2) - 0.5) * 0.08;
          const rings = (v * 11 + warp * 4) % 1;
          const nodeRidge = Math.exp(-Math.pow((rings - 0.5) / 0.075, 2));
          const fibers = fbmTile(u + warp, v, 28, 8, 773, 3);
          const grit = samplePeriodicNoise(u, v, 52, 24, 787);
          h = clamp(0.44 + (fibers - 0.5) * 0.24 + nodeRidge * 0.36 + (grit - 0.5) * 0.10, 0, 1);
          const shade = 0.80 + (fibers - 0.5) * 0.18 - nodeRidge * 0.22;
          cr = shade * (1.04 - nodeRidge * 0.04);
          cg = shade * (0.98 - nodeRidge * 0.08);
          cb = shade * (0.86 - nodeRidge * 0.10);
          rVal = clamp(0.70 + nodeRidge * 0.16 + (0.5 - grit) * 0.08, 0.58, 0.94);
          aoVal = clamp(0.62 + h * 0.38 - nodeRidge * 0.22, 0.38, 1);
        } else if (profile === 'velvet-sage') {
          // Pebbled reticulated venation & soft silvery downy trichomes of Salvia officinalis leaves
          const pebbles = ridgedTile(u, v, 24, 24, 797, 3);
          const retic = fbmTile(u, v, 14, 14, 809, 3);
          const down = samplePeriodicNoise(u, v, 72, 72, 811);
          const midDist = Math.abs(u - 0.5);
          const midrib = Math.exp(-Math.pow(midDist / 0.036, 2));
          h = clamp(0.42 + pebbles * 0.28 + (retic - 0.5) * 0.16 + midrib * 0.26 + (down - 0.5) * 0.08, 0, 1);
          const frost = 0.08 + down * 0.08;
          const shade = 0.84 + pebbles * 0.14 + midrib * 0.08;
          cr = shade * (0.96 + frost);
          cg = shade * (1.02 + frost * 0.8);
          cb = shade * (0.98 + frost * 1.1);
          rVal = clamp(0.80 + (1 - pebbles) * 0.10 + down * 0.06, 0.72, 0.96);
          aoVal = clamp(0.68 + pebbles * 0.28 + midrib * 0.06, 0.50, 1);
        } else if (profile === 'tuber-bark') {
          // Rough corky-papery cassava root periderm & lenticel ridges with subtle earthy soil crevices
          const warpU = (fbmTile(u, v, 4, 4, 821, 2) - 0.5) * 0.08;
          const corkPlates = ridgedTile(u + warpU, v, 9, 5, 823, 3);
          const horizLenticels = Math.pow(Math.max(0, Math.sin((v * 14 + (fbmTile(u, v, 6, 6, 827, 2) - 0.5) * 0.55) * Math.PI * 2)), 6);
          const grit = samplePeriodicNoise(u, v, 48, 36, 829);
          h = clamp(0.36 + corkPlates * 0.34 + horizLenticels * 0.18 + (grit - 0.5) * 0.14, 0, 1);
          const flakeCrevice = 1 - smoothstep(0.24, 0.66, corkPlates);
          const shade = 0.76 + corkPlates * 0.24 - flakeCrevice * 0.14 + horizLenticels * 0.08;
          cr = shade * (1.05 - flakeCrevice * 0.04);
          cg = shade * (0.96 - flakeCrevice * 0.06);
          cb = shade * (0.86 - flakeCrevice * 0.08);
          rVal = clamp(0.78 + flakeCrevice * 0.14 + (0.5 - grit) * 0.08, 0.72, 0.96);
          aoVal = clamp(0.56 + corkPlates * 0.38 - flakeCrevice * 0.14, 0.36, 1);
        } else if (profile === 'artichoke-bract') {
          // Silvery-sage waxy matte artichoke bract scales & asparagus shoot scales with fine parallel veins
          const striations = Math.sin((u * 26 + (fbmTile(u, v, 4, 4, 839, 2) - 0.5) * 0.35) * Math.PI * 2) * 0.5 + 0.5;
          const bloom = fbmTile(u, v, 10, 10, 853, 3);
          const microWax = samplePeriodicNoise(u, v, 64, 64, 857);
          const bractRim = smoothstep(0.72, 0.96, v);
          h = clamp(0.45 + (striations - 0.5) * 0.24 + (bloom - 0.5) * 0.18 + (microWax - 0.5) * 0.08, 0, 1);
          const shade = 0.86 + (striations - 0.5) * 0.12 + (bloom - 0.5) * 0.10;
          cr = shade * (0.98 + bractRim * 0.06);
          cg = shade * (1.02 - bractRim * 0.08);
          cb = shade * (0.97 + bractRim * 0.08);
          rVal = clamp(0.68 + bloom * 0.14 + (0.5 - striations) * 0.08, 0.58, 0.88);
          aoVal = clamp(0.74 + striations * 0.20 + (1 - bractRim) * 0.06, 0.54, 1);
        } else if (profile === 'citrus-peel') {
          // Authentic citrus flavedo oil-gland micro-dimples + waxy sheen between pores
          const swell = fbmTile(u, v, 5, 5, 863, 3);
          const poreGrid = samplePeriodicNoise(u, v, 36, 36, 877);
          const finePore = samplePeriodicNoise(u, v, 68, 68, 881);
          const dimple = smoothstep(0.32, 0.08, poreGrid) * 0.72 + smoothstep(0.24, 0.05, finePore) * 0.28;
          h = clamp(0.62 + (swell - 0.5) * 0.22 - dimple * 0.42, 0, 1);
          const shade = 0.95 + (swell - 0.5) * 0.09 - dimple * 0.11;
          cr = shade * 1.02;
          cg = shade * 0.99;
          cb = shade * 0.95;
          rVal = clamp(rough * 0.82 + dimple * 0.26 + (0.5 - swell) * 0.08, 0.24, 0.78);
          aoVal = clamp(0.92 - dimple * 0.22, 0.62, 1);
        } else if (profile === 'produce-flesh') {
          // Moist cellular fruit flesh cross-section with radial fibrous grain and juicy highlights
          const dx = u - 0.5;
          const dy = v - 0.5;
          const radial = Math.hypot(dx, dy) * 2;
          const angle = Math.atan2(dy, dx);
          const radialFiber = Math.sin(angle * 18 + fbmTile(u, v, 6, 6, 887, 2) * 3.2) * 0.5 + 0.5;
          const juiceCells = fbmTile(u, v, 24, 24, 907, 3);
          const microSparkle = samplePeriodicNoise(u, v, 72, 72, 911);
          const rimBand = smoothstep(0.78, 0.98, radial);
          h = clamp(0.52 + (juiceCells - 0.5) * 0.24 + (radialFiber - 0.5) * 0.14 + (microSparkle - 0.5) * 0.08, 0, 1);
          const shade = 0.94 + (juiceCells - 0.5) * 0.10 + (radialFiber - 0.5) * 0.06 - rimBand * 0.05;
          cr = shade * 1.01;
          cg = shade * 1.0;
          cb = shade * 0.98;
          rVal = clamp(rough * 0.76 + rimBand * 0.18 + (0.5 - microSparkle) * 0.14, 0.20, 0.68);
          aoVal = clamp(0.86 + h * 0.14 - rimBand * 0.08, 0.68, 1);
        } else if (profile === 'produce-rotten') {
          // Desiccated bruised pockets, shriveled creases, and matte fuzzy mold patches
          const bruise = fbmTile(u, v, 6, 6, 919, 3);
          const wrinkle = ridgedTile(u, v, 14, 14, 929, 3);
          const moldNoise = fbmTile(u, v, 12, 12, 937, 3);
          const moldPatch = smoothstep(0.56, 0.74, moldNoise);
          const fuzz = samplePeriodicNoise(u, v, 64, 64, 941);
          h = clamp(0.46 - (1 - bruise) * 0.26 + (wrinkle - 0.5) * 0.28 + moldPatch * (0.14 + fuzz * 0.10), 0, 1);
          const shade = 0.66 + bruise * 0.24 - (1 - wrinkle) * 0.12 + moldPatch * 0.14;
          cr = shade * (0.96 - moldPatch * 0.08);
          cg = shade * (0.95 + moldPatch * 0.06);
          cb = shade * (0.86 + moldPatch * 0.02);
          rVal = clamp(0.82 + (1 - bruise) * 0.10 + moldPatch * 0.12 + (fuzz - 0.5) * 0.06, 0.76, 0.99);
          aoVal = clamp(0.46 + bruise * 0.34 + wrinkle * 0.18, 0.32, 1);
        } else if (profile === 'waxy-fruit') {
          const swell = fbmTile(u, v, 4, 4, 211, 3);
          const mottle = fbmTile(u, v, 10, 10, 223, 2);
          const pores = samplePeriodicNoise(u, v, 42, 42, 227);
          const poreDimple = pores < 0.12 ? (0.12 - pores) * 2.2 : 0;
          h = clamp(0.55 + (swell - 0.5) * 0.26 + (mottle - 0.5) * 0.12 - poreDimple * 0.22, 0, 1);
          const shade = 0.93 + (mottle - 0.5) * 0.11 - poreDimple * 0.08;
          cr = shade * 1.01;
          cg = shade * 0.99;
          cb = shade * 0.98;
          rVal = clamp(rough * 0.86 + (0.5 - swell) * 0.12 + poreDimple * 0.18, 0.22, 0.84);
          aoVal = clamp(0.86 + h * 0.14, 0.74, 1);
        } else if (profile === 'stone-ruin') {
          // Tiled weathered stone masonry blocks with mortar recesses, pitting & subtle damp moss flecks
          const rowIdx = Math.floor(v * 4);
          const uStagger = (u + (rowIdx % 2) * 0.5) % 1;
          const mortarU = Math.min(uStagger * 2 % 1, 1 - (uStagger * 2 % 1));
          const mortarV = Math.min((v * 4) % 1, 1 - ((v * 4) % 1));
          const mortar = smoothstep(0.08, 0.0, Math.min(mortarU, mortarV));
          const rockGrain = fbmTile(u, v, 9, 9, 941, 3);
          const crack = ridgedTile(u, v, 14, 14, 947, 3);
          const grit = samplePeriodicNoise(u, v, 48, 48, 953);
          const mossFleck = smoothstep(0.68, 0.88, fbmTile(u, v, 7, 7, 967, 2)) * (0.4 + 0.6 * mortar);

          h = clamp(0.62 - mortar * 0.44 + (rockGrain - 0.5) * 0.24 - (1 - crack) * 0.14 + (grit - 0.5) * 0.10, 0, 1);
          const shade = (0.76 + h * 0.30 - mortar * 0.22) * (1 - mossFleck * 0.18);
          cr = shade * (1.02 - mossFleck * 0.18);
          cg = shade * (1.00 + mossFleck * 0.12);
          cb = shade * (0.94 - mossFleck * 0.22);
          rVal = clamp(0.84 + mortar * 0.12 + (0.5 - grit) * 0.08, 0.74, 0.98);
          aoVal = clamp(0.56 + h * 0.44 - mortar * 0.28, 0.28, 1);
        } else if (profile === 'cotton-fiber') {
          // Ultra-matte fluffy cotton boll fibers & dandelion seed pappus tufts (strictly matte 0.88-0.96)
          const tuft = fbmTile(u, v, 12, 12, 971, 3);
          const curl = ridgedTile(u, v, 28, 28, 977, 3);
          const lint = samplePeriodicNoise(u, v, 72, 72, 983);
          h = clamp(0.42 + tuft * 0.28 + curl * 0.22 + lint * 0.08, 0, 1);
          const crevice = 1 - smoothstep(0.24, 0.68, h);
          const shade = 0.88 + h * 0.14 - crevice * 0.08;
          cr = shade * 1.01;
          cg = shade * 1.00;
          cb = shade * 0.98;
          rVal = clamp(0.89 + crevice * 0.07 + (0.5 - lint) * 0.04, 0.88, 0.98);
          aoVal = clamp(0.72 + h * 0.28 - crevice * 0.14, 0.50, 1);
        } else if (profile === 'organic-bark') {
          const warpU = (fbmTile(u, v, 4, 4, 53, 2) - 0.5) * 0.10;
          const ridge = ridgedTile(u + warpU, v, 12, 3, 59, 3);
          const fiber = samplePeriodicNoise(u + warpU, v, 44, 12, 149);
          h = clamp(ridge * 0.68 + fiber * 0.32, 0, 1);
          const crevice = 1 - smoothstep(0.18, 0.62, h);
          const shade = 0.62 + h * 0.42;
          cr = shade * (1.02 - crevice * 0.08);
          cg = shade * (0.98 - crevice * 0.06);
          cb = shade * (0.92 + crevice * 0.04);
          rVal = clamp(rough + (0.5 - ridge) * 0.14, 0.58, 0.98);
          aoVal = clamp(0.48 + h * 0.52, 0.34, 1);
        } else {
          // soil
          const clumps = fbmTile(u, v, 10, 10, 127, 3);
          const grit = samplePeriodicNoise(u, v, 44, 44, 131);
          h = clamp(clumps * 0.62 + grit * 0.38, 0, 1);
          const shade = 0.74 + h * 0.32;
          cr = shade * 1.03;
          cg = shade * 0.98;
          cb = shade * 0.92;
          rVal = clamp(0.88 + (0.5 - grit) * 0.10, 0.76, 0.99);
          aoVal = clamp(0.56 + h * 0.44, 0.40, 1);
        }

        const px = i * 4;
        albedo[px] = Math.round(clamp(cr, 0.18, 1.0) * 255);
        albedo[px + 1] = Math.round(clamp(cg, 0.18, 1.0) * 255);
        albedo[px + 2] = Math.round(clamp(cb, 0.18, 1.0) * 255);
        albedo[px + 3] = 255;
        heights[i] = h;
        roughness[i] = rVal;
        ao[i] = aoVal;
      }
    }

    const scaleK = size / 512;
    const normalStrength =
      profile === 'wood-bark-oak' || profile === 'wood-bark-pine'
        ? 2.85 * scaleK
        : profile === 'stone-ruin' || profile === 'wood-bark-driftwood' || profile === 'moss-velvet'
          ? 2.45 * scaleK
          : profile === 'wood-bark-birch' || profile === 'wood-endgrain' || profile === 'organic-bark' || profile === 'cotton-fiber'
            ? 2.10 * scaleK
            : profile === 'lily-pad' || profile === 'dried-leaf'
              ? 1.95 * scaleK
              : profile === 'botanical-leaf' || profile === 'bracket-fungus'
                ? 1.65 * scaleK
                : profile === 'cactus-skin'
                  ? 1.35 * scaleK
                  : profile === 'floral-disc' || profile === 'cattail-velvet' || profile === 'brassica-curd' || profile === 'pineapple-skin'
                    ? 2.15 * scaleK
                    : profile === 'corn-kernel' || profile === 'berry-skin' || profile === 'fibrous-pseudostem' || profile === 'rhizome-skin' || profile === 'tuber-bark'
                      ? 1.98 * scaleK
                      : profile === 'melon-rind' || profile === 'velvet-sage' || profile === 'artichoke-bract'
                        ? 1.72 * scaleK
                        : profile === 'grass-culm'
                          ? 1.60 * scaleK
                          : profile === 'grass-blade'
                            ? 1.38 * scaleK
                            : profile === 'grass-plume' || profile === 'vegetable-skin' || profile === 'sansevieria-band'
                              ? 1.28 * scaleK
                              : profile === 'herbaceous-stem' || profile === 'succulent-wax'
                                ? 1.12 * scaleK
                                : profile === 'mushroom-stipe'
                                  ? 1.15 * scaleK
                                  : profile === 'mushroom-cap' || profile === 'wood-bamboo'
                                    ? 0.92 * scaleK
                    : profile === 'produce-rotten'
                      ? 2.25 * scaleK
                      : profile === 'citrus-peel'
                        ? 1.85 * scaleK
                        : profile === 'produce-flesh'
                          ? 0.94 * scaleK
                          : profile === 'waxy-fruit'
                            ? 0.68 * scaleK
                            : profile === 'petal-velvet'
                              ? 1.05 * scaleK
                              : 2.15 * scaleK;

    const wrapNormal =
      profile !== 'wood-endgrain'
      && profile !== 'lily-pad'
      && profile !== 'mushroom-cap'
      && profile !== 'dried-leaf'
      && profile !== 'botanical-leaf'
      && profile !== 'velvet-sage'
      && profile !== 'petal-velvet'
      && profile !== 'floral-disc'
      && profile !== 'grass-plume'
      && profile !== 'produce-flesh';

    return {
      size,
      albedo,
      normal: buildSobelNormal(heights, size, normalStrength, wrapNormal),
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
  tex.colorSpace = isColor ? Three.SRGBColorSpace : Three.NoColorSpace;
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
    const profile = resolvePropSurfaceProfile(recipe, slot);
    const pixels = generateNaturePropPbrPixels(recipe, slot, resolution);
    pixelsBySlot[slot] = pixels;

    // Align UV repeat & edge wrapping precisely per surface profile
    const isCenteredAtlas =
      profile === 'wood-endgrain'
      || profile === 'lily-pad'
      || profile === 'mushroom-cap'
      || profile === 'dried-leaf'
      || profile === 'botanical-leaf'
      || profile === 'velvet-sage'
      || profile === 'petal-velvet'
      || profile === 'floral-disc'
      || profile === 'grass-plume'
      || profile === 'bracket-fungus'
      || profile === 'produce-flesh';

    const repeat = isCenteredAtlas
      ? 1
      : profile === 'wood-bark-oak'
          || profile === 'wood-bark-birch'
          || profile === 'wood-bark-pine'
          || profile === 'wood-bark-driftwood'
          || profile === 'stone-ruin'
          || profile === 'cotton-fiber'
          || profile === 'moss-velvet'
          || profile === 'cactus-skin'
          || profile === 'herbaceous-stem'
          || profile === 'cattail-velvet'
          || profile === 'brassica-curd'
          || profile === 'fibrous-pseudostem'
          || profile === 'rhizome-skin'
          || profile === 'tuber-bark'
          || profile === 'produce-rotten'
        ? 2
        : profile === 'grass-blade'
            || profile === 'grass-culm'
            || profile === 'corn-kernel'
            || profile === 'vegetable-skin'
            || profile === 'artichoke-bract'
            || profile === 'berry-skin'
            || profile === 'melon-rind'
            || profile === 'pineapple-skin'
            || profile === 'succulent-wax'
            || profile === 'sansevieria-band'
            || profile === 'citrus-peel'
          ? 1
          : slot === 'soil' && profile !== 'mushroom-stipe' && profile !== 'wood-bamboo'
            ? 2
            : 1;

    const clampEdge = isCenteredAtlas;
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
