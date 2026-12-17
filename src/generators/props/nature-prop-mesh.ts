import * as Three from 'three';
import type { PlantMeshBuffers } from '../../core/geometry/mesh';
import { clamp } from '../../core/geometry/vector';
import type { NaturePropRecipe, PropMeshSlot } from '../../model/assets/nature-prop';
import { generateFlowerPropBuffers } from './flower-generator';
import { generateFruitPropBuffers } from './fruit-generator';
import { generateGrassPropBuffers } from './grass-generator';
import { generateHerbPropBuffers } from './herb-generator';
import { generateProducePropBuffers } from './produce-generator';
import { generateVegetablePropBuffers } from './vegetable-generator';
import { generateVinePropBuffers } from './vine-generator';
import { generateWildFloraPropBuffers } from './wild-flora-generator';

export interface PropTextureSet {
  readonly map?: Three.Texture;
  readonly normalMap?: Three.Texture;
  readonly roughnessMap?: Three.Texture;
  readonly aoMap?: Three.Texture;
}

export type PropTextureProvider = (slot: PropMeshSlot) => PropTextureSet | undefined;

export interface NaturePropAsset {
  readonly recipe: NaturePropRecipe;
  readonly group: Three.Group;
  readonly triangleCount: number;
  readonly triangles: number;
  readonly meshCount: number;
  readonly activeSlots: readonly PropMeshSlot[];
  readonly metadata: {
    readonly dimensions: [number, number, number];
    readonly materialSlots: readonly PropMeshSlot[];
  };
  readonly flowerFocus?: [number, number, number];
  updateWind(timeSeconds: number, strength: number): void;
  setWind(timeSeconds: number, strength: number, direction?: number): void;
  dispose(): void;
}

interface WindTarget {
  geometry: Three.BufferGeometry;
  rest: Float32Array;
  live: Float32Array;
  weights: Float32Array;
}

export function generateNaturePropBuffers(recipe: NaturePropRecipe): PlantMeshBuffers<PropMeshSlot>[] {
  switch (recipe.category) {
    case 'flowers':
      return generateFlowerPropBuffers(recipe);
    case 'grasses':
      return generateGrassPropBuffers(recipe);
    case 'wild-flora':
      return generateWildFloraPropBuffers(recipe);
    case 'vegetables':
      return generateVegetablePropBuffers(recipe);
    case 'fruits':
      return generateFruitPropBuffers(recipe);
    case 'herbs':
      return generateHerbPropBuffers(recipe);
    case 'vines':
      return generateVinePropBuffers(recipe);
    case 'produce':
      return generateProducePropBuffers(recipe);
  }
}

