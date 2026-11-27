import type { BuildingParameters } from './parameters';

export type AnnexSide = 'none' | 'left' | 'right';

export interface ArchitectureOptions {
  annexSide: AnnexSide;
  annexUse: 'garage' | 'outbuilding' | 'secondary';
  garageDoor: 'slatted' | 'tilt' | 'open';
  hasAnnexTerrace: boolean;
  cantilever: 'none' | 'short' | 'deep';
  hasCommercialGroundFloor: boolean;
  groundWallTexture: BuildingParameters['wallTexture'] | 'inherit';
  upperWallTexture: BuildingParameters['wallTexture'] | 'inherit';
  floorWallTextures: Readonly<Partial<Record<number, BuildingParameters['wallTexture']>>>;
  hasBayWindows: boolean;
  hasCornerWindows: boolean;
  shutters: 'none' | 'open' | 'closed';
  balconyDoors: 'none' | 'closed' | 'open';
  hasDormers: boolean;
  pergola: 'none' | 'terrace' | 'yard';
  hasWaterTank: boolean;
  hasElevatorTower: boolean;
  hasAntennas: boolean;
  hasNeonSign: boolean;
  hasPorch: boolean;
  hasExternalStair: boolean;
}

const architectureDefaults: Readonly<ArchitectureOptions> = {
  annexSide: 'none',
  annexUse: 'garage',
  garageDoor: 'slatted',
  hasAnnexTerrace: true,
  cantilever: 'none',
  hasCommercialGroundFloor: false,
  groundWallTexture: 'inherit',
  upperWallTexture: 'inherit',
  floorWallTextures: {},
  hasBayWindows: false,
  hasCornerWindows: false,
  shutters: 'none',
  balconyDoors: 'none',
  hasDormers: false,
  pergola: 'none',
  hasWaterTank: false,
  hasElevatorTower: false,
  hasAntennas: false,
  hasNeonSign: false,
  hasPorch: false,
  hasExternalStair: false,
};

export const cantileverDepths = { none: 0, short: 0.8, deep: 1.6 } as const;

export function getArchitectureOptions(overrides?: Partial<ArchitectureOptions>): ArchitectureOptions {
  return overrides ? { ...architectureDefaults, ...overrides } : { ...architectureDefaults };
}

export function setArchitectureOption<Name extends keyof ArchitectureOptions>(
  parameters: BuildingParameters,
  name: Name,
  value: ArchitectureOptions[Name],
): BuildingParameters {
  const { architecture, ...baseParameters } = parameters;
  const overrides = { ...architecture };
  if (value === architectureDefaults[name]) delete overrides[name];
  else overrides[name] = value;
  return Object.keys(overrides).length ? { ...baseParameters, architecture: overrides } : baseParameters;
}

export function setFloorWallTexture(
  parameters: BuildingParameters,
  floor: number,
  texture: ArchitectureOptions['groundWallTexture'],
): BuildingParameters {
  if (!Number.isInteger(floor) || floor < 1 || floor > parameters.floors) return parameters;
  const textures = { ...parameters.architecture?.floorWallTextures };
  if (texture === 'inherit') delete textures[floor];
  else textures[floor] = texture;
  return setArchitectureOption(parameters, 'floorWallTextures',
    Object.keys(textures).length ? textures : architectureDefaults.floorWallTextures);
}
