import type { TreeParameters } from '../../model/assets/tree';
import { pixelChannelToCanvas } from './material-overrides';
import {
  generateBarkPbrPixels,
  generateFlowerPbrPixels,
  generateTreeFoliagePbrPixels,
} from './pbr-engine';
import type { PbrPixelSet } from './pbr-engine';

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

/** Generates complete 5-map PBR sets (Albedo, Normal, Roughness, AO, Height) for tree slots. */
export function createTreePbrBundle(parameters: TreeParameters, resolution = 512): TreePbrBundle {
  const species = parameters.ornamental ? 'ipe' : parameters.species;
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
  );

  const flowers = generateFlowerPbrPixels(
    parameters.ornamental,
    parameters.flowerColor,
    parameters.surfaceRoughness,
    resolution,
  );

  return { bark, foliage, flowers };
}

/** Correlated tileable bark PBR canvases backed by the rebuilt procedural PBR engine. */
export function createBarkMapsV4(parameters: TreeParameters, resolution = 512): BarkMapsV4 {
  const pixels = generateBarkPbrPixels(
    {
      species: parameters.ornamental ? 'ipe' : parameters.species,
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
  );
  return pixelChannelToCanvas(pixels, 'albedo');
}