export function createNaturePropAsset(
  recipe: NaturePropRecipe,
  getTextures?: PropTextureProvider,
): NaturePropAsset {
  const buffers = generateNaturePropBuffers(recipe);
  const group = new Three.Group();
  group.name = `nature-prop:${recipe.category}:${recipe.parameters.variant}`;

  const disposables: { dispose(): void }[] = [];
  const windTargets: WindTarget[] = [];
  const activeSlots: PropMeshSlot[] = [];
  let triangleCount = 0;

  const isCartoon = recipe.style === 'cartoon';

  for (const data of buffers) {
    if (data.positions.length === 0 || data.indices.length === 0) continue;
    activeSlots.push(data.name);

    const geometry = new Three.BufferGeometry();
    const rest = new Float32Array(data.positions);
    const live = rest.slice();
    geometry.setAttribute('position', new Three.BufferAttribute(live, 3).setUsage(Three.DynamicDrawUsage));
    geometry.setAttribute('normal', new Three.Float32BufferAttribute(data.normals, 3));
    const uvAttr = new Three.Float32BufferAttribute(data.uvs, 2);
    geometry.setAttribute('uv', uvAttr);
    geometry.setAttribute('uv2', uvAttr);
    geometry.setAttribute('color', new Three.Float32BufferAttribute(data.colors, 3));
    geometry.setIndex(data.indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const windTarget: WindTarget | undefined = data.weights.some(w => w > 0.01)
      ? { geometry, rest, live, weights: new Float32Array(data.weights) }
      : undefined;

    const isThinBotanical = data.name === 'foliage' || data.name === 'petals';
    const tex = !isCartoon ? getTextures?.(data.name) : undefined;
    const variant = recipe.parameters.variant;
    const subType = recipe.parameters.subType;
    const baseRough = recipe.parameters.surfaceRoughness;
    const isProduce = recipe.category === 'produce';
    const isRottenProduce = isProduce && recipe.parameters.ripeness === 'rotten';
    const isProduceFlesh = isProduce && data.name === 'petals';
    const isVelvetProduce =
      isProduce
      && data.name === 'surface'
      && (variant === 'produce-peach'
        || variant === 'produce-cupuacu'
        || variant === 'produce-coconut'
        || variant === 'produce-brazil-nut'
        || variant === 'produce-wheat-sheaf');
    const isMushroomCap =
      (data.name === 'petals' && (variant === 'mushroom' || variant === 'puffball-devilstrand'))
      || (data.name === 'surface' && variant === 'produce-mushroom');
    const isBiolumMushroom =
      ((variant === 'mushroom' || variant === 'produce-mushroom')
        && (subType === 'bioluminescent' || subType === 'indigo-magecap'))
      || (variant === 'puffball-devilstrand' && subType === 'devilstrand-fiber')
      || variant === 'glow-thistle'
      || variant === 'alchemical-lotus';
    const vineMode = recipe.parameters.supportMode ?? 'wall';
    const isStoneRuin =
      recipe.category === 'vines' && data.name === 'soil' && (vineMode === 'wall' || vineMode === 'ground');
    const isCottonFiber =
      (data.name === 'petals' && variant === 'cotton')
      || (data.name === 'surface' && (variant === 'cotton' || variant === 'dandelion'));
    const isWoodBark =
      (data.name === 'surface'
        || (data.name === 'soil'
          && (variant === 'hibiscus'
            || variant === 'cassava'
            || variant === 'sweet-potato'
            || variant === 'taro-yam'
            || variant === 'shiitake-polypore'
            || variant === 'quassia-amara'
            || variant === 'passionflower'
            || (recipe.category === 'vines' && (vineMode === 'arch' || vineMode === 'hanging')))))
      && (variant === 'fallen-log'
        || variant === 'stump'
        || variant === 'fallen-branch'
        || variant === 'shiitake-polypore'
        || variant === 'rosemary'
        || variant === 'lavender'
        || variant === 'hibiscus'
        || variant === 'thyme'
        || variant === 'oregano'
        || variant === 'marjoram'
        || variant === 'sage'
        || variant === 'bay-laurel'
        || variant === 'quassia-amara'
        || variant === 'passionflower'
        || variant === 'cassava'
        || variant === 'sweet-potato'
        || variant === 'taro-yam'
        || (recipe.category === 'vines'
          && variant !== 'string-of-pearls'
          && variant !== 'kudzu'
          && variant !== 'hop-vine'
          && variant !== 'australian-clematis'
          && variant !== 'pothos-philodendron'));
    const isGlossyHerbLeaf =
      data.name === 'foliage'
      && (variant === 'basil'
        || variant === 'monstera'
        || variant === 'bromeliad'
        || variant === 'bay-laurel'
        || variant === 'pothos-philodendron'
        || variant === 'anthurium'
        || variant === 'taioba'
        || variant === 'ora-pro-nobis');
    const isVelvetHerbLeaf =
      data.name === 'foliage'
      && (variant === 'lavender' || variant === 'sage' || variant === 'artichoke' || variant === 'comfrey');
    const isSucculentWax =
      (data.name === 'foliage' || data.name === 'surface')
      && (variant === 'aloe-vera'
        || variant === 'agave'
        || variant === 'echeveria'
        || variant === 'sempervivum'
        || variant === 'sedum'
        || variant === 'snake-plant'
        || variant === 'string-of-pearls');
    const isRhizomeSkin = data.name === 'surface' && (variant === 'ginger' || variant === 'turmeric' || variant === 'ginseng');
    const isTuberBark =
      data.name === 'surface'
      && (variant === 'cassava' || variant === 'sweet-potato' || variant === 'taro-yam' || variant === 'peanut');
    const isArtichokeBract =
      data.name === 'surface'
      && (variant === 'artichoke' || variant === 'asparagus' || variant === 'fennel' || variant === 'brussels-sprouts');
    const isMossVelvet =
      data.name === 'foliage'
      && (variant === 'fallen-log'
        || variant === 'stump'
        || variant === 'shiitake-polypore'
        || variant === 'puffball-devilstrand'
        || (variant === 'fallen-branch' && (!subType || subType === 'oak-gnarled' || subType === 'driftwood')));
    const isLilyPad =
      data.name === 'foliage'
      && (variant === 'water-lily' || variant === 'victoria-regia' || variant === 'lotus' || variant === 'alchemical-lotus');
    const isDriedLeaf = data.name === 'foliage' && variant === 'leaf-litter';
    const isBambooPole =
      (data.name === 'soil'
        && (variant === 'green-bean'
          || variant === 'pea-plant'
          || variant === 'ornamental-bamboo'
          || variant === 'cucumber'
          || variant === 'sugarcane'
          || variant === 'chayote'))
      || (data.name === 'surface' && (variant === 'ornamental-bamboo' || variant === 'sugarcane'));
    const isFlowerStem = data.name === 'soil' && recipe.category === 'flowers' && !isBambooPole && !isWoodBark;
    const isFlowerDisc =
      data.name === 'surface'
      && ((recipe.category === 'flowers' && !isBambooPole && !isSucculentWax && !isWoodBark)
        || variant === 'chamomile'
        || variant === 'calendula'
        || variant === 'yarrow'
        || variant === 'st-johns-wort');
    const isGrassBlade =
      data.name === 'foliage'
      && (recipe.category === 'grasses'
        || variant === 'lemongrass'
        || variant === 'leek'
        || variant === 'scallion'
        || variant === 'wheat'
        || variant === 'barley'
        || variant === 'rice'
        || variant === 'oat'
        || variant === 'rye'
        || variant === 'sugarcane'
        || variant === 'saffron-crocus');
    const isGrassCulm =
      data.name === 'soil'
      && (recipe.category === 'grasses'
        || variant === 'wheat'
        || variant === 'barley'
        || variant === 'rice'
        || variant === 'oat'
        || variant === 'rye'
        || variant === 'flax');
    const isGrassPlume = data.name === 'petals' && recipe.category === 'grasses';
    const isCattailVelvet = data.name === 'surface' && variant === 'cattail';
    const isGrassSurface = data.name === 'surface' && recipe.category === 'grasses' && !isCattailVelvet;
    const isBrassicaCurd = data.name === 'surface' && (variant === 'broccoli' || variant === 'cauliflower');
    const isCornKernel =
      data.name === 'surface'
      && (variant === 'corn-stalk'
        || variant === 'wheat'
        || variant === 'barley'
        || variant === 'oat'
        || variant === 'rye'
        || variant === 'rice');
    const isVegetableSkin =
      data.name === 'surface'
      && (variant === 'lettuce'
        || variant === 'cabbage'
        || variant === 'kale'
        || variant === 'chard'
        || variant === 'carrot'
        || variant === 'beetroot'
        || variant === 'radish'
        || variant === 'potato'
        || variant === 'onion'
        || variant === 'garlic'
        || variant === 'leek'
        || variant === 'scallion'
        || variant === 'bok-choy'
        || variant === 'rhubarb'
        || variant === 'celery'
        || variant === 'turnip'
        || variant === 'parsnip'
        || variant === 'daikon'
        || variant === 'opium-poppy');
    const isHerbaceousVegStem =
      (data.name === 'soil'
        && (variant === 'broccoli'
          || variant === 'cauliflower'
          || variant === 'lettuce'
          || variant === 'cabbage'
          || variant === 'kale'
          || variant === 'chard'
          || variant === 'watermelon'
          || variant === 'melon'
          || variant === 'pumpkin-vine'
          || variant === 'winter-squash'
          || variant === 'zucchini'
          || variant === 'okra'
          || variant === 'jilo'
          || variant === 'spinach'
          || variant === 'arugula'
          || variant === 'watercress'
          || variant === 'leek'
          || variant === 'scallion'
          || variant === 'artichoke'
          || variant === 'asparagus'
          || variant === 'melissa'
          || variant === 'bok-choy'
          || variant === 'rhubarb'
          || variant === 'fennel'
          || variant === 'celery'
          || variant === 'brussels-sprouts'
          || variant === 'taioba'
          || variant === 'ora-pro-nobis'
          || variant === 'warrigal-greens'
          || variant === 'maxixe'
          || variant === 'chili-pepper'
          || variant === 'amaranth'
          || variant === 'hemp'
          || variant === 'jute'
          || variant === 'tobacco'
          || variant === 'black-bean'
          || variant === 'cowpea'
          || variant === 'soybean'
          || variant === 'chickpea'
          || variant === 'lentil'
          || variant === 'fava-bean'
          || variant === 'peanut'))
      || (data.name === 'surface'
        && (variant === 'spinach'
          || variant === 'arugula'
          || variant === 'watercress'
          || variant === 'taioba'
          || variant === 'ora-pro-nobis'
          || variant === 'warrigal-greens'
          || variant === 'hemp'
          || variant === 'flax'
          || variant === 'jute'
          || variant === 'tobacco'));
    const isBerrySkin =
      data.name === 'surface'
      && (variant === 'strawberry-plant'
        || variant === 'blackberry'
        || variant === 'raspberry'
        || variant === 'blueberry'
        || variant === 'survival-berry-bush'
        || variant === 'lingonberry'
        || variant === 'cloudberry'
        || variant === 'cranberry'
        || variant === 'currant'
        || variant === 'guarana-bush'
        || variant === 'quandong');
    const isMelonRind =
      data.name === 'surface'
      && (variant === 'watermelon' || variant === 'melon' || variant === 'pumpkin-vine' || variant === 'winter-squash');
    const isPineappleSkin =
      data.name === 'surface' && (variant === 'pineapple-plant' || variant === 'dragonfruit-trellis' || variant === 'maxixe');
    const isFibrousPseudostem =
      data.name === 'soil'
      && (variant === 'banana-plant'
        || variant === 'pineapple-plant'
        || variant === 'papaya-tree'
        || variant === 'lemongrass');
    const isFruitCactusFoliage =
      data.name === 'foliage'
      && (variant === 'pineapple-plant' || variant === 'dragonfruit-trellis' || variant === 'mandacaru-bloom');

    const slotRough =
      data.name === 'soil'
        ? isFlowerStem || isHerbaceousVegStem
          ? 0.62
          : isBambooPole
            ? 0.48
            : isFibrousPseudostem
              ? 0.78
              : isGrassCulm
                ? Math.max(0.74, baseRough)
                : isStoneRuin
                  ? 0.88
                  : variant === 'mushroom' || variant === 'puffball-devilstrand'
                    ? 0.72
                    : 0.90
        : isRottenProduce || isCottonFiber
          ? clamp(Math.max(0.84, baseRough + 0.24), 0.86, 0.96)
          : isProduceFlesh
            ? clamp(baseRough * 0.72, 0.28, 0.56)
            : isVelvetProduce
              ? clamp(Math.max(0.76, baseRough), 0.74, 0.94)
              : isCattailVelvet
          ? 0.93
          : isBrassicaCurd
            ? Math.max(0.86, baseRough)
            : isTuberBark
              ? clamp(Math.max(0.76, baseRough), 0.74, 0.94)
              : isArtichokeBract
                ? clamp(baseRough, 0.64, 0.84)
                : isRhizomeSkin
                  ? clamp(baseRough + 0.12, 0.70, 0.86)
                  : isSucculentWax
                    ? clamp(baseRough, 0.46, 0.66)
                    : isVegetableSkin || isMelonRind
                      ? clamp(baseRough, 0.60, 0.78)
                      : isPineappleSkin
                        ? clamp(baseRough, 0.58, 0.82)
                        : isBerrySkin
                          ? clamp(baseRough, 0.36, 0.54)
                          : isCornKernel
                            ? clamp(baseRough, 0.44, 0.60)
                            : isFlowerDisc || isGrassSurface
                              ? 0.80
                              : isMushroomCap
                                ? clamp(baseRough, 0.42, 0.80)
                                : isGrassPlume
                                  ? Math.max(0.82, baseRough + 0.10)
                                  : data.name === 'petals'
                                    ? Math.max(0.74, baseRough)
                                    : isMossVelvet
                                      ? 0.92
                                      : isDriedLeaf
                                        ? 0.82
                                        : isGlossyHerbLeaf
                                          ? clamp(baseRough, 0.38, 0.54)
                                          : isVelvetHerbLeaf
                                            ? Math.max(0.78, baseRough)
                                            : isFruitCactusFoliage
                                              ? 0.64
                                              : isGrassBlade
                                                ? clamp(baseRough, 0.52, 0.84)
                                                : data.name === 'foliage'
                                                  ? Math.max(0.50, baseRough)
                                                  : baseRough;
    const hasRoughMap = Boolean(tex?.roughnessMap);
    const isWaxyProduceSurface =
      isProduce
      && data.name === 'surface'
      && !isRottenProduce
      && !isVelvetProduce
      && variant !== 'produce-potato'
      && variant !== 'produce-pineapple'
      && variant !== 'produce-durian'
      && variant !== 'produce-soursop'
      && variant !== 'produce-breadfruit'
      && variant !== 'produce-onion-garlic'
      && baseRough < 0.62;
    const isWaxyBotanicalSurface =
      isWaxyProduceSurface
      || (data.name === 'surface'
        && !isBrassicaCurd
        && !isVegetableSkin
        && !isMelonRind
        && !isPineappleSkin
        && !isRhizomeSkin
        && !isTuberBark
        && !isArtichokeBract
        && !isWoodBark
        && !isCottonFiber
        && variant !== 'banana-plant'
        && (recipe.category === 'fruits'
          || variant === 'tomato-plant'
          || variant === 'eggplant'
          || variant === 'bell-pepper'
          || variant === 'chili-pepper'
          || variant === 'chayote'
          || variant === 'corn-stalk'
          || variant === 'green-bean'
          || variant === 'pea-plant'
          || variant === 'black-bean'
          || variant === 'cowpea'
          || variant === 'soybean'
          || variant === 'chickpea'
          || variant === 'lentil'
          || variant === 'fava-bean'
          || variant === 'cucumber'
          || variant === 'zucchini'
          || variant === 'okra'
          || variant === 'jilo'
          || variant === 'ornamental-bamboo'
          || variant === 'sugarcane'
          || variant === 'string-of-pearls'
          || (variant === 'fallen-branch' && subType === 'bamboo-cane'))
        && baseRough < 0.62);
    const isJuicyProduceFlesh = isProduceFlesh && !isRottenProduce && recipe.style === 'stylized';
    const isDewyAmanitaCap =
      isMushroomCap && (!subType || subType === 'amanita' || subType === 'bolete') && recipe.style === 'stylized';
    const usePhysical =
      recipe.style === 'stylized' && (isWaxyBotanicalSurface || isDewyAmanitaCap || isJuicyProduceFlesh);

    let material: Three.Material;
    if (usePhysical) {
      const phys = new Three.MeshPhysicalMaterial({
        vertexColors: true,
        color: '#ffffff',
        map: tex?.map ?? null,
        normalMap: tex?.normalMap ?? null,
        roughnessMap: hasRoughMap ? (tex?.roughnessMap ?? null) : null,
        aoMap: tex?.aoMap ?? null,
        aoMapIntensity: isDewyAmanitaCap ? 0.56 : isBerrySkin ? 0.62 : isJuicyProduceFlesh ? 0.44 : 0.50,
        roughness: hasRoughMap ? 1.0 : slotRough,
        metalness: 0,
        clearcoat: isDewyAmanitaCap ? 0.18 : isJuicyProduceFlesh ? 0.22 : isBerrySkin ? 0.08 : 0.12,
        clearcoatRoughness: isDewyAmanitaCap ? 0.32 : isJuicyProduceFlesh ? 0.24 : isBerrySkin ? 0.34 : 0.26,
        reflectivity: 0.44,
        envMapIntensity: isDewyAmanitaCap ? 0.32 : isJuicyProduceFlesh ? 0.34 : isBerrySkin ? 0.24 : 0.28,
        side: isThinBotanical ? Three.DoubleSide : Three.FrontSide,
      });
      if (phys.normalMap) {
        const ns = isDewyAmanitaCap ? 0.72 : isBerrySkin ? 1.12 : isJuicyProduceFlesh ? 0.56 : 0.68;
        phys.normalScale.set(ns, ns);
      }
      material = phys;
    } else {
      const std = new Three.MeshStandardMaterial({
        vertexColors: true,
        color: '#ffffff',
        map: tex?.map ?? null,
        normalMap: tex?.normalMap ?? null,
        roughnessMap: hasRoughMap ? (tex?.roughnessMap ?? null) : null,
        aoMap: tex?.aoMap ?? null,
        aoMapIntensity: isWoodBark || isTuberBark || isStoneRuin
          ? 0.74
          : isMossVelvet || isCattailVelvet || isBrassicaCurd || isPineappleSkin || isCottonFiber
            ? 0.68
            : isFlowerDisc || isGrassCulm || isCornKernel || isFibrousPseudostem || isArtichokeBract
              ? 0.62
              : isGrassPlume || isGrassSurface || isVegetableSkin || isMelonRind
                ? 0.54
                : isFlowerStem || isGrassBlade || isHerbaceousVegStem
                  ? 0.44
                  : data.name === 'surface'
                    ? 0.58
                    : data.name === 'soil'
                      ? 0.60
                      : 0.42,
        // Three.js multiplies material.roughness * roughnessMap; keep multiplier at 1.0 when map already stores target roughness.
        roughness: isCartoon ? 0.78 : hasRoughMap ? 1.0 : slotRough,
        metalness: 0,
        emissive:
          isBiolumMushroom
          && (data.name === 'petals'
            || ((variant === 'mushroom' || variant === 'puffball-devilstrand') && data.name === 'soil')
            || ((isProduce || variant === 'alchemical-lotus' || variant === 'glow-thistle') && data.name === 'surface'))
            ? new Three.Color(recipe.parameters.accentColor)
            : new Three.Color(0x000000),
        emissiveIntensity: isBiolumMushroom
          ? data.name === 'petals' || (isProduce && data.name === 'surface')
            ? 0.34
            : 0.16
          : 0,
        envMapIntensity: isWoodBark || isFibrousPseudostem || isTuberBark || isStoneRuin
          ? 0.18
          : isMossVelvet || isCattailVelvet || isBrassicaCurd || isCottonFiber
            ? 0.08
            : isGrassPlume || isGrassSurface || isArtichokeBract
              ? 0.14
              : isLilyPad
                ? 0.34
                : isFlowerDisc || isGrassCulm || isPineappleSkin
                  ? 0.16
                  : isVegetableSkin || isMelonRind
                    ? 0.18
                    : isFlowerStem || isBambooPole || isHerbaceousVegStem || isFruitCactusFoliage
                      ? 0.24
                      : data.name === 'surface'
                        ? baseRough < 0.5
                          ? 0.42
                          : 0.22
                        : data.name === 'foliage'
                          ? isDriedLeaf || isVelvetHerbLeaf
                            ? 0.14
                            : isGlossyHerbLeaf
                              ? 0.34
                              : isGrassBlade
                                ? variant === 'dry-tuft'
                                  ? 0.14
                                  : 0.22
                                : 0.22
                          : 0.14,
        side: isThinBotanical ? Three.DoubleSide : Three.FrontSide,
      });
      if (std.normalMap) {
        const ns = isWoodBark || isTuberBark || isRottenProduce || isStoneRuin
          ? 1.32
            : isMossVelvet || isCattailVelvet || isBrassicaCurd || isPineappleSkin || isCottonFiber
              ? 1.28
              : isLilyPad || isCornKernel || isFibrousPseudostem
                ? 1.18
                : isFlowerDisc || isGrassCulm || isMelonRind || isArtichokeBract
                  ? 1.12
                  : isDriedLeaf
                    ? 1.12
                    : isGrassBlade || isFruitCactusFoliage
                      ? 1.02
                      : isGrassPlume || isGrassSurface || isVegetableSkin
                        ? 0.90
                        : isFlowerStem || isHerbaceousVegStem
                          ? 0.86
                          : data.name === 'soil'
                            ? 1.05
                            : data.name === 'foliage'
                              ? 0.96
                              : data.name === 'petals'
                                ? 0.76
                                : 0.92;
        std.normalScale.set(ns, ns);
      }
      material = std;
    }

    material.name = data.name;
    const mesh = new Three.Mesh(geometry, material);
    mesh.name = data.name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (windTarget) mesh.frustumCulled = false;

    group.add(mesh);
    disposables.push(geometry, material);
    if (windTarget) windTargets.push(windTarget);
    const posAttr = geometry.getAttribute('position');
    triangleCount += (geometry.index ? geometry.index.count : (posAttr ? posAttr.count : 0)) / 3;
  }

  const roundedTriangles = Math.round(triangleCount);
  const updateWind = (timeSeconds: number, strength: number): void => {
    if (windTargets.length === 0) return;
    const amp = strength * 0.045;
    for (const target of windTargets) {
      const { rest, live, weights, geometry } = target;
      if (amp < 1e-4) {
        live.set(rest);
      } else {
        for (let i = 0; i < weights.length; i++) {
          const w = weights[i]!;
          const idx = i * 3;
          const rx = rest[idx]!;
          const ry = rest[idx + 1]!;
          const rz = rest[idx + 2]!;
          if (w <= 0.001) {
            live[idx] = rx;
            live[idx + 1] = ry;
            live[idx + 2] = rz;
            continue;
          }
          const phase = timeSeconds * 2.1 + rx * 2.4 + rz * 1.9 + ry * 0.8;
          const gust = Math.sin(phase) * 0.72 + Math.sin(phase * 1.7 + 1.1) * 0.28;
          live[idx] = rx + gust * amp * w;
          live[idx + 1] = ry - Math.abs(gust) * amp * 0.16 * w;
          live[idx + 2] = rz + Math.cos(phase * 0.85) * amp * 0.45 * w;
        }
      }
      (geometry.attributes.position as Three.BufferAttribute).needsUpdate = true;
    }
  };

  return {
    recipe,
    group,
    triangleCount: roundedTriangles,
    triangles: roundedTriangles,
    meshCount: group.children.length,
    activeSlots,
    metadata: {
      dimensions: [recipe.parameters.width, recipe.parameters.height, recipe.parameters.depth],
      materialSlots: activeSlots,
    },
    updateWind,
    setWind(timeSeconds: number, strength: number) {
      updateWind(timeSeconds, strength);
    },
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
