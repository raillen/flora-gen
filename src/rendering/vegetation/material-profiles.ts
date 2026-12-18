/**
 * Botanical PBR Material Evolution — 5 specialized procedural PBR families across 4 quality presets.
 *
 * Families:
 * - bark (fissured oak, plated pine, papery birch, woody vine with moss & lichen)
 * - leaf (midrib + secondary venation normal/roughness/AO + waxy cuticle + translucency)
 * - petal (radial micro-striations + velvety MeshPhysicalMaterial sheen)
 * - wood (fibrous longitudinal stem grain)
 * - organic (ribbed cactus / succulent waxy epidermis + herbaceous smooth-green)
 *
 * 100% browser-native & Node.js-compatible (uses THREE.DataTexture with RGBA Uint8Array,
 * zero DOM canvas requirement, full sRGB / Linear color-space compliance for Three.js r187).
 */

import * as THREE from 'three';
import type {
  MaterialQualityPresetId,
  SpeciesDefinition,
} from '../../model/assets/species-definition';
import { clamp, lerp } from '../../core/geometry/vector';
import {
  createSeededSimplex2D,
  sampleDomainWarpedFbm2D,
  sampleFbm2D,
  sampleRidgedFbm2D,
} from '../../core/noise';
import type { MorphologyMaterialSet } from '../../generators/vegetation/morphology-bridge';

export type BotanicalMaterialFamily = 'bark' | 'leaf' | 'petal' | 'wood' | 'organic';

export interface MaterialQualitySpec {
  readonly id: MaterialQualityPresetId;
  readonly label: string;
  readonly textureSize: number;
  readonly generateNormalMap: boolean;
  readonly generateRoughnessMap: boolean;
  readonly generateAoMap: boolean;
  readonly usePhysicalMaterial: boolean;
  readonly anisotropy: number;
}

export const MATERIAL_QUALITY_SPECS: Readonly<Record<MaterialQualityPresetId, MaterialQualitySpec>> = {
  'low-cost': {
    id: 'low-cost',
    label: 'Low Cost (Mobile / Crowd)',
    textureSize: 128,
    generateNormalMap: false,
    generateRoughnessMap: false,
    generateAoMap: false,
    usePhysicalMaterial: false,
    anisotropy: 1,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced (Game Asset)',
    textureSize: 256,
    generateNormalMap: true,
    generateRoughnessMap: true,
    generateAoMap: true,
    usePhysicalMaterial: false,
    anisotropy: 4,
  },
  'high-quality': {
    id: 'high-quality',
    label: 'High Quality (Hero Real-Time)',
    textureSize: 512,
    generateNormalMap: true,
    generateRoughnessMap: true,
    generateAoMap: true,
    usePhysicalMaterial: true,
    anisotropy: 8,
  },
  archviz: {
    id: 'archviz',
    label: 'Archviz (Close-Up Fidelity)',
    textureSize: 1024,
    generateNormalMap: true,
    generateRoughnessMap: true,
    generateAoMap: true,
    usePhysicalMaterial: true,
    anisotropy: 8,
  },
};

export interface ProceduralPbrMapPack {
  readonly family: BotanicalMaterialFamily;
  readonly preset: MaterialQualityPresetId;
  readonly resolution: number;
  readonly albedoMap: THREE.DataTexture;
  readonly normalMap?: THREE.DataTexture;
  readonly roughnessMap?: THREE.DataTexture;
  readonly aoMap?: THREE.DataTexture;
  readonly dispose: () => void;
}

export interface BotanicalMaterialOptions {
  readonly family: BotanicalMaterialFamily;
  readonly preset: MaterialQualityPresetId;
  readonly seed: string;
  readonly baseColorHex: string;
  readonly secondaryColorHex?: string;
  readonly baseRoughness?: number;
  readonly barkSubtype?: SpeciesDefinition['materials']['barkFamily'];
  readonly mossAmount?: number;
  readonly lichenAmount?: number;
  readonly translucency?: number;
  readonly petalSheen?: number;
  readonly doubleSided?: boolean;
  readonly vertexColors?: boolean;
  /** Optional resolution cap (e.g. for thumbnails or headless export speed). */
  readonly maxTextureSize?: number;
}

