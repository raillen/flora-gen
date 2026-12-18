import * as Three from 'three';
import type { ShrubMaterialProvider } from '../../generators/vegetation/shrub-asset';
import type { SprayAtlas } from '../../generators/vegetation/shrub-spray';
import type { ShrubRecipe } from '../../model/assets/shrub';
import { configureBoxwoodLeafMaterial } from './boxwood-material';
import { createPbrTexturePack } from './material-overrides';
import {
  generateBarkPbrPixels,
  generateShrubFlowerPbrPixels,
  generateShrubLeafPbrPixels,
} from './pbr-engine';
import type { PbrPixelSet } from './pbr-engine';
import { applyFoliageTranslucency, disposePlantMaterial } from './vegetation-style-material';

export interface ShrubPbrBundle {
  bark: PbrPixelSet;
  foliage: PbrPixelSet;
  flowers: PbrPixelSet;
}

export function createShrubPbrBundle(recipe: ShrubRecipe, resolution = 512): ShrubPbrBundle {
  const gloss = recipe.botany?.leafGloss ?? recipe.boxwood?.leafGloss ?? 0.35;
  const bark = generateBarkPbrPixels(
    {
      species: 'shrub',
      barkRelief: 0.72,
      barkFissures: 0.58,
      barkFibers: 0.65,
      barkWeathering: 0.25,
      moss: 0.14,
      lichen: 0.06,
      barkColor: recipe.parameters.barkColor,
      surfaceRoughness: recipe.parameters.surfaceRoughness,
      enhancedV10: true,
    },
    resolution,
  );
  const foliage = generateShrubLeafPbrPixels(
    recipe.parameters.type,
    recipe.parameters.leafColor,
    gloss,
    recipe.parameters.surfaceRoughness,
    resolution,
  );
  const flowers = generateShrubFlowerPbrPixels(
    recipe.parameters.type,
    recipe.parameters.flowerColor,
    recipe.parameters.surfaceRoughness,
    resolution,
  );
  return { bark, foliage, flowers };
}

function applyPbrMapsToStandard(
  material: Three.MeshStandardMaterial,
  pixels: PbrPixelSet,
  tileable: boolean,
  normalIntensity: number,
  aoIntensity: number,
  useWhiteAlbedoFactor = false,
): void {
  const pack = createPbrTexturePack(tileable ? 'bark' : 'foliage', pixels, tileable);
  if (!useWhiteAlbedoFactor) {
    material.map = pack.textures.albedo;
  } else {
    pack.textures.albedo.dispose();
  }
  material.normalMap = pack.textures.normal;
  material.normalScale.set(normalIntensity, normalIntensity);
  material.roughnessMap = pack.textures.roughness;
  material.aoMap = pack.textures.ao;
  material.aoMapIntensity = aoIntensity;
  pack.textures.height.dispose();
}

export function createShrubV3Material(
  recipe: ShrubRecipe,
  name: string,
  sprayAtlas?: SprayAtlas,
): Three.Material {
  const translucency = recipe.parameters.foliageTranslucency ?? 0.34;
  const base = new Three.MeshStandardMaterial({
    vertexColors: true,
    color: 0xffffff,
    side: name === 'bark' ? Three.FrontSide : Three.DoubleSide,
    roughness: recipe.parameters.surfaceRoughness ?? 0.78,
    metalness: 0,
    envMapIntensity: name === 'bark' ? 0.24 : 0.28,
  });

  if (sprayAtlas && name === 'foliage') {
    const createAtlasTexture = (data: Uint8Array<ArrayBuffer>, isColor: boolean) => {
      const map = new Three.DataTexture(data, sprayAtlas.width, sprayAtlas.height, Three.RGBAFormat);
      map.colorSpace = isColor ? Three.SRGBColorSpace : Three.NoColorSpace;
      map.minFilter = map.magFilter = Three.LinearFilter;
      map.generateMipmaps = false;
      map.needsUpdate = true;
      return map;
    };
    base.map = createAtlasTexture(sprayAtlas.albedo, true);
    base.alphaTest = 0.42;
    base.transparent = false;
    base.depthWrite = true;
    base.normalMap = createAtlasTexture(sprayAtlas.normal, false);
    base.normalScale.set(0.85, 0.85);
    base.roughness = recipe.parameters.surfaceRoughness ?? Math.max(0.36, 0.86 - (recipe.botany?.leafGloss ?? 0.35) * 0.55);
    applyFoliageTranslucency(base, translucency, '#7bbf4e');
    return base;
  }

  // Real procedural bark PBR texture on woody shrub stems (PBR Estúdio)
  if (name === 'bark' && recipe.style === 'stylized') {
    const barkPixels = generateBarkPbrPixels(
      {
        species: 'shrub',
        barkRelief: 0.72,
        barkFissures: 0.62,
        barkFibers: 0.65,
        barkWeathering: 0.25,
        moss: 0.14,
        barkColor: recipe.parameters.barkColor,
        surfaceRoughness: recipe.parameters.surfaceRoughness,
        enhancedV10: true,
      },
      256,
    );
    applyPbrMapsToStandard(base, barkPixels, true, 0.95, 0.65, false);
    base.vertexColors = false;
    base.roughness = recipe.parameters.surfaceRoughness ?? 0.88;
    return base;
  }

  if (name === 'flowers' && recipe.style === 'stylized') {
    const petalPixels = generateShrubFlowerPbrPixels(
      recipe.parameters.type,
      '#ffffff',
      recipe.parameters.surfaceRoughness,
      256,
    );
    applyPbrMapsToStandard(base, petalPixels, false, 0.36, 0.38, false);
    base.vertexColors = true;
    base.roughness = recipe.parameters.surfaceRoughness ?? 0.88;
    base.envMapIntensity = 0.16;
    applyFoliageTranslucency(base, Math.min(0.32, translucency * 0.78), recipe.parameters.flowerColor);
    return base;
  }

  if (recipe.style === 'stylized' && name === 'foliage') {
    const leafPixels = generateShrubLeafPbrPixels(
      recipe.parameters.type,
      '#ffffff',
      recipe.botany?.leafGloss ?? 0.35,
      recipe.parameters.surfaceRoughness,
      256,
    );
    applyPbrMapsToStandard(base, leafPixels, false, 0.85, 0.52, false);
    base.roughness = recipe.parameters.surfaceRoughness ?? Math.max(0.32, 0.74 - (recipe.botany?.leafGloss ?? 0.35) * 0.42);
    applyFoliageTranslucency(base, translucency, recipe.parameters.leafColor);
    return base;
  }

  if (recipe.style === 'cartoon') {
    base.roughness = recipe.parameters.surfaceRoughness ?? Math.max(0.42, 0.82 - (recipe.botany?.leafGloss ?? 0.35) * 0.4);
    if (name === 'bark' && recipe.parameters.barkColor) {
      base.color.set(recipe.parameters.barkColor);
      base.vertexColors = false;
    }
    return base;
  }

  return base;
}

export function createShrubMaterialProvider(): ShrubMaterialProvider {
  return {
    configureBoxwoodLeaf: configureBoxwoodLeafMaterial,
    createShrubV3Material,
    disposeMaterial: disposePlantMaterial,
  };
}
