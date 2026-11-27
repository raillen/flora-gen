import type { Color, Material, Side } from 'three';
import { getArchitectureOptions } from '../model/architecture';
import type { BuildingParameters } from '../model/parameters';

export interface MaterialOptions {
  opacity?: number;
  emissive?: number;
  side?: Side;
  textureKey?: 'none' | 'stucco' | 'brick' | 'concrete' | 'wood' | 'roof' | 'pavement' | 'grass' | 'solar';
  bumpScale?: number;
  roughness?: number;
  metalness?: number;
  isGlass?: boolean;
  flatShading?: boolean;
}

export type CreateMaterial = (color: Color | string | number, options?: MaterialOptions) => Material;

export function createBuildingMaterials(parameters: BuildingParameters, isNight: boolean, createMaterial: CreateMaterial) {
  const colors = parameters.colors;
  const isLitInside = parameters.windowGlow || isNight;
  const architecture = getArchitectureOptions(parameters.architecture);
  const groundTexture = architecture.groundWallTexture === 'inherit' && architecture.hasCommercialGroundFloor
    ? 'concrete'
    : architecture.groundWallTexture;
  const wallOptions = { bumpScale: 0.045, roughness: 0.84 };
  const wallMaterials = new Map<BuildingParameters['wallTexture'], Material>();
  function createWall(texture: BuildingParameters['wallTexture']) {
    const existing = wallMaterials.get(texture);
    if (existing) return existing;
    const material = createMaterial(colors.wall, { ...wallOptions, textureKey: texture });
    wallMaterials.set(texture, material);
    return material;
  }
  const floorWalls = new Map<number, Material>();
  for (const [name, texture] of Object.entries(architecture.floorWallTextures)) {
    const floor = Number(name);
    if (texture && Number.isInteger(floor) && floor > 0 && floor <= parameters.floors) floorWalls.set(floor, createWall(texture));
  }
  return {
    wall: createWall(parameters.wallTexture),
    groundFloorWall: groundTexture === 'inherit' ? undefined : createWall(groundTexture),
    upperFloorWall: architecture.upperWallTexture === 'inherit' ? undefined : createWall(architecture.upperWallTexture),
    floorWalls,
    awningStripe: architecture.hasCommercialGroundFloor ? createMaterial('#ac3447', { roughness: 0.85 }) : undefined,
    signLetter: architecture.hasNeonSign ? createMaterial('#ff58a8', { emissive: 1.15, roughness: 0.36 }) : undefined,
    accent: createMaterial(colors.accent, { textureKey: 'concrete', bumpScale: 0.03, roughness: 0.78 }),
    foundation: createMaterial(colors.accent, { textureKey: 'brick', bumpScale: 0.06, roughness: 0.88 }),
    roof: createMaterial(colors.roof, { textureKey: parameters.roofType === 'flat' ? 'concrete' : 'roof', bumpScale: 0.065, roughness: 0.75 }),
    frame: createMaterial(colors.frame, { textureKey: 'none', roughness: 0.42, metalness: 0.25 }),
    door: createMaterial(colors.door, { textureKey: 'wood', bumpScale: 0.045, roughness: 0.65 }),
    woodAccent: createMaterial('#b87338', { textureKey: 'wood', bumpScale: 0.04, roughness: 0.7 }),

    glass: createMaterial(colors.glass, { isGlass: true, opacity: parameters.glassOpacity }),
    balconyGlass: createMaterial(colors.glass, { isGlass: true, opacity: Math.min(0.45, parameters.glassOpacity * 0.85) }),

    interiorBack: createMaterial(
      isLitInside ? '#ffe7a0' : '#232e3f',
      { emissive: isLitInside ? 0.9 : 0.0, roughness: 0.95 }
    ),
    curtain: createMaterial(
      isLitInside ? '#fff5db' : '#dde3ec',
      { emissive: isLitInside ? 0.35 : 0.0, roughness: 0.9 }
    ),
    warmBulb: createMaterial(
      isNight ? '#fde047' : '#f8fafc',
      { emissive: isNight ? 1.2 : 0.0, roughness: 0.25 }
    ),
    metal: createMaterial('#94a3b8', { roughness: 0.3, metalness: 0.72 }),
    darkMetal: createMaterial('#334155', { roughness: 0.35, metalness: 0.55 }),
    dark: createMaterial('#1e293b', { textureKey: 'concrete', bumpScale: 0.02, roughness: 0.88 }),
    white: createMaterial('#f8fafc', { roughness: 0.6 }),
    grass: createMaterial('#6fc26b', { textureKey: 'grass', bumpScale: 0.04, roughness: 0.92 }),
    soil: createMaterial('#7c4a26', { textureKey: 'stucco', bumpScale: 0.06, roughness: 0.95 }),
    pavement: createMaterial('#cfd6df', { textureKey: 'pavement', bumpScale: 0.04, roughness: 0.82 }),
    lightFoliage: createMaterial('#34a853', { textureKey: 'grass', bumpScale: 0.03, roughness: 0.85 }),
    darkFoliage: createMaterial('#23863d', { textureKey: 'grass', bumpScale: 0.03, roughness: 0.88 }),
    brightFoliage: createMaterial('#52c468', { textureKey: 'grass', bumpScale: 0.03, roughness: 0.82 }),
    trunk: createMaterial('#6d4428', { textureKey: 'wood', bumpScale: 0.06, roughness: 0.9 }),
    pinkFlower: createMaterial('#fb7185', { roughness: 0.6 }),
    yellowFlower: createMaterial('#fbbf24', { roughness: 0.6 }),
    solar: createMaterial('#2563eb', { textureKey: 'solar', bumpScale: 0.02, roughness: 0.22, metalness: 0.45 }),
  };
}

export type BuildingMaterials = ReturnType<typeof createBuildingMaterials>;