function hexToRgbBytes(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, '');
  const parsed = Number.parseInt(clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean, 16);
  if (!Number.isFinite(parsed)) return [128, 128, 128];
  return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
}

function configureTexture(
  data: Uint8Array,
  size: number,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  wrapMode: THREE.Wrapping = THREE.RepeatWrapping,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = colorSpace;
  tex.wrapS = wrapMode;
  tex.wrapT = wrapMode;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function deriveNormalMapFromHeightfield(
  height: Float32Array,
  size: number,
  strength: number,
  tileable: boolean,
): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const sampleH = (x: number, y: number): number => {
    const wx = tileable ? ((x % size) + size) % size : clamp(x, 0, size - 1);
    const wy = tileable ? ((y % size) + size) % size : clamp(y, 0, size - 1);
    return height[wy * size + wx]!;
  };

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const hL = sampleH(x - 1, y);
      const hR = sampleH(x + 1, y);
      const hD = sampleH(x, y - 1);
      const hU = sampleH(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;
      const idx = (y * size + x) * 4;
      out[idx] = Math.round(((dx / len) * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round(((dy / len) * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round(((dz / len) * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Generates deterministic procedural PBR texture maps (Albedo, Normal, Roughness, AO)
 * for any of the 5 botanical material families.
 */
export function generateBotanicalPbrMaps(options: BotanicalMaterialOptions): ProceduralPbrMapPack {
  const spec = MATERIAL_QUALITY_SPECS[options.preset];
  const size = Math.max(
    32,
    Math.min(spec.textureSize, options.maxTextureSize ?? spec.textureSize),
  );
  const noisePrimary = createSeededSimplex2D(`pbr:${options.family}:${options.seed}:a`);
  const noiseSecondary = createSeededSimplex2D(`pbr:${options.family}:${options.seed}:b`);

  const baseRgb = hexToRgbBytes(options.baseColorHex);
  const secRgb = hexToRgbBytes(options.secondaryColorHex ?? options.baseColorHex);
  const mossRgb: [number, number, number] = [68, 96, 44];
  const lichenRgb: [number, number, number] = [166, 178, 146];

  const baseRough = clamp(options.baseRoughness ?? 0.65, 0.08, 0.98);
  const mossAmt = clamp(options.mossAmount ?? 0, 0, 1);
  const lichenAmt = clamp(options.lichenAmount ?? 0, 0, 1);

  const albedoData = new Uint8Array(size * size * 4);
  const roughData = spec.generateRoughnessMap ? new Uint8Array(size * size * 4) : null;
  const aoData = spec.generateAoMap ? new Uint8Array(size * size * 4) : null;
  const heightField = new Float32Array(size * size);

  const tileable = options.family === 'bark' || options.family === 'wood' || options.family === 'organic';

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const pIdx = y * size + x;
      const rgbaIdx = pIdx * 4;

      let h = 0.5;
      let r = baseRgb[0];
      let g = baseRgb[1];
      let b = baseRgb[2];
      let rough = baseRough;
      let ao = 1.0;

      if (options.family === 'bark') {
        const subtype = options.barkSubtype ?? 'fissured-oak';
        // Use periodic cylindrical coordinates on U for seamless trunk wrapping
        const angle = u * Math.PI * 2;
        const cx = Math.cos(angle) * 1.4 + Math.sin(angle) * 0.45;

        if (subtype === 'papery-birch') {
          const lenticel = sampleRidgedFbm2D(noisePrimary, cx * 0.9, v * 28, 3);
          const peel = sampleFbm2D(noiseSecondary, cx * 2.2, v * 5.0, 3);
          const darkBand = lenticel > 0.72 ? (lenticel - 0.72) / 0.28 : 0;
          h = clamp(0.62 - darkBand * 0.35 + peel * 0.14, 0, 1);
          r = lerp(baseRgb[0], 54, darkBand * 0.85);
          g = lerp(baseRgb[1], 48, darkBand * 0.85);
          b = lerp(baseRgb[2], 42, darkBand * 0.85);
          rough = clamp(baseRough + darkBand * 0.22 - peel * 0.08, 0.2, 0.96);
          ao = clamp(0.68 + h * 0.32, 0.35, 1);
        } else if (subtype === 'plated-pine') {
          const plates = sampleRidgedFbm2D(noisePrimary, cx * 2.6, v * 6.5, 4);
          const micro = sampleFbm2D(noiseSecondary, cx * 8.0, v * 14.0, 3);
          h = clamp(plates * 0.72 + (micro * 0.5 + 0.5) * 0.28, 0, 1);
          const shade = lerp(0.55, 1.12, h);
          r = clamp(baseRgb[0] * shade, 0, 255);
          g = clamp(baseRgb[1] * shade, 0, 255);
          b = clamp(baseRgb[2] * shade, 0, 255);
          rough = clamp(baseRough + (1 - h) * 0.18, 0.3, 0.98);
          ao = clamp(0.48 + h * 0.52, 0.35, 1);
        } else {
          // fissured-oak or woody-vine
          const warp = sampleDomainWarpedFbm2D(noisePrimary, cx * 3.0, v * 7.5, 0.6, 4);
          const furrow = sampleRidgedFbm2D(noiseSecondary, cx * 4.5 + warp * 0.8, v * 3.5, 4);
          h = clamp(furrow * 0.7 + (warp * 0.5 + 0.5) * 0.3, 0, 1);
          const shade = lerp(0.5, 1.15, h);
          r = clamp(baseRgb[0] * shade, 0, 255);
          g = clamp(baseRgb[1] * shade, 0, 255);
          b = clamp(baseRgb[2] * shade, 0, 255);
          rough = clamp(baseRough + (1 - h) * 0.16, 0.35, 0.98);
          ao = clamp(0.45 + h * 0.55, 0.3, 1);
        }

        // Moss & lichen ecological micro-patches in crevices/ridges
        if (mossAmt > 0.01) {
          const mossNoise = sampleFbm2D(noiseSecondary, cx * 2.4 + 11.3, v * 4.2, 3) * 0.5 + 0.5;
          const mossMask = clamp((mossNoise - (0.72 - mossAmt * 0.45)) * 3.2, 0, 1) * (1 - h * 0.45);
          r = lerp(r, mossRgb[0], mossMask);
          g = lerp(g, mossRgb[1], mossMask);
          b = lerp(b, mossRgb[2], mossMask);
          rough = lerp(rough, 0.92, mossMask);
        }
        if (lichenAmt > 0.01) {
          const lichenNoise = sampleFbm2D(noisePrimary, cx * 4.8 + 23.1, v * 6.4, 3) * 0.5 + 0.5;
          const lichenMask = clamp((lichenNoise - (0.78 - lichenAmt * 0.35)) * 4.0, 0, 1) * h;
          r = lerp(r, lichenRgb[0], lichenMask * 0.75);
          g = lerp(g, lichenRgb[1], lichenMask * 0.75);
          b = lerp(b, lichenRgb[2], lichenMask * 0.75);
        }
      } else if (options.family === 'leaf') {
        // Botanical leaf venation: central midrib + arcuate secondary veins + cellular micro-texture
        const distMidrib = Math.abs(u - 0.5) * 2;
        const midrib = Math.exp(-Math.pow(distMidrib / Math.max(0.015, 0.045 * (1 - v * 0.65)), 2));
        const veinPhase = (v * 11.0 - distMidrib * 3.4) * Math.PI * 2;
        const secVein = Math.pow(Math.max(0, Math.cos(veinPhase)), 8) * (1 - distMidrib * 0.45) * Math.sin(v * Math.PI);
        const cellular = sampleFbm2D(noisePrimary, u * 18, v * 18, 3) * 0.5 + 0.5;
        h = clamp(0.45 + midrib * 0.38 + secVein * 0.22 + (cellular - 0.5) * 0.12, 0, 1);

        const gradMix = clamp(v * 0.65 + (1 - distMidrib) * 0.15, 0, 1);
        const veinBright = clamp(midrib * 0.22 + secVein * 0.12, 0, 0.3);
        r = clamp(lerp(baseRgb[0], secRgb[0], gradMix) * (1 + veinBright) + (cellular - 0.5) * 14, 0, 255);
        g = clamp(lerp(baseRgb[1], secRgb[1], gradMix) * (1 + veinBright * 1.1) + (cellular - 0.5) * 14, 0, 255);
        b = clamp(lerp(baseRgb[2], secRgb[2], gradMix) * (1 + veinBright * 0.7) + (cellular - 0.5) * 10, 0, 255);
        rough = clamp(baseRough + midrib * 0.14 - (1 - midrib) * 0.06 + (cellular - 0.5) * 0.08, 0.18, 0.88);
        ao = clamp(0.75 + (1 - secVein * 0.25) * 0.25, 0.55, 1.0);
      } else if (options.family === 'petal') {
        // Soft organic petal radial striations + velvety micro-grain
        const radialStriation = Math.sin((u - 0.5) * 42 + sampleFbm2D(noisePrimary, u * 6, v * 4, 2) * 2.5) * 0.5 + 0.5;
        const velvet = sampleFbm2D(noiseSecondary, u * 24, v * 24, 2) * 0.5 + 0.5;
        h = clamp(0.5 + (radialStriation - 0.5) * 0.24 + (velvet - 0.5) * 0.1, 0, 1);

        const grad = Math.pow(v, 0.85);
        r = clamp(lerp(secRgb[0], baseRgb[0], grad) * lerp(0.94, 1.05, radialStriation), 0, 255);
        g = clamp(lerp(secRgb[1], baseRgb[1], grad) * lerp(0.94, 1.05, radialStriation), 0, 255);
        b = clamp(lerp(secRgb[2], baseRgb[2], grad) * lerp(0.94, 1.05, radialStriation), 0, 255);
        rough = clamp(baseRough + (velvet - 0.5) * 0.12, 0.22, 0.85);
        ao = clamp(0.84 + v * 0.16, 0.7, 1.0);
      } else if (options.family === 'wood') {
        // Longitudinal fibrous stem / heartwood grain
        const angle = u * Math.PI * 2;
        const fiber = sampleFbm2D(noisePrimary, Math.cos(angle) * 6, v * 2.8, 4) * 0.5 + 0.5;
        const ring = Math.sin(fiber * 14 + v * 6) * 0.5 + 0.5;
        h = clamp(fiber * 0.65 + ring * 0.35, 0, 1);
        const shade = lerp(0.72, 1.12, h);
        r = clamp(baseRgb[0] * shade, 0, 255);
        g = clamp(baseRgb[1] * shade, 0, 255);
        b = clamp(baseRgb[2] * shade, 0, 255);
        rough = clamp(baseRough + (1 - h) * 0.14, 0.35, 0.94);
        ao = clamp(0.7 + h * 0.3, 0.5, 1.0);
      } else {
        // organic / cactus / succulent epidermis
        const angle = u * Math.PI * 2;
        const ribs = Math.pow(Math.cos(angle * 5) * 0.5 + 0.5, 0.7);
        const pores = sampleFbm2D(noisePrimary, Math.cos(angle) * 10, v * 12, 3) * 0.5 + 0.5;
        h = clamp(ribs * 0.68 + pores * 0.32, 0, 1);
        const shade = lerp(0.74, 1.14, h);
        r = clamp(baseRgb[0] * shade, 0, 255);
        g = clamp(baseRgb[1] * shade, 0, 255);
        b = clamp(baseRgb[2] * shade, 0, 255);
        rough = clamp(baseRough + (1 - ribs) * 0.18 + (pores - 0.5) * 0.08, 0.25, 0.88);
        ao = clamp(0.58 + ribs * 0.42, 0.45, 1.0);
      }

      heightField[pIdx] = h;
      albedoData[rgbaIdx] = Math.round(r);
      albedoData[rgbaIdx + 1] = Math.round(g);
      albedoData[rgbaIdx + 2] = Math.round(b);
      albedoData[rgbaIdx + 3] = 255;

      if (roughData) {
        const roughByte = Math.round(rough * 255);
        roughData[rgbaIdx] = roughByte;
        roughData[rgbaIdx + 1] = roughByte;
        roughData[rgbaIdx + 2] = roughByte;
        roughData[rgbaIdx + 3] = 255;
      }

      if (aoData) {
        const aoByte = Math.round(ao * 255);
        aoData[rgbaIdx] = aoByte;
        aoData[rgbaIdx + 1] = aoByte;
        aoData[rgbaIdx + 2] = aoByte;
        aoData[rgbaIdx + 3] = 255;
      }
    }
  }

  const wrapMode = tileable ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  const albedoMap = configureTexture(albedoData, size, THREE.SRGBColorSpace, spec.anisotropy, wrapMode);

  let normalMap: THREE.DataTexture | undefined;
  if (spec.generateNormalMap) {
    const strength = options.family === 'bark' ? 3.2 : options.family === 'petal' ? 1.1 : 1.9;
    const normalBytes = deriveNormalMapFromHeightfield(heightField, size, strength, tileable);
    normalMap = configureTexture(normalBytes, size, THREE.NoColorSpace, spec.anisotropy, wrapMode);
  }

  const roughnessMap = roughData
    ? configureTexture(roughData, size, THREE.NoColorSpace, spec.anisotropy, wrapMode)
    : undefined;
  const aoMap = aoData
    ? configureTexture(aoData, size, THREE.NoColorSpace, spec.anisotropy, wrapMode)
    : undefined;

  return {
    family: options.family,
    preset: options.preset,
    resolution: size,
    albedoMap,
    ...(normalMap ? { normalMap } : {}),
    ...(roughnessMap ? { roughnessMap } : {}),
    ...(aoMap ? { aoMap } : {}),
    dispose: () => {
      albedoMap.dispose();
      normalMap?.dispose();
      roughnessMap?.dispose();
      aoMap?.dispose();
    },
  };
}

export interface CreatedBotanicalMaterial {
  readonly material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  readonly maps: ProceduralPbrMapPack;
  readonly dispose: () => void;
}

/**
 * Creates a calibrated Three.js PBR material (`MeshStandardMaterial` or `MeshPhysicalMaterial`)
 * with procedural botanical textures tailored to the requested family and quality preset.
 */
export function createBotanicalPbrMaterial(
  options: BotanicalMaterialOptions,
): CreatedBotanicalMaterial {
  const spec = MATERIAL_QUALITY_SPECS[options.preset];
  const maps = generateBotanicalPbrMaps(options);
  const side = options.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  const vertexColors = options.vertexColors ?? true;

  const commonParams: THREE.MeshStandardMaterialParameters = {
    name: `flora_${options.family}_${options.preset}`,
    map: maps.albedoMap,
    ...(maps.normalMap ? { normalMap: maps.normalMap, normalScale: new THREE.Vector2(1, 1) } : {}),
    ...(maps.roughnessMap ? { roughnessMap: maps.roughnessMap } : {}),
    ...(maps.aoMap ? { aoMap: maps.aoMap, aoMapIntensity: options.family === 'bark' ? 0.85 : 0.45 } : {}),
    roughness: maps.roughnessMap ? 1.0 : (options.baseRoughness ?? 0.65),
    metalness: 0.0,
    vertexColors,
    side,
  };

  let material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;

  if (spec.usePhysicalMaterial) {
    const isPetal = options.family === 'petal';
    const isLeaf = options.family === 'leaf';
    const isOrganic = options.family === 'organic';
    const sheenVal = isPetal ? clamp(options.petalSheen ?? 0.65, 0, 1) : isLeaf ? 0.16 : 0.0;
    const clearcoatVal = isLeaf ? 0.22 : isOrganic ? 0.18 : 0.0;

    material = new THREE.MeshPhysicalMaterial({
      ...commonParams,
      sheen: sheenVal,
      sheenRoughness: isPetal ? 0.48 : 0.68,
      sheenColor: new THREE.Color(options.baseColorHex).lerp(new THREE.Color('#ffffff'), 0.45),
      clearcoat: clearcoatVal,
      clearcoatRoughness: isLeaf ? 0.35 : 0.45,
      thickness: isLeaf || isPetal ? 0.004 : 0,
      attenuationDistance: isLeaf || isPetal ? 0.08 : Infinity,
      attenuationColor: new THREE.Color(options.secondaryColorHex ?? options.baseColorHex),
    });
  } else {
    material = new THREE.MeshStandardMaterial(commonParams);
  }

  material.userData.botanicalFamily = options.family;
  material.userData.materialQualityPreset = options.preset;
  material.userData.translucencyHint = clamp(options.translucency ?? 0, 0, 1);

  return {
    material,
    maps,
    dispose: () => {
      material.dispose();
      maps.dispose();
    },
  };
}

/**
 * Builds a complete `MorphologyMaterialSet` with procedural PBR textures for a `SpeciesDefinition`.
 */
export function createSpeciesPbrMaterialSet(
  species: SpeciesDefinition,
  preset: MaterialQualityPresetId,
  seed: string,
  maxTextureSize?: number,
): { readonly materials: MorphologyMaterialSet; readonly dispose: () => void } {
  const isOrganicStem = species.materials.barkFamily === 'ribbed-cactus'
    || species.materials.barkFamily === 'smooth-green';

  const woodPack = createBotanicalPbrMaterial({
    family: isOrganicStem ? 'organic' : 'bark',
    preset,
    seed: `${seed}:wood`,
    baseColorHex: species.materials.barkColorHex,
    baseRoughness: species.materials.barkRoughness,
    barkSubtype: species.materials.barkFamily,
    mossAmount: species.materials.mossAmount,
    lichenAmount: species.materials.lichenAmount,
    vertexColors: false,
    maxTextureSize,
  });

  const leafPack = createBotanicalPbrMaterial({
    family: 'leaf',
    preset,
    seed: `${seed}:leaf`,
    baseColorHex: species.leaf.primaryColorHex,
    secondaryColorHex: species.leaf.secondaryColorHex,
    baseRoughness: species.materials.leafRoughness,
    translucency: species.materials.leafTranslucency,
    doubleSided: true,
    vertexColors: false,
    maxTextureSize,
  });

  const petalPack = createBotanicalPbrMaterial({
    family: 'petal',
    preset,
    seed: `${seed}:petal`,
    baseColorHex: species.flower.petalColorHex,
    secondaryColorHex: species.flower.centerColorHex,
    baseRoughness: Math.max(0.24, 0.54 - species.materials.petalSheen * 0.2),
    petalSheen: species.materials.petalSheen,
    translucency: 0.35,
    doubleSided: true,
    vertexColors: false,
    maxTextureSize,
  });

  const petioleMat = new THREE.MeshStandardMaterial({
    name: `${species.id}_petiole_${preset}`,
    color: new THREE.Color(species.leaf.primaryColorHex).multiplyScalar(0.82),
    roughness: Math.min(0.95, species.materials.leafRoughness + 0.14),
    metalness: 0,
  });

  const centerMat = new THREE.MeshStandardMaterial({
    name: `${species.id}_flower_center_${preset}`,
    color: new THREE.Color(species.flower.centerColorHex),
    roughness: 0.72,
    metalness: 0,
    vertexColors: true,
  });

  const materials: MorphologyMaterialSet = {
    wood: woodPack.material,
    leafBlade: leafPack.material,
    leafPetiole: petioleMat,
    flowerStem: petioleMat,
    flowerSepals: leafPack.material,
    flowerPetals: petalPack.material,
    flowerCenter: centerMat,
  };

  return {
    materials,
    dispose: () => {
      woodPack.dispose();
      leafPack.dispose();
      petalPack.dispose();
      petioleMat.dispose();
      centerMat.dispose();
    },
  };
}
