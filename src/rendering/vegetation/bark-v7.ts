import type { TreeParameters } from '../../model/assets/tree';
import { generateBarkPbrPixels } from './pbr-engine';

export interface BarkPixels {
  size: number;
  albedo: Uint8ClampedArray;
  normal: Uint8ClampedArray;
  roughness: Uint8ClampedArray;
  ao: Uint8ClampedArray;
  height: Uint8ClampedArray;
}

/**
 * Generates deterministic tileable PBR bark maps (Albedo, Normal, Roughness, AO, Height)
 * using the rebuilt multi-octave procedural bark engine.
 */
export function generateBarkPixelsV7(parameters: TreeParameters, size = 512, artistic = false): BarkPixels {
  if (!Number.isInteger(size) || size < 64 || size > 2048) {
    throw new Error('Resolução de casca inválida.');
  }

  const species = parameters.ornamental ? 'ipe' : parameters.species;
  const ageReliefBoost = parameters.age === 'old' ? 1.15 : parameters.age === 'young' ? 0.72 : 1;

  return generateBarkPbrPixels(
    {
      species,
      barkRelief: (parameters.barkRelief ?? 0.8) * ageReliefBoost,
      barkFissures: parameters.barkFissures ?? 0.75,
      barkFibers: artistic ? (parameters.barkFibers ?? 0.65) : 0,
      barkWeathering: artistic ? (parameters.barkWeathering ?? 0.45) : 0,
      moss: parameters.moss ?? 0.15,
      lichen: parameters.lichen ?? 0.15,
      barkColor: parameters.barkColor,
      surfaceRoughness: parameters.surfaceRoughness,
      health: parameters.health,
      enhancedV10: artistic,
    },
    size,
  );
}
