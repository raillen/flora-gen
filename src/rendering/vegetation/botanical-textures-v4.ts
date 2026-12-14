import type { LeafOutlineConfig } from '../../core/botany/leaf-outline';
import type { TreeParameters, TreeRecipe } from '../../model/assets/tree';
import { createBakedFlowerPbrPixels } from './flower-bake-v6';
import { pixelChannelToCanvas } from './material-overrides';
import {
  generateBarkPbrPixels,
  generateFlowerPbrPixels,
  generateSingleFlowerPbrPixels,
  generateTreeFoliagePbrPixels,
} from './pbr-engine';
import type { BarkSpeciesId, PbrPixelSet } from './pbr-engine';

function resolveCustomLeafOutline(parameters: TreeParameters): LeafOutlineConfig | undefined {
  const shape = parameters.leafShape;
  const margin = parameters.leafMargin;
  const hasCustomShape = shape !== undefined && shape !== 'default';
  const hasCustomMargin = margin !== undefined && margin !== 'default';
  if (!hasCustomShape && !hasCustomMargin) return undefined;
  return {
    shape: hasCustomShape ? shape : 'ovate',
    margin: hasCustomMargin ? margin : 'entire',
  };
}

function resolveBarkSpecies(parameters: TreeParameters): BarkSpeciesId {
  if (parameters.ornamental === 'cherry') return 'cherry';
  if (parameters.ornamental === 'paineira') return 'paineira';
  if (parameters.ornamental) return 'ipe';
  return parameters.species;
}

export interface BarkMapsV4 {
  albedo: HTMLCanvasElement;
  normal: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
  ao: HTMLCanvasElement;
  height: HTMLCanvasElement;
}

export interface TreePbrBundle {
  bark: PbrPixelSet;
  foliage: PbrPixelSet;
  flowers: PbrPixelSet;
}

function isTreeRecipe(source: TreeRecipe | TreeParameters): source is TreeRecipe {
  return 'parameters' in source && 'generatorVersion' in source;
}

/** Generates complete 5-map PBR sets (Albedo, Normal, Roughness, AO, Height) for tree slots. */
export function createTreePbrBundle(
  source: TreeRecipe | TreeParameters,
  resolution = 512,
): TreePbrBundle {
  const recipe = isTreeRecipe(source) ? source : undefined;
  const parameters: TreeParameters = isTreeRecipe(source) ? source.parameters : source;
  const species = resolveBarkSpecies(parameters);
  const ageReliefBoost = parameters.age === 'old' ? 1.15 : parameters.age === 'young' ? 0.72 : 1;

  const bark = generateBarkPbrPixels(
    {
      species,
      barkRelief: (parameters.barkRelief ?? 0.8) * ageReliefBoost,
      barkFissures: parameters.barkFissures ?? 0.75,
      barkFibers: parameters.barkFibers ?? 0.65,
      barkWeathering: parameters.barkWeathering ?? 0.45,
      moss: parameters.moss ?? 0.15,
      lichen: parameters.lichen ?? 0.15,
      barkColor: parameters.barkColor,
      surfaceRoughness: parameters.surfaceRoughness,
      health: parameters.health,
      enhancedV10: true,
    },
    resolution,
  );

  const foliage = generateTreeFoliagePbrPixels(
    parameters.species,
    parameters.season,
    parameters.health,
    parameters.leafColor,
    parameters.surfaceRoughness,
    resolution,
    parameters.ornamental,
    resolveCustomLeafOutline(parameters),
  );

  const hasFlowers =
    parameters.ornamental !== undefined ||
    (parameters.bloomStage !== undefined && parameters.bloomStage !== 'foliage');

  let flowers: PbrPixelSet;
  if (recipe && recipe.generatorVersion >= 6 && hasFlowers) {
    // V6-V10 map baked cluster cards (tiles 0..10) and individual blossoms (tiles 12..15) onto a 4x4 atlas.
    flowers = createBakedFlowerPbrPixels(recipe, resolution);
  } else if (recipe && recipe.generatorVersion === 5 && hasFlowers) {
    // V5 maps frontal/side/bud individual flowers onto a 2x2 atlas.
    flowers = generateSingleFlowerPbrPixels(
      parameters.ornamental,
      parameters.flowerColor,
      parameters.surfaceRoughness,
      resolution,
    );
  } else {
    flowers = generateFlowerPbrPixels(
      parameters.ornamental,
      parameters.flowerColor,
      parameters.surfaceRoughness,
      resolution,
    );
  }

  return { bark, foliage, flowers };
}

/** Correlated tileable bark PBR canvases backed by the rebuilt procedural PBR engine. */
export function createBarkMapsV4(parameters: TreeParameters, resolution = 512): BarkMapsV4 {
  const pixels = generateBarkPbrPixels(
    {
      species: resolveBarkSpecies(parameters),
      barkRelief: parameters.barkRelief ?? 0.8,
      barkFissures: parameters.barkFissures ?? 0.75,
      barkFibers: parameters.barkFibers ?? 0.65,
      barkWeathering: parameters.barkWeathering ?? 0.45,
      moss: parameters.moss ?? 0.15,
      lichen: parameters.lichen ?? 0.15,
      barkColor: parameters.barkColor,
      surfaceRoughness: parameters.surfaceRoughness,
      health: parameters.health,
      enhancedV10: true,
    },
    resolution,
  );

  return {
    albedo: pixelChannelToCanvas(pixels, 'albedo'),
    normal: pixelChannelToCanvas(pixels, 'normal'),
    roughness: pixelChannelToCanvas(pixels, 'roughness'),
    ao: pixelChannelToCanvas(pixels, 'ao'),
    height: pixelChannelToCanvas(pixels, 'height'),
  };
}

export function createFlowerAtlasV4(parameters: TreeParameters, resolution = 512): HTMLCanvasElement {
  const pixels = generateFlowerPbrPixels(
    parameters.ornamental,
    parameters.flowerColor,
    parameters.surfaceRoughness,
    resolution,
  );
  return pixelChannelToCanvas(pixels, 'albedo');
}

export function createFoliageAtlasV4(parameters: TreeParameters, resolution = 512): HTMLCanvasElement {
  const pixels = generateTreeFoliagePbrPixels(
    parameters.species,
    parameters.season,
    parameters.health,
    parameters.leafColor,
    parameters.surfaceRoughness,
    resolution,
    parameters.ornamental,
    resolveCustomLeafOutline(parameters),
  );
  return pixelChannelToCanvas(pixels, 'albedo');
}
